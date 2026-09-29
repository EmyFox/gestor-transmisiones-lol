"""Mesa de análisis: analistas, tema y lectura del juego de la escena.

- Guarda la configuración de la mesa en ``data/mesa.json``: analistas (nombre,
  rol y foto), tema del segmento, forma de la máscara y las barras manuales.
- Calcula la "Lectura del juego" con datos reales cuando los hay: primero la
  partida en vivo y después el análisis pre game. Si no hay ninguno, usa las
  barras que el operador escribió a mano; si tampoco hay, la escena oculta el
  bloque en lugar de mostrar datos falsos.

La escena consulta ``GET /api/mesa`` y se repinta sola; el panel edita con
``PUT /api/mesa``. Las fotos reutilizan el directorio de Jugadores.
"""

from __future__ import annotations

import json
import math
import threading
import time
from typing import Any

from .database import DATA_DIR
from . import analisis as bd_analisis
from . import lol

MESA_PATH = DATA_DIR / "mesa.json"
MAX_ANALISTAS = 6
MAX_STATS = 4
MASCARAS = ("circulo", "hex", "diamante", "cuadro")
TEMA_POR_DEFECTO = "Rotaciones y control de río"

# Geometría de la zona de cámaras (lienzo de OBS 1920 × 1080). El bloque de
# cámaras vive a la derecha y ocupa, por defecto, el 35% de la pantalla.
ANCHO = 1920
ALTO = 1080
CAM_PCT_POR_DEFECTO = 35
CAM_PCT_MIN = 25
CAM_PCT_MAX = 45
CAM_MARGEN = 16
CAM_HUECO = 16
CAM_TOPE = 24

# Geometría de la escena de casters (cámaras a pantalla completa).
CASTERS_MARGEN_X = 48
CASTERS_ARRIBA = 132
CASTERS_ABAJO = 96
CASTERS_HUECO = 32
CASTERS_BARRA = 64

# Los analistas de ejemplo solo son andamio visual; las barras manuales
# empiezan vacías para no mostrar porcentajes inventados al aire.
ANALISTAS_POR_DEFECTO = [
    {"nombre": "Analista 1", "rol": "Invitado", "foto": ""},
    {"nombre": "Analista 2", "rol": "Invitado", "foto": ""},
    {"nombre": "Analista 3", "rol": "Invitado", "foto": ""},
]

ANALISTAS_DEMO = [
    {"nombre": "Mariana Ríos", "rol": "Caster", "foto": "", "camara": "Cámara 1"},
    {"nombre": "Diego Pineda", "rol": "Coach", "foto": "", "camara": "Cámara 2"},
    {"nombre": "Sofía Herrera", "rol": "Analista", "foto": "", "camara": "Cámara 2"},
]

_lock = threading.RLock()


# ── Persistencia ────────────────────────────────────────────────────────────

