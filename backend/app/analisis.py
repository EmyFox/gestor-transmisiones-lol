"""Análisis pre game: compara carril a carril con datos de Riot.

- Recolecta los campeones elegidos de la Live Client API (si la partida está
  cargando), de una instantánea del draft de RCVolus (WebSocket) o de una
  asignación manual del operador.
- Consulta estadísticas de Riot (rango, nivel, maestría del campeón y forma
  reciente) con caché y límite de peticiones.
- Calcula la ventaja por carril y un favorito global para la escena de OBS.

Diseñado para degradar con elegancia: si falta la clave de Riot o una cuenta,
la escena muestra lo que haya con avisos, nunca se queda en blanco.
"""

from __future__ import annotations

import json
import math
import os
import threading
import time
from typing import Any

from .database import DATA_DIR
from . import jugadores as bd_jugadores
from . import riot
from . import lol

ROLES = ("TOP", "JUN", "MID", "BOT", "SUP")
ETIQUETA_ROL = {"TOP": "Top", "JUN": "Jungla", "MID": "Mid", "BOT": "Bot", "SUP": "Soporte"}

ANALISIS_PATH = DATA_DIR / "analisis.json"
CACHE_TTL = float(os.environ.get("FOX_ANALISIS_CACHE", "10")) * 60
PAUSA_RIOT = float(os.environ.get("FOX_ANALISIS_PAUSA", "0.07"))  # ~14 req/s
PESOS_POR_DEFECTO = {"rango": 0.45, "forma": 0.30, "maestria": 0.25}

_ORDEN_TIER = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"]
_DIVISION = {"IV": 0, "III": 1, "II": 2, "I": 3}

_lock = threading.RLock()
_estado: dict[str, Any] = {"fuente": "", "actualizado": 0.0, "progreso": 0.0, "ocupado": False, "aviso": ""}
_resultado: dict[str, Any] | None = None
_firma: str = ""
_cache_jugadores: dict[str, dict[str, Any]] = {}
_pesos: dict[str, float] = dict(PESOS_POR_DEFECTO)
_draft: dict[str, Any] = {"snapshot": None, "at": 0.0, "conectado": False}
# Diapositiva/tema que muestra el overlay. El panel lo fija aquí y la escena
# lo sigue en vivo (por la API), sin recargar el Browser Source de OBS.
_foco: dict[str, Any] = {"vista": "TOP", "auto": False, "seg": 20, "tema": "oscuro", "token": 0}
_iniciado = False


# ── Persistencia (picks manuales y pesos) ───────────────────────────────────

