"""Clave de la API de Riot para verificar a los jugadores registrados.

La clave (de prueba o de producción) se guarda en ``backend/.env`` y se lee
al instante, sin reiniciar el servidor. La verificación usa las APIs oficiales:
Account-V1 por Riot ID, Summoner-V4 para nivel e icono y League-V4 para el rango.
"""

from __future__ import annotations

import json
import os
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ENV_PATH = Path(os.environ.get("FOX_ENV_PATH") or (Path(__file__).resolve().parents[1] / ".env"))

# Plataforma -> host regional (Account-V1) y host de plataforma (Summoner/League).
PLATAFORMAS: dict[str, dict[str, str]] = {
    "la1": {"regional": "americas", "nombre": "LATAM Norte"},
    "la2": {"regional": "americas", "nombre": "LATAM Sur"},
    "na1": {"regional": "americas", "nombre": "Norteamérica"},
    "br1": {"regional": "americas", "nombre": "Brasil"},
    "oc1": {"regional": "sea", "nombre": "Oceanía"},
    "euw1": {"regional": "europe", "nombre": "Europa Oeste"},
    "eun1": {"regional": "europe", "nombre": "Europa Nórdica"},
    "tr1": {"regional": "europe", "nombre": "Turquía"},
    "ru": {"regional": "europe", "nombre": "Rusia"},
    "kr": {"regional": "asia", "nombre": "Corea"},
    "jp1": {"regional": "asia", "nombre": "Japón"},
    "sg2": {"regional": "sea", "nombre": "Singapur"},
    "th2": {"regional": "sea", "nombre": "Tailandia"},
    "tw2": {"regional": "sea", "nombre": "Taiwán"},
    "vn2": {"regional": "sea", "nombre": "Vietnam"},
    "ph2": {"regional": "sea", "nombre": "Filipinas"},
}

REGION_POR_DEFECTO = "la1"
_CTX = ssl.create_default_context()

# Cloudflare (que protege la API de Riot) bloquea con error 1010 al User-Agent
# por defecto de urllib («Python-urllib/3.x»). Un agente identificable evita el
# falso «clave caducada» y es lo que Riot recomienda para aplicaciones.
_USER_AGENT = "OBS-FOX/1.0 (panel de torneos; contacto: anahuac-esports)"


def _leer_env() -> dict[str, str]:
    datos: dict[str, str] = {}
    try:
        for linea in ENV_PATH.read_text(encoding="utf-8").splitlines():
            limpia = linea.strip()
            if not limpia or limpia.startswith("#") or "=" not in limpia:
                continue
            clave, _, valor = limpia.partition("=")
            datos[clave.strip()] = valor.strip().strip("'\"")
    except Exception:
        pass
    return datos


def _escribir_env(cambios: dict[str, str | None]) -> None:
    """Actualiza o borra claves de .env conservando el resto de líneas."""
    lineas = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.exists() else []
    pendientes = dict(cambios)
    salida: list[str] = []
    for linea in lineas:
        limpia = linea.strip()
        if limpia and not limpia.startswith("#") and "=" in limpia:
            clave = limpia.partition("=")[0].strip()
            if clave in pendientes:
                valor = pendientes.pop(clave)
                if valor:
                    salida.append(f"{clave}={valor}")
                continue
        salida.append(linea)
    for clave, valor in pendientes.items():
        if valor:
            salida.append(f"{clave}={valor}")
    ENV_PATH.write_text("\n".join(salida).rstrip() + "\n", encoding="utf-8")


def _clave() -> str:
    return (os.environ.get("FOX_RIOT_API_KEY") or _leer_env().get("FOX_RIOT_API_KEY") or "").strip()


def _region() -> str:
    region = (os.environ.get("FOX_RIOT_REGION") or _leer_env().get("FOX_RIOT_REGION") or REGION_POR_DEFECTO)
    region = str(region).strip().lower()
    return region if region in PLATAFORMAS else REGION_POR_DEFECTO


def _tipo(clave: str) -> str:
    if not clave:
        return ""
    return "prueba" if clave.upper().startswith("RGAPI-") else "produccion"