def _leer_archivo() -> dict[str, Any]:
    try:
        return json.loads(MESA_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _guardar_archivo(datos: dict[str, Any]) -> None:
    MESA_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporal = MESA_PATH.with_suffix(".json.tmp")
    temporal.write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")
    temporal.replace(MESA_PATH)


def _analista_limpio(entrada: Any) -> dict[str, str]:
    entrada = entrada if isinstance(entrada, dict) else {}
    return {
        "nombre": str(entrada.get("nombre") or "").strip()[:60],
        "rol": str(entrada.get("rol") or "").strip()[:40],
        "foto": str(entrada.get("foto") or "").strip()[:400],
        "camara": str(entrada.get("camara") or "").strip()[:80],
    }


def _pct_camaras(valor: Any) -> int:
    try:
        numero = int(round(float(valor)))
    except Exception:  # noqa: BLE001
        numero = CAM_PCT_POR_DEFECTO
    return max(CAM_PCT_MIN, min(CAM_PCT_MAX, numero))


def _stat_limpio(entrada: Any) -> dict[str, Any]:
    entrada = entrada if isinstance(entrada, dict) else {}
    try:
        valor = int(round(float(entrada.get("valor") or 0)))
    except Exception:  # noqa: BLE001
        valor = 0
    return {
        "nombre": str(entrada.get("nombre") or "").strip()[:60],
        "valor": max(0, min(100, valor)),
    }


def leer() -> dict[str, Any]:
    """Configuración vigente de la mesa, ya normalizada."""
    archivo = _leer_archivo()
    tema = str(archivo.get("tema") or "").strip()[:80] or TEMA_POR_DEFECTO
    mascara = str(archivo.get("mascara") or "").strip().lower()
    if mascara not in MASCARAS:
        mascara = "circulo"
    modo = "manual" if str(archivo.get("statsModo") or "").strip() == "manual" else "auto"
    analistas = archivo.get("analistas")
    if not isinstance(analistas, list):
        analistas = ANALISTAS_POR_DEFECTO
    stats = archivo.get("statsManual")
    if not isinstance(stats, list):
        stats = []
    return {
        "tema": tema,
        "mascara": mascara,
        "statsModo": modo,
        "camPct": _pct_camaras(archivo.get("camPct")),
        "statsManual": [_stat_limpio(fila) for fila in stats[:MAX_STATS]],
        "analistas": [_analista_limpio(fila) for fila in analistas[:MAX_ANALISTAS]],
    }


def guardar(datos: dict[str, Any]) -> dict[str, Any]:
    """Guarda solo los campos presentes (el resto se conserva)."""
    with _lock:
        config = leer()
        if datos.get("tema") is not None:
            tema = str(datos.get("tema") or "").strip()[:80]
            config["tema"] = tema or TEMA_POR_DEFECTO
        mascara = str(datos.get("mascara") or "").strip().lower()
        if mascara in MASCARAS:
            config["mascara"] = mascara
        if datos.get("statsModo") is not None:
            config["statsModo"] = "manual" if str(datos.get("statsModo")) == "manual" else "auto"
        if datos.get("camPct") is not None:
            config["camPct"] = _pct_camaras(datos.get("camPct"))
        if isinstance(datos.get("analistas"), list):
            config["analistas"] = [_analista_limpio(f) for f in datos["analistas"][:MAX_ANALISTAS] if isinstance(f, dict)]
        if isinstance(datos.get("statsManual"), list):
            config["statsManual"] = [_stat_limpio(f) for f in datos["statsManual"][:MAX_STATS] if isinstance(f, dict)]
        _guardar_archivo(config)
    return {"ok": True, "config": config}


# ── Zona de cámaras (qué cámara va con cada analista) ──────────────────────

def _grupos_camara(analistas: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Agrupa analistas que comparten cámara; los que no tienen van sueltos.

    El orden sigue al de los analistas: cada cámara aparece donde se usa por
    primera vez, así el panel y la escena numeran los recuadros igual.
    """
    grupos: list[dict[str, Any]] = []
    indice: dict[str, int] = {}
    for analista in analistas:
        camara = str(analista.get("camara") or "").strip()
        if camara and camara in indice:
            grupos[indice[camara]]["analistas"].append(analista)
            continue
        grupo = {"camara": camara, "analistas": [analista]}
        if camara:
            indice[camara] = len(grupos)
        grupos.append(grupo)
    if not grupos:
        grupos.append({"camara": "", "analistas": []})
    return grupos


def layout_camaras(config: dict[str, Any]) -> dict[str, Any]:
    """Recuadros de cámara en coordenadas del lienzo de OBS (1920 × 1080).

    La zona ocupa el ancho indicado por ``camPct`` a la derecha de la pantalla;
    dentro, un recuadro por cámara (los analistas que comparten cámara van en el
    mismo) más un recuadro de foto por cada analista sin cámara.
    """
    pct = _pct_camaras(config.get("camPct"))
    zona_w = int(round(ANCHO * pct / 100))
    zona = {"x": ANCHO - zona_w, "y": 0, "w": zona_w, "h": ALTO, "pct": pct}
    grupos = _grupos_camara(config.get("analistas") or [])
    activo = any(grupo["camara"] for grupo in grupos)

    interior = {
        "x": zona["x"] + CAM_MARGEN,
        "y": CAM_TOPE,
        "w": zona_w - CAM_MARGEN * 2,
        "h": ALTO - CAM_TOPE * 2,
    }

    def tile(datos: dict[str, Any]) -> dict[str, Any]:
        return {
            **datos,
            "camara": datos.get("camara") or "",
            "compartida": len(datos.get("analistas") or []) > 1,
        }

    # Con un único analista con cámara, el recuadro es apaisado 16:9 centrado:
    # nada de recortar una cámara horizontal a un panel vertical gigante.
    if len(grupos) == 1 and grupos[0]["camara"]:
        ancho = interior["w"]
        alto = round(ancho * 9 / 16)
        y = interior["y"] + round((interior["h"] - alto) / 2)
        return {
            "activo": activo,
            "pct": pct,
            "zona": zona,
            "tiles": [tile({
                "x": interior["x"],
                "y": y,
                "w": ancho,
                "h": alto,
                "camara": grupos[0]["camara"],
                "analistas": [
                    {"nombre": a.get("nombre") or "", "rol": a.get("rol") or "", "foto": a.get("foto") or ""}
                    for a in grupos[0]["analistas"]
                ],
            })],
        }

    total = max(1, len(grupos))
    columnas = 1 if total <= 3 else 2
    filas = max(1, math.ceil(total / columnas))
    ancho = (interior["w"] - CAM_HUECO * (columnas - 1)) / columnas
    alto = (interior["h"] - CAM_HUECO * (filas - 1)) / filas

    tiles = []
    for indice, grupo in enumerate(grupos):
        columna = indice % columnas
        fila = indice // columnas
        tiles.append(tile({
            "x": round(interior["x"] + columna * (ancho + CAM_HUECO)),
            "y": round(interior["y"] + fila * (alto + CAM_HUECO)),
            "w": round(ancho),
            "h": round(alto),
            "camara": grupo["camara"],
            "analistas": [
                {"nombre": a.get("nombre") or "", "rol": a.get("rol") or "", "foto": a.get("foto") or ""}
                for a in grupo["analistas"]
            ],
        }))
    return {"activo": activo, "pct": pct, "zona": zona, "tiles": tiles}


def layout_casters(config: dict[str, Any]) -> dict[str, Any]:
    """Celdas 16:9 a pantalla completa para la escena de casters.

    Un recuadro por cámara (los que comparten cámara van juntos) más uno por
    analista sin cámara. Todo en relación 16:9, centrado, con sitio debajo de
    cada celda para la barra de nombres.
    """
    grupos = _grupos_camara(config.get("analistas") or [])
    activo = any(grupo["camara"] for grupo in grupos)
    total = max(1, len(grupos))
    columnas = {1: 1, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3}.get(total, 3)
    filas = max(1, math.ceil(total / columnas))

    ancho_disp = ANCHO - CASTERS_MARGEN_X * 2
    alto_disp = ALTO - CASTERS_ARRIBA - CASTERS_ABAJO
    ancho_celda = (ancho_disp - CASTERS_HUECO * (columnas - 1)) / columnas
    alto_celda = (alto_disp - (CASTERS_BARRA + CASTERS_HUECO) * filas + CASTERS_HUECO) / filas
    alto = max(120.0, min(alto_celda, ancho_celda * 9 / 16))
    ancho = alto * 16 / 9

    ancho_total = ancho * columnas + CASTERS_HUECO * (columnas - 1)
    alto_total = (alto + CASTERS_BARRA) * filas + CASTERS_HUECO * (filas - 1)
    x0 = CASTERS_MARGEN_X + (ancho_disp - ancho_total) / 2
    y0 = CASTERS_ARRIBA + (alto_disp - alto_total) / 2

    tiles = []
    for indice, grupo in enumerate(grupos):
        columna = indice % columnas
        fila = indice // columnas
        tiles.append({
            "x": round(x0 + columna * (ancho + CASTERS_HUECO)),
            "y": round(y0 + fila * (alto + CASTERS_BARRA + CASTERS_HUECO)),
            "w": round(ancho),
            "h": round(alto),
            "barra": CASTERS_BARRA,
            "camara": grupo["camara"],
            "compartida": len(grupo["analistas"]) > 1,
            "analistas": [
                {"nombre": a.get("nombre") or "", "rol": a.get("rol") or "", "foto": a.get("foto") or ""}
                for a in grupo["analistas"]
            ],
        })
    return {"activo": activo, "barra": CASTERS_BARRA, "tiles": tiles}


# ── Lecturas del juego (mixto: vivo → previa → manual) ─────────────────────

def _equipos_hud() -> dict[str, Any]:
    try:
        return json.loads((DATA_DIR / "hud.json").read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return {}


def _corto(valor: float) -> str:
    if valor >= 1000000:
        return f"{valor / 1000000:.1f}M"
    if valor >= 1000:
        return f"{valor / 1000:.1f}k"
    return str(int(round(valor)))


def _parte(azul: float, rojo: float) -> tuple[int, int]:
    total = azul + rojo
    if total <= 0:
        return 50, 50
    valor = max(0, min(100, int(round(azul / total * 100))))
    return valor, 100 - valor


def _comparativa(nombre: str, azul: int, rojo: int, detalle: str = "") -> dict[str, Any]:
    lado = "par"
    if azul - rojo > 4:
        lado = "azul"
    elif rojo - azul > 4:
        lado = "rojo"
    return {"nombre": nombre, "azul": azul, "rojo": rojo, "detalle": detalle, "lado": lado, "comparativa": True}


def _peso_objetivos(objetivos: dict[str, Any]) -> int:
    dragones = len(objetivos.get("dragons") or [])
    return (
        dragones * 2
        + int(objetivos.get("barons") or 0) * 3
        + int(objetivos.get("heralds") or 0)
        + int(objetivos.get("towers") or 0)
        + int(objetivos.get("inhibs") or 0)
    )


def _cuenta_objetivos(objetivos: dict[str, Any]) -> int:
    return (
        len(objetivos.get("dragons") or [])
        + int(objetivos.get("barons") or 0)
        + int(objetivos.get("towers") or 0)
        + int(objetivos.get("inhibs") or 0)
    )


def _stats_live() -> list[dict[str, Any]]:
    """Barras de la partida en curso (Live Client API). Vacío si no hay partida."""
    try:
        partida = lol.live_game()
    except Exception:  # noqa: BLE001
        return []
    if not partida.get("active"):
        return []
    equipos = partida.get("teams") or {}
    azul = equipos.get("blue") or {}
    rojo = equipos.get("red") or {}
    jugadores_azul = azul.get("players") or []
    jugadores_rojo = rojo.get("players") or []

    def suma(jugadores: list[dict[str, Any]], clave: str) -> float:
        return float(sum(float(j.get(clave) or 0) for j in jugadores))

    oro_azul, oro_rojo = suma(jugadores_azul, "itemsValue"), suma(jugadores_rojo, "itemsValue")
    vision_azul, vision_rojo = suma(jugadores_azul, "wards"), suma(jugadores_rojo, "wards")
    kills_azul, kills_rojo = int(azul.get("kills") or 0), int(rojo.get("kills") or 0)
    obj_azul, obj_rojo = azul.get("objectives") or {}, rojo.get("objectives") or {}

    salida = []
    if oro_azul or oro_rojo:
        a, r = _parte(oro_azul, oro_rojo)
        salida.append(_comparativa("Ventaja de oro", a, r, f"{_corto(oro_azul)} – {_corto(oro_rojo)}"))
    if _peso_objetivos(obj_azul) or _peso_objetivos(obj_rojo):
        a, r = _parte(_peso_objetivos(obj_azul), _peso_objetivos(obj_rojo))
        salida.append(_comparativa("Objetivos", a, r, f"{_cuenta_objetivos(obj_azul)} – {_cuenta_objetivos(obj_rojo)}"))
    if vision_azul or vision_rojo:
        a, r = _parte(vision_azul, vision_rojo)
        salida.append(_comparativa("Visión", a, r, f"{_corto(vision_azul)} – {_corto(vision_rojo)}"))
    if kills_azul or kills_rojo:
        a, r = _parte(kills_azul, kills_rojo)
        salida.append(_comparativa("Eliminaciones", a, r, f"{kills_azul} – {kills_rojo}"))
    return salida[:MAX_STATS]


def _stats_previa() -> list[dict[str, Any]]:
    """Barras del análisis pre game ya calculado (sin disparar consultas a Riot)."""
    tablero = bd_analisis.actual()
    if not tablero:
        return []
    carriles = tablero.get("carriles") or []

    def promedio(lado: str, eje: str) -> int | None:
        valores = [
            float((carril.get(lado) or {}).get("ejes", {}).get(eje))
            for carril in carriles
            if (carril.get(lado) or {}).get("ejes", {}).get(eje) is not None
        ]
        return int(round(sum(valores) / len(valores))) if valores else None

    resumen = tablero.get("resumen") or {}
    pct = max(0, min(100, int(round(float(resumen.get("favoritoPct") or 50)))))
    carriles_azul = int(resumen.get("carrilesAzul") or 0)
    carriles_rojo = int(resumen.get("carrilesRojo") or 0)
    forma_azul, forma_rojo = promedio("azul", "forma"), promedio("rojo", "forma")
    maestria_azul, maestria_rojo = promedio("azul", "maestria"), promedio("rojo", "maestria")

    if not any((forma_azul, forma_rojo, maestria_azul, maestria_rojo)):
        return []

    salida = [
        _comparativa("Favorito", pct, 100 - pct, f"{pct}% – {100 - pct}%"),
        _comparativa("Carriles", round(carriles_azul / 5 * 100), 100 - round(carriles_azul / 5 * 100), f"{carriles_azul} – {carriles_rojo}"),
    ]
    if forma_azul is not None and forma_rojo is not None:
        salida.append(_comparativa("Forma reciente", forma_azul, forma_rojo))
    if maestria_azul is not None and maestria_rojo is not None:
        salida.append(_comparativa("Maestría", maestria_azul, maestria_rojo))
    return salida[:MAX_STATS]


def _stats_manual(config: dict[str, Any]) -> list[dict[str, Any]]:
    salida = []
    for fila in config.get("statsManual") or []:
        nombre = str(fila.get("nombre") or "").strip()
        if not nombre:
            continue
        valor = max(0, min(100, int(fila.get("valor") or 0)))
        salida.append({"nombre": nombre, "valor": valor, "comparativa": False})
    return salida[:MAX_STATS]


def _stats_demo() -> list[dict[str, Any]]:
    return [
        _comparativa("Ventaja de oro", 56, 44, "48.2k – 37.9k"),
        _comparativa("Objetivos", 63, 37, "7 – 4"),
        _comparativa("Visión", 52, 48, "62 – 58"),
        _comparativa("Eliminaciones", 58, 42, "14 – 10"),
    ]


# ── API interna ─────────────────────────────────────────────────────────────

def datos(demo: bool = False, uno: bool = False) -> dict[str, Any]:
    """Carga completa de la escena: configuración + barras + enfrentamiento.

    ``uno`` (solo con ``demo``) enseña el caso de un único analista con cámara.
    """
    config = leer()
    hud = _equipos_hud()
    fuente = ""
    stats: list[dict[str, Any]] = []
    aviso = ""

    if demo:
        fuente = "demo"
        stats = _stats_demo()
        if all(a.get("nombre", "").startswith("Analista") for a in config.get("analistas") or []):
            config["analistas"] = [dict(a) for a in ANALISTAS_DEMO]
        if uno:
            config["analistas"] = [dict(ANALISTAS_DEMO[0])]
    else:
        if config["statsModo"] == "auto":
            stats = _stats_live()
            if stats:
                fuente = "en vivo"
            else:
                stats = _stats_previa()
                if stats:
                    fuente = "previa"
        if not stats:
            stats = _stats_manual(config)
            if stats:
                fuente = "manual"
                if config["statsModo"] == "auto":
                    aviso = "Sin partida ni análisis: se usan las barras manuales."
            elif config["statsModo"] == "auto":
                aviso = "Sin partida ni análisis: escribe barras manuales o espera el draft."
            else:
                aviso = "Modo manual sin barras: agrega nombres y valores."

    azul = hud.get("azul") or {}
    rojo = hud.get("rojo") or {}
    return {
        "fuente": fuente,
        "actualizado": time.time(),
        "bo": int(hud.get("bo") or 3),
        "serie": hud.get("serie") or "0-0",
        "competicion": hud.get("competencia") or "",
        "equipos": {
            "azul": {"nombre": azul.get("nombre") or "Equipo azul", "siglas": azul.get("siglas") or "", "logo": azul.get("logo") or "", "color": azul.get("color") or ""},
            "rojo": {"nombre": rojo.get("nombre") or "Equipo rojo", "siglas": rojo.get("siglas") or "", "logo": rojo.get("logo") or "", "color": rojo.get("color") or ""},
        },
        "stats": stats,
        "config": config,
        "camaras": {**layout_camaras(config), "demo": bool(demo)},
        "casters": {**layout_casters(config), "demo": bool(demo)},
        "aviso": aviso,
    }