def _leer_archivo() -> dict[str, Any]:
    try:
        return json.loads(ANALISIS_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _guardar_archivo(datos: dict[str, Any]) -> None:
    ANALISIS_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporal = ANALISIS_PATH.with_suffix(".json.tmp")
    temporal.write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")
    temporal.replace(ANALISIS_PATH)


# ── Instantánea del draft (WebSocket de RCVolus) ────────────────────────────

def _snapshot_de(state: dict[str, Any]) -> dict[str, Any] | None:
    def lado(equipo: Any) -> list[dict[str, Any]]:
        picks: list[dict[str, Any]] = []
        for pick in (equipo or {}).get("picks") or []:
            campeon = (pick or {}).get("champion") or {}
            picks.append({
                "nick": str((pick or {}).get("displayName") or ""),
                "champion": str(campeon.get("name") or ""),
                "championId": int(campeon.get("id") or 0) or None,
            })
        while len(picks) < len(ROLES):
            picks.append({"nick": "", "champion": "", "championId": None})
        return picks[: len(ROLES)]

    azul = lado(state.get("blueTeam"))
    rojo = lado(state.get("redTeam"))
    if not any(p["champion"] for p in azul + rojo):
        return None
    return {"azul": azul, "rojo": rojo}


def _hilo_draft() -> None:
    url = os.environ.get("FOX_DRAFT_WS", "ws://127.0.0.1:8999")
    try:
        from websockets.sync.client import connect
    except Exception:  # noqa: BLE001 - sin websockets no hay instantánea del draft
        return
    while True:
        try:
            with connect(url, open_timeout=4, close_timeout=2) as socket:
                with _lock:
                    _draft["conectado"] = True
                while True:
                    mensaje = socket.recv()
                    try:
                        datos = json.loads(mensaje)
                    except Exception:  # noqa: BLE001
                        continue
                    if datos.get("eventType") == "newState":
                        snap = _snapshot_de(datos.get("state") or {})
                        if snap:
                            with _lock:
                                _draft["snapshot"] = snap
                                _draft["at"] = time.time()
        except Exception:  # noqa: BLE001 - reintenta en bucle
            with _lock:
                _draft["conectado"] = False
            time.sleep(2.0)


def iniciar() -> None:
    """Arranca la captura del draft una sola vez (se llama al iniciar la API)."""
    global _iniciado
    with _lock:
        if _iniciado:
            return
        _iniciado = True
    archivo = _leer_archivo()
    if isinstance(archivo.get("pesos"), dict):
        for clave, valor in archivo["pesos"].items():
            if clave in _pesos:
                try:
                    _pesos[clave] = max(0.0, min(1.0, float(valor)))
                except Exception:  # noqa: BLE001
                    pass
    if isinstance(archivo.get("foco"), dict):
        _foco.update(_normaliza_foco(archivo["foco"]))
    threading.Thread(target=_hilo_draft, name="fox-analisis-draft", daemon=True).start()


# ── Resolución de picks ─────────────────────────────────────────────────────

def _champ_por_id(campeon_id: int | None, champs: dict[str, Any]) -> dict[str, Any] | None:
    if not campeon_id:
        return None
    for entrada in (champs.get("por_id") or {}).values():
        if entrada.get("id") == int(campeon_id):
            return entrada
    return None


def _champ_por_nombre(nombre: str, champs: dict[str, Any]) -> dict[str, Any] | None:
    if not nombre:
        return None
    return (champs.get("por_nombre") or {}).get(nombre.strip().lower())


def _rol_de_posicion(posicion: str) -> str:
    return {
        "TOP": "TOP", "JUNGLE": "JUN", "MIDDLE": "MID", "BOTTOM": "BOT", "UTILITY": "SUP",
        "TOP_LANE": "TOP", "MID_LANE": "MID", "BOT_LANE": "BOT",
    }.get(str(posicion or "").upper(), "")


def _picks_live() -> dict[str, Any] | None:
    try:
        datos = lol.live_game()
    except Exception:  # noqa: BLE001
        return None
    if not datos.get("active"):
        return None
    champs = lol.champions_ddragon()

    def lado(jugadores: Any) -> list[dict[str, Any]]:
        por_rol: dict[str, dict[str, Any]] = {}
        for jugador in jugadores or []:
            rol = _rol_de_posicion(jugador.get("position"))
            entrada = _champ_por_nombre(str(jugador.get("champion") or ""), champs)
            por_rol[rol] = {
                "nick": str(jugador.get("name") or ""),
                "cuenta": (f"{jugador.get('name')}#{jugador.get('tag')}" if jugador.get("tag") else ""),
                "champion": entrada or {"id": None, "nombre": str(jugador.get("champion") or ""), "icono": "", "tags": []},
            }
        return [por_rol.get(rol, {"nick": "", "cuenta": "", "champion": None}) for rol in ROLES]

    equipos = datos.get("teams") or {}
    azul = lado((equipos.get("blue") or {}).get("players"))
    rojo = lado((equipos.get("red") or {}).get("players"))
    if not any(p.get("champion") for p in azul + rojo):
        return None
    return {"fuente": "live", "azul": azul, "rojo": rojo}


def _picks_draft() -> dict[str, Any] | None:
    with _lock:
        snap = _draft.get("snapshot")
    if not snap:
        return None
    champs = lol.champions_ddragon()

    def lado(picks: list[dict[str, Any]]) -> list[dict[str, Any]]:
        lista = []
        for pick in picks:
            entrada = _champ_por_id(pick.get("championId"), champs) or _champ_por_nombre(pick.get("champion") or "", champs)
            lista.append({
                "nick": pick.get("nick") or "",
                "cuenta": "",
                "champion": entrada or ({"id": pick.get("championId"), "nombre": pick.get("champion") or "", "icono": "", "tags": []} if pick.get("champion") else None),
            })
        return lista

    return {"fuente": "draft", "azul": lado(snap["azul"]), "rojo": lado(snap["rojo"])}


def _picks_manual() -> dict[str, Any] | None:
    archivo = _leer_archivo()
    manual = archivo.get("manual") or {}
    if not manual.get("azul") and not manual.get("rojo"):
        return None
    champs = lol.champions_ddragon()

    def lado(datos: Any) -> list[dict[str, Any]]:
        datos = datos if isinstance(datos, dict) else {}
        lista = []
        for rol in ROLES:
            entrada = _champ_por_id(datos.get(rol), champs)
            lista.append({"nick": "", "cuenta": "", "champion": entrada})
        return lista

    return {"fuente": "manual", "azul": lado(manual.get("azul")), "rojo": lado(manual.get("rojo"))}


def _picks() -> dict[str, Any]:
    archivo = _leer_archivo()
    vacio = [{"nick": "", "cuenta": "", "champion": None} for _ in ROLES]
    if str(archivo.get("modo") or "auto") == "manual":
        return _picks_manual() or {"fuente": "manual", "azul": [dict(p) for p in vacio], "rojo": [dict(p) for p in vacio]}
    for fuente in (_picks_live, _picks_draft, _picks_manual):
        datos = fuente()
        if datos:
            return datos
    return {"fuente": "", "azul": [dict(p) for p in vacio], "rojo": [dict(p) for p in vacio]}


# ── Estadísticas de Riot (con caché) ────────────────────────────────────────

def _directorio() -> dict[str, dict[str, Any]]:
    """Índice por nick y alias de la ficha del directorio (nombre, país, foto)."""
    indice: dict[str, dict[str, Any]] = {}
    for jugador in bd_jugadores.listar():
        for clave in (jugador.get("nick"), jugador.get("alias")):
            limpia = str(clave or "").strip().lower()
            if limpia:
                indice.setdefault(limpia, jugador)
    return indice


def _cuenta_de(nick: str, cuenta: str, indice: dict[str, dict[str, Any]] | None = None) -> str:
    if cuenta:
        return cuenta
    clave = str(nick or "").strip().lower()
    if not clave:
        return ""
    if indice is None:
        indice = _directorio()
    directa = str((indice.get(clave) or {}).get("cuenta") or "")
    if directa:
        return directa
    for ficha in indice.values():
        completa = str(ficha.get("cuenta") or "")
        if completa and completa.split("#")[0].lower() == clave:
            return completa
    return ""


def _stats(cuenta: str, campeon_id: int | None) -> dict[str, Any]:
    clave_cache = f"{(cuenta or '').lower()}|{int(campeon_id or 0)}"
    ahora = time.time()
    with _lock:
        guardado = _cache_jugadores.get(clave_cache)
        if guardado and ahora - guardado["at"] < CACHE_TTL:
            return guardado["data"]
    if not cuenta:
        datos: dict[str, Any] = {"ok": False, "motivo": "sin cuenta Riot"}
    else:
        base = riot.verificar(cuenta)
        time.sleep(PAUSA_RIOT)
        if not base.get("ok"):
            datos = {"ok": False, "motivo": base.get("motivo") or "sin datos"}
        else:
            pid = str(base.get("region") or riot._region())
            puuid = str(base.get("puuid") or "")
            maestria = riot.maestria(pid, puuid, int(campeon_id or 0)) if campeon_id else {"nivel": 0, "puntos": 0, "ultima": 0}
            time.sleep(PAUSA_RIOT)
            total_maestria = riot.maestria_total(pid, puuid)
            time.sleep(PAUSA_RIOT)
            forma = riot.forma_reciente(pid, puuid, 5, int(campeon_id or 0))
            # Icono del campeón en cada partida del historial (Data Dragon).
            if forma.get("detalle"):
                champs = lol.champions_ddragon()
                for partida in forma["detalle"]:
                    entrada = _champ_por_nombre(partida.get("campeon") or "", champs)
                    partida["icono"] = (entrada or {}).get("icono") or ""
            datos = {
                "ok": True,
                "cuenta": base.get("cuenta") or cuenta,
                "nivel": base.get("nivel"),
                "icono": base.get("icono"),
                "rango": base.get("rango") or "",
                "rangoDatos": base.get("rangoDatos"),
                "maestria": maestria,
                "maestriaTotal": total_maestria,
                "forma": forma,
            }
    with _lock:
        _cache_jugadores[clave_cache] = {"at": ahora, "data": datos}
    return datos


# ── Normalización y motor ───────────────────────────────────────────────────

def _rango_norm(rango: Any) -> float:
    if not isinstance(rango, dict):
        return 0.0
    tier = str(rango.get("tier") or "").upper()
    if tier not in _ORDEN_TIER:
        return 0.0
    indice = _ORDEN_TIER.index(tier)
    division = _DIVISION.get(str(rango.get("rank") or "").upper(), 0)
    lp = float(rango.get("lp") or 0)
    puntaje = indice * 400.0 + division * 100.0 + min(lp, 100.0)
    return max(0.0, min(100.0, puntaje / (len(_ORDEN_TIER) * 400.0) * 100.0))


def _maestria_norm(maestria: Any) -> float:
    if not isinstance(maestria, dict):
        return 0.0
    puntos = float(maestria.get("puntos") or 0)
    nivel = float(maestria.get("nivel") or 0)
    normalizados = 0.0 if puntos <= 0 else min(100.0, math.log10(puntos) / math.log10(1_000_000) * 100.0)
    return max(0.0, min(100.0, normalizados * 0.9 + min(nivel, 10.0)))


def _forma_norm(forma: Any) -> float | None:
    if not isinstance(forma, dict) or not forma.get("partidas"):
        return None
    winrate = float(forma.get("winrate") or 0) * 100
    kda = min(100.0, float(forma.get("kda") or 0) / 5.0 * 100.0)
    consistencia = float(forma.get("consistencia") or 0) * 100
    racha = max(-8.0, min(8.0, float(forma.get("racha") or 0) * 2.5))
    return max(0.0, min(100.0, winrate * 0.55 + kda * 0.35 + consistencia * 0.10 + racha))


def _compuesto(stats: dict[str, Any]) -> float | None:
    if not stats.get("ok"):
        return None
    rango = _rango_norm(stats.get("rangoDatos"))
    maestria = _maestria_norm(stats.get("maestria"))
    forma = _forma_norm(stats.get("forma"))
    with _lock:
        pesos = dict(_pesos)
    if forma is None:
        total = (pesos["rango"] + pesos["maestria"]) or 1.0
        return round((rango * pesos["rango"] + maestria * pesos["maestria"]) / total, 1)
    return round(rango * pesos["rango"] + forma * pesos["forma"] + maestria * pesos["maestria"], 1)


def _ventaja(azul: float | None, rojo: float | None) -> dict[str, Any]:
    if azul is None and rojo is None:
        return {"lado": "par", "diferencia": 0, "etiqueta": "Sin datos", "frase": ""}
    if azul is None:
        return {"lado": "rojo", "diferencia": 0, "etiqueta": "Sin datos del azul", "frase": ""}
    if rojo is None:
        return {"lado": "azul", "diferencia": 0, "etiqueta": "Sin datos del rojo", "frase": ""}
    diferencia = azul - rojo
    lado = "azul" if diferencia > 4 else "rojo" if diferencia < -4 else "par"
    magnitud = abs(diferencia)
    grado = "leve" if magnitud < 12 else "clara" if magnitud < 25 else "amplia"
    etiqueta = "Carril parejo" if lado == "par" else f"Ventaja {lado} {grado}"
    return {"lado": lado, "diferencia": round(diferencia, 1), "etiqueta": etiqueta, "frase": ""}


def _equipos_hud() -> dict[str, Any]:
    try:
        return json.loads((DATA_DIR / "hud.json").read_text(encoding="utf-8"))
    except Exception:
        return {}


def _vista_jugador(
    pick: dict[str, Any],
    stats: dict[str, Any],
    compuesto: float | None,
    ficha: dict[str, Any] | None = None,
) -> dict[str, Any]:
    campeon = pick.get("champion") or {}
    forma_eje = _forma_norm(stats.get("forma"))
    ficha = ficha or {}
    return {
        "nick": pick.get("nick") or "",
        # Datos del directorio de Jugadores (opcionales): nombre real, país y
        # foto. La escena los usa si existen y si no cae al icono de Riot.
        "nombre": str(ficha.get("nombre") or ""),
        "alias": str(ficha.get("alias") or ""),
        "pais": str(ficha.get("pais") or ""),
        "fotoJugador": str(ficha.get("foto") or ""),
        "cuenta": stats.get("cuenta") or pick.get("cuenta") or "",
        "tieneCuenta": bool(stats.get("ok")),
        "motivo": stats.get("motivo") or "",
        "foto": stats.get("icono") or "",
        "nivel": stats.get("nivel"),
        "rango": stats.get("rango") or "",
        "rangoDatos": stats.get("rangoDatos"),
        "maestria": stats.get("maestria") or {"nivel": 0, "puntos": 0},
        "maestriaTotal": stats.get("maestriaTotal") or 0,
        "forma": stats.get("forma") or {},
        "ejes": {
            "rango": round(_rango_norm(stats.get("rangoDatos")), 1),
            "maestria": round(_maestria_norm(stats.get("maestria")), 1),
            "forma": None if forma_eje is None else round(forma_eje, 1),
        },
        "compuesto": compuesto,
        "campeon": {
            "id": campeon.get("id"),
            "nombre": campeon.get("nombre") or "",
            "icono": campeon.get("icono") or "",
            "tags": campeon.get("tags") or [],
        },
    }


def _calcular(picks: dict[str, Any]) -> dict[str, Any]:
    hud = _equipos_hud()
    # El directorio se indexa una sola vez por cálculo: cuenta de Riot, nombre
    # real, país y foto de cada jugador sin recorrer la base por jugador.
    directorio = _directorio()
    champs_picks = sum(1 for lado in ("azul", "rojo") for p in picks[lado] if (p or {}).get("champion"))
    hechos = 0
    carriles: list[dict[str, Any]] = []
    totales = {"azul": 0.0, "rojo": 0.0}

    for indice, rol in enumerate(ROLES):
        lados: dict[str, dict[str, Any]] = {}
        for lado in ("azul", "rojo"):
            pick = picks[lado][indice] or {}
            campeon = pick.get("champion") or {}
            cuenta = _cuenta_de(pick.get("nick") or "", pick.get("cuenta") or "", directorio)
            stats = _stats(cuenta, campeon.get("id")) if campeon else {"ok": False, "motivo": "sin campeón"}
            compuesto = _compuesto(stats)
            lados[lado] = _vista_jugador(
                pick,
                stats,
                compuesto,
                directorio.get(str(pick.get("nick") or "").strip().lower()),
            )
            if compuesto is not None:
                totales[lado] += compuesto
            if campeon:
                hechos += 1
            with _lock:
                _estado["progreso"] = hechos / max(1, champs_picks * 2)
        ventaja = _ventaja(lados["azul"]["compuesto"], lados["rojo"]["compuesto"])
        carriles.append({"rol": rol, "etiqueta": ETIQUETA_ROL[rol], "azul": lados["azul"], "rojo": lados["rojo"], "ventaja": ventaja})

    # Dupla bot (ADC + SUP) como conjunto.
    def dupla(lado: str) -> dict[str, Any]:
        bot = carriles[3][lado]
        sup = carriles[4][lado]
        valores = [v for v in (bot.get("compuesto"), sup.get("compuesto")) if v is not None]
        compuesto = round(sum(valores) / len(valores), 1) if valores else None
        return {"compuesto": compuesto, "nombres": [bot.get("nick") or "", sup.get("nick") or ""]}

    dupla_azul, dupla_rojo = dupla("azul"), dupla("rojo")

    carriles_azul = sum(1 for c in carriles if c["ventaja"]["lado"] == "azul")
    carriles_rojo = sum(1 for c in carriles if c["ventaja"]["lado"] == "rojo")
    pares = len(ROLES) - carriles_azul - carriles_rojo
    suma = totales["azul"] + totales["rojo"]
    favorito = "par"
    favorito_pct = 50
    if suma > 0:
        favorito_pct = round(totales["azul"] / suma * 100)
        favorito = "azul" if favorito_pct >= 54 else "rojo" if favorito_pct <= 46 else "par"

    frases: list[str] = []
    if carriles_azul or carriles_rojo:
        frases.append(f"{'Azul' if carriles_azul >= carriles_rojo else 'Rojo'} gana {max(carriles_azul, carriles_rojo)} de 5 carriles")
    for carril in carriles:
        if carril["ventaja"]["lado"] in ("azul", "rojo") and carril["ventaja"]["diferencia"]:
            lado_fuerte = carril["azul"] if carril["ventaja"]["lado"] == "azul" else carril["rojo"]
            frases.append(f"{carril['etiqueta']}: ventaja {carril['ventaja']['lado']} ({lado_fuerte['nick'] or 'jugador'})")

    equipos = hud.get("azul") or {}
    equipos_rojo = hud.get("rojo") or {}
    return {
        "fuente": picks.get("fuente") or "",
        "actualizado": time.time(),
        "claveRiot": bool(riot.config().get("tieneClave")),
        "pesos": dict(_pesos),
        "bo": int(hud.get("bo") or 3),
        "serie": hud.get("serie") or "",
        "ronda": hud.get("ronda") or "",
        "competicion": hud.get("competencia") or "",
        "competicionLogo": hud.get("competenciaLogo") or "",
        "equipos": {
            "azul": {"nombre": equipos.get("nombre") or "Equipo azul", "siglas": equipos.get("siglas") or "", "logo": equipos.get("logo") or "", "color": equipos.get("color") or ""},
            "rojo": {"nombre": equipos_rojo.get("nombre") or "Equipo rojo", "siglas": equipos_rojo.get("siglas") or "", "logo": equipos_rojo.get("logo") or "", "color": equipos_rojo.get("color") or ""},
        },
        "carriles": carriles,
        "dupla": {"azul": dupla_azul, "rojo": dupla_rojo, "ventaja": _ventaja(dupla_azul["compuesto"], dupla_rojo["compuesto"])},
        "resumen": {
            "carrilesAzul": carriles_azul,
            "carrilesRojo": carriles_rojo,
            "pares": pares,
            "favorito": favorito,
            "favoritoPct": favorito_pct,
            "frases": frases,
        },
    }


# ── API interna ─────────────────────────────────────────────────────────────

def _firma_de(picks: dict[str, Any]) -> str:
    return json.dumps([[p.get("nick") if p else "", (p.get("champion") or {}).get("id") if p else 0] for lado in ("azul", "rojo") for p in picks[lado]], ensure_ascii=False)


def refrescar() -> dict[str, Any]:
    """Lanza el cálculo en segundo plano (idempotente mientras está ocupado)."""
    with _lock:
        if _estado["ocupado"]:
            return estado()
        _estado["ocupado"] = True
        _estado["progreso"] = 0.0
        _estado["aviso"] = ""

    def trabajo() -> None:
        global _resultado, _firma
        try:
            picks = _picks()
            with _lock:
                _estado["fuente"] = picks.get("fuente") or ""
            resultado = _calcular(picks)
            with _lock:
                _resultado = resultado
                _firma = _firma_de(picks)
                _estado["actualizado"] = time.time()
                _estado["progreso"] = 1.0
                if not picks.get("fuente"):
                    _estado["aviso"] = "Sin picks: abre el draft o asigna campeones a mano."
                elif not resultado.get("claveRiot"):
                    _estado["aviso"] = "Sin clave de Riot: solo se muestran campeones y nombres."
        except Exception as exc:  # noqa: BLE001
            with _lock:
                _estado["aviso"] = f"No se pudo analizar ({type(exc).__name__})."
        finally:
            with _lock:
                _estado["ocupado"] = False

    threading.Thread(target=trabajo, name="fox-analisis", daemon=True).start()
    return estado()


def estado() -> dict[str, Any]:
    with _lock:
        return {
            **_estado,
            "draftConectado": bool(_draft.get("conectado")),
            "tieneResultado": _resultado is not None,
        }


def actual() -> dict[str, Any] | None:
    """Último tablero calculado, sin disparar un nuevo cálculo (lo usa la mesa)."""
    with _lock:
        return _resultado


def leer() -> dict[str, Any]:
    """Devuelve el tablero; si no hay o los picks cambiaron, lanza el cálculo."""
    with _lock:
        resultado = _resultado
        ocupado = _estado["ocupado"]
        viejo = time.time() - float(_estado["actualizado"] or 0) > CACHE_TTL
        firma = _firma
    cambio = False
    if not ocupado:
        try:
            # Los picks cambian sin avisar (la partida arranca y la Live Client
            # API empieza a responder): si la firma no coincide con la última
            # calculada, se refresca al instante en vez de esperar al TTL.
            cambio = _firma_de(_picks()) != firma
        except Exception:  # noqa: BLE001 - nunca tumbar la lectura del tablero
            cambio = False
    if resultado is None or viejo or cambio:
        if not ocupado:
            refrescar()
        with _lock:
            resultado = _resultado
            ocupado = _estado["ocupado"]
    return {"estado": estado(), "analisis": resultado, "ocupado": ocupado, "foco": foco_actual()}


def guardar_picks(datos: dict[str, Any]) -> dict[str, Any]:
    archivo = _leer_archivo()
    archivo["modo"] = "manual" if str(datos.get("modo")) == "manual" else "auto"
    manual = datos.get("manual")
    if isinstance(manual, dict):
        def mapa(lado: Any) -> dict[str, int | None]:
            lado = lado if isinstance(lado, dict) else {}
            return {rol: (int(lado.get(rol) or 0) or None) for rol in ROLES}
        archivo["manual"] = {"azul": mapa(manual.get("azul")), "rojo": mapa(manual.get("rojo"))}
    _guardar_archivo(archivo)
    refrescar()
    return {"ok": True, "modo": archivo["modo"], "manual": archivo.get("manual") or {}}


def pesos() -> dict[str, float]:
    with _lock:
        return dict(_pesos)


def guardar_pesos(datos: dict[str, Any]) -> dict[str, Any]:
    with _lock:
        for clave in _pesos:
            if datos.get(clave) is not None:
                try:
                    _pesos[clave] = max(0.0, min(1.0, float(datos[clave])))
                except Exception:  # noqa: BLE001
                    pass
        actuales = dict(_pesos)
    archivo = _leer_archivo()
    archivo["pesos"] = actuales
    _guardar_archivo(archivo)
    refrescar()
    return {"ok": True, "pesos": actuales}


def _normaliza_foco(datos: dict[str, Any]) -> dict[str, Any]:
    """Valida la diapositiva, el automático y el tema del tablero."""
    vista = str(datos.get("vista") or "TOP").strip()
    if vista.lower() == "general":
        vista = "general"
    else:
        vista = vista.upper()
        if vista not in ("TOP", "JUN", "MID", "BOT", "SUP"):
            vista = "TOP"
    try:
        seg = max(5, min(180, int(datos.get("seg") or 20)))
    except Exception:  # noqa: BLE001
        seg = 20
    tema = "claro" if str(datos.get("tema") or "").strip().lower() in ("claro", "light") else "oscuro"
    return {"vista": vista, "auto": bool(datos.get("auto")), "seg": seg, "tema": tema}


def fijar_foco(vista: str = "TOP", auto: bool = False, seg: int = 20, tema: str = "oscuro") -> dict[str, Any]:
    """Guarda la diapositiva/tema del análisis; el overlay lo sigue en vivo.

    El ``token`` cambia en cada petición para que la escena aplique el cambio
    aunque repita la misma vista (p. ej. volver a pulsar TOP).
    """
    with _lock:
        _foco.update(_normaliza_foco({"vista": vista, "auto": auto, "seg": seg, "tema": tema}))
        _foco["token"] = int(time.time() * 1000)
        actual = dict(_foco)
    archivo = _leer_archivo()
    archivo["foco"] = actual
    _guardar_archivo(archivo)
    return actual


def foco_actual() -> dict[str, Any]:
    with _lock:
        return dict(_foco)


def opciones_manuales() -> dict[str, Any]:
    """Campeones disponibles para la asignación manual (id numérico + nombre + icono)."""
    champs = lol.champions_ddragon()
    lista = sorted(
        ({"id": e.get("id"), "nombre": e.get("nombre"), "icono": e.get("icono")} for e in (champs.get("por_id") or {}).values() if e.get("id")),
        key=lambda item: item["nombre"],
    )
    return {"campeones": lista, "manual": _leer_archivo().get("manual") or {}, "modo": _leer_archivo().get("modo") or "auto"}


# ── Modo demo (revisar el diseño sin datos) ─────────────────────────────────

def demo() -> dict[str, Any]:
    champs = lol.champions_ddragon()
    guion = {
        "azul": ["Aatrox", "Lee Sin", "Orianna", "Jinx", "Leona"],
        "rojo": ["Camille", "Viego", "Azir", "Kai'Sa", "Thresh"],
    }
    nicks = {"azul": ["LinceSupremo", "CazadorUAM", "RelojeroX", "PólvoraFina", "AuroraSol"],
             "rojo": ["BúhoTáctico", "EcoRojo", "EmperadorITAM", "VoidRunner", "CadenaFría"]}

    def jugador(nombre: str, nick: str, compuesto: float, rango: str, maestria: int, wr: int) -> dict[str, Any]:
        entrada = _champ_por_nombre(nombre, champs) or {"id": None, "nombre": nombre, "icono": "", "tags": []}
        detalle = [
            {
                "campeon": guion["azul"][i] if (i % 2 == 0) else guion["rojo"][i],
                "campeonId": 0,
                "icono": (_champ_por_nombre(guion["azul"][i] if (i % 2 == 0) else guion["rojo"][i], champs) or {}).get("icono") or "",
                "gano": i % 2 == 0 or wr >= 4,
                "kda": round(2.0 + i * 0.6, 2),
                "asesinatos": 4 + i,
                "muertes": 3,
                "asistencias": 6 + i,
                "cs": 180 + i * 12,
                "csMin": round(6.4 + i * 0.3, 1),
                "oroMin": 380 + i * 15,
                "dano": 18000 + i * 1500,
                "vision": 18 + i,
                "duracion": round(28 + i * 1.5, 1),
                "cuando": int(time.time()) - (i + 1) * 86400,
            }
            for i in range(5)
        ]
        return {
            "nick": nick, "nombre": f"{nick} Demo", "alias": nick, "pais": "MX", "fotoJugador": "",
            "cuenta": f"{nick}#DEMO", "tieneCuenta": True, "motivo": "",
            "foto": "", "nivel": 240, "rango": rango,
            "rangoDatos": {"tier": rango.split()[0].upper() if rango else "", "rank": "I", "lp": 40, "wins": 60, "losses": 55},
            "maestria": {"nivel": 9, "puntos": maestria, "ultima": int(time.time() * 1000) - 3 * 86400000}, "maestriaTotal": 520000,
            "forma": {
                "partidas": 5, "victorias": wr, "winrate": wr / 5, "kda": 3.4, "csMin": 7.1,
                "oroMin": 410, "dano": 21000, "danoMin": 720, "vision": 20, "visionMin": 0.7,
                "racha": 2 if wr >= 3 else -1, "consistencia": 0.72,
                "campeonPartidas": 2, "winrateCampeon": 0.5, "detalle": detalle,
            },
            "ejes": {"rango": min(100.0, compuesto + 5), "maestria": min(100.0, maestria / 7000), "forma": min(100.0, wr / 5 * 100)},
            "compuesto": compuesto,
            "campeon": {"id": entrada.get("id"), "nombre": entrada.get("nombre") or nombre, "icono": entrada.get("icono") or "", "tags": entrada.get("tags") or []},
        }

    parejas = [
        (74, 60, "Diamond II", 420000, 4, "Platinum I", 180000, 2),
        (52, 44, "Master 120 LP", 610000, 3, "Diamond III", 240000, 3),
        (58, 68, "Emerald I", 300000, 2, "Grandmaster 210 LP", 720000, 4),
        (66, 55, "Diamond I", 380000, 3, "Platinum II", 150000, 2),
        (60, 63, "Diamond II", 260000, 3, "Diamond II", 340000, 3),
    ]
    carriles = []
    for i, rol in enumerate(ROLES):
        ca, cr, ra, ma, wa, rr, mr, wrr = parejas[i]
        azul = jugador(guion["azul"][i], nicks["azul"][i], ca, ra, ma, wa)
        rojo = jugador(guion["rojo"][i], nicks["rojo"][i], cr, rr, mr, wrr)
        carriles.append({"rol": rol, "etiqueta": ETIQUETA_ROL[rol], "azul": azul, "rojo": rojo, "ventaja": _ventaja(ca, cr)})
    return {
        "fuente": "demo", "actualizado": time.time(), "claveRiot": True,
        "pesos": dict(_pesos), "bo": 3, "serie": "1-1", "ronda": "Copa Anáhuac · Semifinal",
        "competicion": "Copa Anáhuac 2026", "competicionLogo": "",
        "equipos": {"azul": {"nombre": "UAX Leones", "siglas": "UAX", "logo": "", "color": "#ff9500"},
                    "rojo": {"nombre": "ITAM Búhos", "siglas": "ITAM", "logo": "", "color": "#026100"}},
        "carriles": carriles,
        "dupla": {"azul": {"compuesto": 62, "nombres": nicks["azul"][3:]}, "rojo": {"compuesto": 58, "nombres": nicks["rojo"][3:]}, "ventaja": _ventaja(62, 58)},
        "resumen": {"carrilesAzul": 2, "carrilesRojo": 2, "pares": 1, "favorito": "azul", "favoritoPct": 53,
                    "frases": ["Azul gana 2 de 5 carriles", "Mid: ventaja roja (EmperadorITAM)", "Bot: ventaja azul (PólvoraFina)"]},
    }