def config() -> dict[str, Any]:
    clave = _clave()
    region = _region()
    return {
        "tieneClave": bool(clave),
        "tipo": _tipo(clave),
        "pista": f"…{clave[-4:]}" if clave else "",
        "region": region,
        "regionNombre": PLATAFORMAS[region]["nombre"],
        "plataformas": [{"id": pid, "nombre": datos["nombre"]} for pid, datos in PLATAFORMAS.items()],
        "archivo": ENV_PATH.name,
    }


def guardar(api_key: str | None = None, region: str | None = None) -> dict[str, Any]:
    cambios: dict[str, str | None] = {}
    if api_key is not None:
        limpia = api_key.strip()
        cambios["FOX_RIOT_API_KEY"] = limpia or None
        if limpia:
            os.environ["FOX_RIOT_API_KEY"] = limpia
        else:
            os.environ.pop("FOX_RIOT_API_KEY", None)
    if region is not None:
        elegida = str(region).strip().lower()
        if elegida not in PLATAFORMAS:
            return {"ok": False, "motivo": "Región desconocida."}
        cambios["FOX_RIOT_REGION"] = elegida
        os.environ["FOX_RIOT_REGION"] = elegida
    try:
        _escribir_env(cambios)
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"No se pudo guardar en .env ({type(exc).__name__})."}
    return {"ok": True, **config()}


def _peticion(url: str, clave: str, timeout: float = 6.0, reintentos: int = 2) -> Any:
    """GET a Riot con reintento automático ante el límite de peticiones (429)."""
    req = urllib.request.Request(
        url,
        headers={"X-Riot-Token": clave, "Accept": "application/json", "User-Agent": _USER_AGENT},
    )
    intento = 0
    while True:
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=_CTX) as respuesta:
                return json.loads(respuesta.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and intento < reintentos:
                try:
                    espera = float(exc.headers.get("Retry-After") or 1.0)
                except Exception:  # noqa: BLE001
                    espera = 1.0
                time.sleep(min(12.0, max(0.5, espera)))
                intento += 1
                continue
            raise


def _error(exc: Exception) -> str:
    if isinstance(exc, urllib.error.HTTPError):
        # Riot va detrás de Cloudflare: si el bloqueo es del borde (error 1010),
        # la clave puede ser válida y conviene decirlo sin culpar a la clave.
        try:
            cuerpo = exc.read().decode("utf-8", "replace")
        except Exception:
            cuerpo = ""
        if "cloudflare_error" in cuerpo or "browser_signature" in cuerpo or "Error 1010" in cuerpo:
            return "Cloudflare bloqueó la petición (error 1010); la clave puede ser válida. Reintenta o cambia de red."
        return {
            400: "La cuenta debe venir como Nick#TAG.",
            401: "Clave inválida o revocada por Riot.",
            403: "Clave inválida, caducada o sin permisos (las claves de desarrollo duran 24 h).",
            404: "No existe esa cuenta en esta región.",
            429: "Se alcanzó el límite de peticiones; espera un momento.",
        }.get(exc.code, f"Riot respondió HTTP {exc.code}.")
    if isinstance(exc, urllib.error.URLError):
        return "Sin conexión con la API de Riot."
    return f"{type(exc).__name__}: {exc}"


def probar() -> dict[str, Any]:
    """Comprobación barata de la clave con el estado de la plataforma."""
    clave = _clave()
    if not clave:
        return {"ok": False, "motivo": "Falta la clave de Riot."}
    region = _region()
    try:
        datos = _peticion(f"https://{region}.api.riotgames.com/lol/status/v4/platform-data", clave)
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": _error(exc)}
    return {"ok": True, "incidentes": len(datos.get("incidents") or []), "region": region}


def _partir_cuenta(cuenta: str) -> tuple[str, str] | None:
    texto = " ".join(str(cuenta or "").split()).strip()
    if "#" not in texto:
        return None
    nombre, _, tag = texto.rpartition("#")
    if not nombre.strip() or not tag.strip():
        return None
    return nombre.strip(), tag.strip()


def _rango(entrada: dict[str, Any]) -> str:
    tier = str(entrada.get("tier") or "").capitalize()
    division = str(entrada.get("rank") or "")
    texto = f"{tier} {division}".strip()
    lp = entrada.get("leaguePoints")
    if lp is not None:
        texto += f" · {lp} LP"
    return texto


def _detalle(pid: str, puuid: str, clave: str) -> dict[str, Any]:
    """Nivel, icono y rango de solitario para un puuid (todo opcional)."""
    detalle: dict[str, Any] = {"nivel": None, "icono": "", "rango": ""}
    try:
        invocador = _peticion(f"https://{pid}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/{puuid}", clave)
        detalle["nivel"] = invocador.get("summonerLevel")
        icono = invocador.get("profileIconId")
        if icono:
            detalle["iconoId"] = icono
            detalle["icono"] = (
                "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/"
                f"profile-icons/{icono}.jpg"
            )
    except Exception:  # noqa: BLE001 - el nivel es opcional
        pass
    try:
        entradas = _peticion(f"https://{pid}.api.riotgames.com/lol/league/v4/entries/by-puuid/{puuid}", clave)
        for entrada in entradas or []:
            if entrada.get("queueType") == "RANKED_SOLO_5x5":
                detalle["rango"] = _rango(entrada)
                detalle["rangoDatos"] = {
                    "tier": str(entrada.get("tier") or ""),
                    "rank": str(entrada.get("rank") or ""),
                    "lp": int(entrada.get("leaguePoints") or 0),
                    "wins": int(entrada.get("wins") or 0),
                    "losses": int(entrada.get("losses") or 0),
                }
                break
    except Exception:  # noqa: BLE001 - el rango es opcional
        pass
    return detalle


def verificar(cuenta: str, region: str | None = None) -> dict[str, Any]:
    """Busca la cuenta por Riot ID (Nick#TAG) y devuelve nivel, icono y rango."""
    clave = _clave()
    if not clave:
        return {"ok": False, "motivo": "Configura primero la clave de Riot en la sección APIs."}
    partes = _partir_cuenta(cuenta)
    if not partes:
        return {"ok": False, "motivo": "La cuenta debe venir como Nick#TAG (añádela en la ficha)."}
    nombre, tag = partes
    pid = str(region or _region()).strip().lower()
    if pid not in PLATAFORMAS:
        pid = REGION_POR_DEFECTO
    regional = PLATAFORMAS[pid]["regional"]
    try:
        encontrada = _peticion(
            f"https://{regional}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/"
            f"{urllib.parse.quote(nombre, safe='')}/{urllib.parse.quote(tag, safe='')}",
            clave,
        )
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": _error(exc)}
    puuid = str(encontrada.get("puuid") or "")
    resultado: dict[str, Any] = {
        "ok": True,
        "encontrado": True,
        "cuenta": f"{encontrada.get('gameName') or nombre}#{encontrada.get('tagLine') or tag}",
        "puuid": puuid,
        "region": pid,
        "regionNombre": PLATAFORMAS[pid]["nombre"],
        "nivel": None,
        "icono": "",
        "rango": "",
    }
    if not puuid:
        return resultado
    resultado.update(_detalle(pid, puuid, clave))
    return resultado


def buscar(nombre: str, region: str | None = None) -> dict[str, Any]:
    """Verifica si existe un usuario por Riot ID (Nick#TAG) o por nombre.

    Con ``#`` usa Account-V1 (Riot ID exacto). Sin ``#`` prueba Summoner-V4 por
    nombre de invocador y resuelve el Riot ID; si la región ya no lo soporta,
    devuelve un motivo claro para usar el Riot ID.
    """
    clave = _clave()
    if not clave:
        return {"ok": False, "motivo": "Configura primero la clave de Riot en la sección APIs."}
    texto = " ".join(str(nombre or "").split()).strip()
    if not texto:
        return {"ok": False, "motivo": "Escribe un nombre o un Riot ID (Nick#TAG)."}
    pid = str(region or _region()).strip().lower()
    if pid not in PLATAFORMAS:
        pid = REGION_POR_DEFECTO
    regional = PLATAFORMAS[pid]["regional"]

    if "#" in texto:
        return verificar(texto, pid)

    try:
        invocador = _peticion(
            f"https://{pid}.api.riotgames.com/lol/summoner/v4/summoners/by-name/{urllib.parse.quote(texto, safe='')}",
            clave,
        )
    except Exception as exc:  # noqa: BLE001
        return {
            "ok": False,
            "encontrado": False,
            "motivo": f"{_error(exc)} La búsqueda por nombre puede no estar disponible; usa el Riot ID (Nick#TAG).",
        }
    puuid = str(invocador.get("puuid") or "")
    if not puuid:
        return {"ok": False, "encontrado": False, "motivo": "Riot no devolvió una cuenta para ese nombre."}
    cuenta = texto
    try:
        acc = _peticion(f"https://{regional}.api.riotgames.com/riot/account/v1/accounts/by-puuid/{puuid}", clave)
        cuenta = f"{acc.get('gameName') or texto}#{acc.get('tagLine') or ''}".rstrip("#")
    except Exception:  # noqa: BLE001 - el Riot ID es un extra
        pass
    resultado: dict[str, Any] = {
        "ok": True,
        "encontrado": True,
        "cuenta": cuenta,
        "puuid": puuid,
        "region": pid,
        "regionNombre": PLATAFORMAS[pid]["nombre"],
        "nivel": None,
        "icono": "",
        "rango": "",
    }
    resultado.update(_detalle(pid, puuid, clave))
    return resultado


# ── Estadísticas para el análisis pre game ──────────────────────────────────

_match_cache: dict[str, dict[str, Any]] = {}
_match_lock = threading.Lock()


def maestria(pid: str, puuid: str, campeon_id: int, clave: str | None = None) -> dict[str, Any]:
    """Maestría del jugador con un campeón concreto (nivel y puntos)."""
    token = clave or _clave()
    if not token or not puuid or not campeon_id:
        return {"nivel": 0, "puntos": 0, "ultima": 0}
    try:
        datos = _peticion(
            f"https://{pid}.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/"
            f"by-puuid/{puuid}/by-champion/{int(campeon_id)}",
            token,
        )
        return {
            "nivel": int(datos.get("championLevel") or 0),
            "puntos": int(datos.get("championPoints") or 0),
            "ultima": int(datos.get("lastPlayTime") or 0),
        }
    except Exception:  # noqa: BLE001 - la maestría es un extra
        return {"nivel": 0, "puntos": 0, "ultima": 0}


def maestria_total(pid: str, puuid: str, clave: str | None = None) -> int:
    """Puntuación total de maestría (amplitud del pool)."""
    token = clave or _clave()
    if not token or not puuid:
        return 0
    try:
        return int(
            _peticion(
                f"https://{pid}.api.riotgames.com/lol/champion-mastery/v4/scores/"
                f"by-puuid/totalchampionmasteryscore/{puuid}",
                token,
            )
            or 0
        )
    except Exception:  # noqa: BLE001
        return 0


def _match(regional: str, match_id: str, clave: str) -> dict[str, Any]:
    with _match_lock:
        cacheado = _match_cache.get(match_id)
    if cacheado is not None:
        return cacheado
    datos = _peticion(f"https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}", clave)
    with _match_lock:
        _match_cache[match_id] = datos
    return datos


def forma_reciente(pid: str, puuid: str, n: int = 5, campeon_id: int | None = None) -> dict[str, Any]:
    """Últimas n partidas de solitario: victorias, KDA, CS/min, racha, consistencia,
    medias de oro/daño/visión y el detalle de cada partida."""
    base: dict[str, Any] = {
        "partidas": 0,
        "victorias": 0,
        "winrate": None,
        "kda": None,
        "csMin": None,
        "oroMin": None,
        "dano": None,
        "danoMin": None,
        "vision": None,
        "visionMin": None,
        "racha": 0,
        "consistencia": None,
        "campeonPartidas": 0,
        "winrateCampeon": None,
        "detalle": [],
    }
    clave = _clave()
    if not clave or not puuid:
        return base
    regional = PLATAFORMAS[pid]["regional"]
    try:
        ids = _peticion(
            f"https://{regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/{puuid}/ids"
            f"?queue=420&count={max(1, min(20, int(n)))}",
            clave,
        )
    except Exception:  # noqa: BLE001
        return base
    if not isinstance(ids, list) or not ids:
        return base

    ganadas: list[bool] = []
    kdas: list[float] = []
    cs_min: list[float] = []
    oros_min: list[float] = []
    danos: list[float] = []
    danos_min: list[float] = []
    visiones: list[float] = []
    vision_min: list[float] = []
    detalle: list[dict[str, Any]] = []
    con_campeon = 0
    ganadas_campeon = 0
    for partida_id in ids:
        try:
            partida = _match(regional, str(partida_id), clave)
        except Exception:  # noqa: BLE001
            continue
        info = partida.get("info") or {}
        duracion = float(info.get("gameDuration") or 0) or 1.0
        minutos = duracion / 60
        for participante in info.get("participants") or []:
            if str(participante.get("puuid")) != puuid:
                continue
            gano = bool(participante.get("win"))
            muertes = int(participante.get("deaths") or 0)
            asesinatos = int(participante.get("kills") or 0)
            asistencias = int(participante.get("assists") or 0)
            kda = (asesinatos + asistencias) / max(1, muertes)
            cs = int(participante.get("totalMinionsKilled") or 0) + int(participante.get("neutralMinionsKilled") or 0)
            oro = int(participante.get("goldEarned") or 0)
            dano = int(participante.get("totalDamageDealtToChampions") or 0)
            vision = int(participante.get("visionScore") or 0)
            ganadas.append(gano)
            kdas.append(kda)
            cs_min.append(cs / minutos)
            oros_min.append(oro / minutos)
            danos.append(float(dano))
            danos_min.append(dano / minutos)
            visiones.append(float(vision))
            vision_min.append(vision / minutos)
            detalle.append({
                "campeon": str(participante.get("championName") or ""),
                "campeonId": int(participante.get("championId") or 0),
                "gano": gano,
                "kda": round(kda, 2),
                "asesinatos": asesinatos,
                "muertes": muertes,
                "asistencias": asistencias,
                "cs": cs,
                "csMin": round(cs / minutos, 1),
                "oroMin": round(oro / minutos),
                "dano": dano,
                "vision": vision,
                "duracion": round(minutos, 1),
                "cuando": int(info.get("gameEndTimestamp") or info.get("gameCreation") or 0),
            })
            if campeon_id and int(participante.get("championId") or 0) == int(campeon_id):
                con_campeon += 1
                if gano:
                    ganadas_campeon += 1
            break

    if not ganadas:
        return base

    racha = 0
    tipo = ganadas[0]
    for gano in ganadas:
        if gano != tipo:
            break
        racha += 1
    racha = racha if tipo else -racha

    media_kda = sum(kdas) / len(kdas)
    desviacion = (sum((valor - media_kda) ** 2 for valor in kdas) / len(kdas)) ** 0.5
    consistencia = max(0.0, min(1.0, 1 - (desviacion / media_kda if media_kda > 0 else 1)))
    victorias = sum(1 for gano in ganadas if gano)

    return {
        "partidas": len(ganadas),
        "victorias": victorias,
        "winrate": round(victorias / len(ganadas), 3),
        "kda": round(media_kda, 2),
        "csMin": round(sum(cs_min) / len(cs_min), 1),
        "oroMin": round(sum(oros_min) / len(oros_min)),
        "dano": round(sum(danos) / len(danos)),
        "danoMin": round(sum(danos_min) / len(danos_min)),
        "vision": round(sum(visiones) / len(visiones), 1),
        "visionMin": round(sum(vision_min) / len(vision_min), 2),
        "racha": racha,
        "consistencia": round(consistencia, 3),
        "campeonPartidas": con_campeon,
        "winrateCampeon": round(ganadas_campeon / con_campeon, 3) if con_campeon else None,
        "detalle": detalle,
    }
