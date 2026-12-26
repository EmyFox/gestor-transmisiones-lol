"""Datos de partida en vivo desde la Live Client Data API del cliente de LoL.

La API vive en el propio equipo (https://127.0.0.1:2999/liveclientdata) y usa un
certificado autofirmado, así que se consulta sin validar TLS. Nunca lanza error
hacia arriba cuando no hay partida: devuelve ``active: False`` para que el overlay
pueda caer al marcador manual.
"""

from __future__ import annotations

import json
import ssl
import threading
import time
import urllib.error
import urllib.request
from typing import Any

LIVE_URL = "https://127.0.0.1:2999/liveclientdata/allgamedata"
DDRAGON_VERSIONS = "https://ddragon.leagueoflegends.com/api/versions.json"
DDRAGON_ITEMS = "https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/item.json"
DDRAGON_CHAMPIONS = "https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/champion.json"

# La Grieta: primeros spawns y reapariciones estándar (segundos).
DRAGON_FIRST = 5 * 60
DRAGON_RESPAWN = 5 * 60
ELDER_RESPAWN = 6 * 60
BARON_FIRST = 20 * 60
BARON_RESPAWN = 6 * 60

_CACHE_TTL = 0.25
_DDRAGON_TTL = 6 * 60 * 60

_lock = threading.Lock()
_cache: dict[str, Any] = {"at": 0.0, "data": None}
_ddragon: dict[str, Any] = {"at": 0.0, "version": None}
_items: dict[str, Any] = {"at": 0.0, "version": None, "values": {}}
_champs: dict[str, Any] = {"at": 0.0, "version": None, "por_id": {}, "por_nombre": {}}

_CTX = ssl.create_default_context()
_CTX.check_hostname = False
_CTX.verify_mode = ssl.CERT_NONE

_RAW_PREFIX = "game_character_displayname_"


def _get_json(url: str, timeout: float) -> Any:
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout, context=_CTX) as response:
        return json.loads(response.read().decode("utf-8", errors="replace"))


def ddragon_version() -> str | None:
    """Versión de Data Dragon para armar las URLs de iconos (se cachea 6 h)."""
    now = time.time()
    with _lock:
        if _ddragon["version"] and now - _ddragon["at"] < _DDRAGON_TTL:
            return _ddragon["version"]
    try:
        versiones = _get_json(DDRAGON_VERSIONS, timeout=4)
        version = str(versiones[0]) if isinstance(versiones, list) and versiones else None
    except Exception:
        version = None
    # Si falla, se intenta de nuevo en 5 minutos en lugar de cada petición.
    with _lock:
        _ddragon["version"] = version or _ddragon["version"]
        _ddragon["at"] = now if version else now - _DDRAGON_TTL + 300
    return _ddragon["version"]


def _item_values(version: str | None) -> dict[str, int]:
    """Coste total en oro de cada objeto, cacheado por versión de Data Dragon.

    La Live Client API no expone oro por jugador, así que el HUD usa el valor
    del inventario como aproximación de oro invertido.
    """
    if not version:
        return {}
    now = time.time()
    with _lock:
        if _items["version"] == version and now - _items["at"] < _DDRAGON_TTL:
            return dict(_items["values"])
    valores: dict[str, int] = {}
    try:
        datos = _get_json(DDRAGON_ITEMS.format(version=version), timeout=8)
        for clave, item in (datos.get("data") or {}).items():
            oro = item.get("gold") or {}
            valores[str(clave)] = int(oro.get("total") or 0)
    except Exception:
        if _items["version"] == version:
            valores = dict(_items["values"])
    with _lock:
        _items["version"] = version
        _items["values"] = valores
        _items["at"] = now if valores else now - _DDRAGON_TTL + 300
    return valores


def champions_ddragon() -> dict[str, dict[str, Any]]:
    """Campeones de Data Dragon: por idName y por nombre → id numérico, nombre, icono y tags."""
    version = ddragon_version()
    if not version:
        return {}
    now = time.time()
    with _lock:
        if _champs["version"] == version and now - _champs["at"] < _DDRAGON_TTL:
            return {"por_id": dict(_champs["por_id"]), "por_nombre": dict(_champs["por_nombre"])}
    por_id: dict[str, Any] = {}
    por_nombre: dict[str, Any] = {}
    try:
        datos = _get_json(DDRAGON_CHAMPIONS.format(version=version), timeout=8)
        for id_name, champ in (datos.get("data") or {}).items():
            entrada = {
                "id": int(champ.get("key") or 0) or None,
                "idName": str(id_name),
                "nombre": str(champ.get("name") or ""),
                "tags": list(champ.get("tags") or []),
                "icono": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/champion/{id_name}.png",
            }
            por_id[str(id_name).lower()] = entrada
            if entrada["nombre"]:
                por_nombre[entrada["nombre"].lower()] = entrada
    except Exception:  # noqa: BLE001 - sin internet se devuelve lo que haya
        por_id = dict(_champs["por_id"])
        por_nombre = dict(_champs["por_nombre"])
    with _lock:
        _champs["version"] = version
        _champs["por_id"] = por_id
        _champs["por_nombre"] = por_nombre
        _champs["at"] = now if por_id else now - _DDRAGON_TTL + 300
    return {"por_id": por_id, "por_nombre": por_nombre}


def _champion_key(player: dict[str, Any]) -> str:
    """Clave de Data Dragon: 'game_character_displayname_MonkeyKing' -> MonkeyKing."""
    raw = str(player.get("rawChampionName") or "")
    if raw.startswith(_RAW_PREFIX):
        return raw[len(_RAW_PREFIX) :]
    nombre = str(player.get("championName") or "")
    return nombre.replace(" ", "").replace("'", "").replace("&", "").replace(".", "")


def _normalize_player(player: dict[str, Any], valores: dict[str, int] | None = None) -> dict[str, Any]:
    scores = player.get("scores") or {}
    spells = player.get("summonerSpells") or {}
    items = []
    for item in player.get("items") or []:
        cantidad = int(item.get("count") or 1)
        item_id = item.get("itemID")
        items.append(
            {
                "id": item_id,
                "name": item.get("displayName") or "",
                "count": cantidad,
                "slot": item.get("slot"),
                "value": int((valores or {}).get(str(item_id), 0)) * cantidad,
            }
        )
    # Optional telemetry: preserve missing values rather than inventing full bars.
    stats = player.get("championStats") or {}
    def number(key: str) -> float | None:
        value = stats.get(key)
        return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None
    return {
        "health": number("currentHealth"), "maxHealth": number("maxHealth"),
        "resource": number("resourceValue"), "maxResource": number("resourceMax"),
        "resourceType": stats.get("resourceType") or "",
        "champion": player.get("championName") or "",
        "championKey": _champion_key(player),
        "name": player.get("riotIdGameName") or player.get("summonerName") or "",
        "tag": player.get("riotIdTagLine") or "",
        "cameraAliases": [str(player[k]) for k in ("summonerName", "riotId") if player.get(k)],
        "level": int(player.get("level") or 1),
        "position": player.get("position") or "",
        "kills": int(scores.get("kills") or 0),
        "deaths": int(scores.get("deaths") or 0),
        "assists": int(scores.get("assists") or 0),
        "cs": int(scores.get("creepScore") or 0),
        "wards": round(float(scores.get("wardScore") or 0), 1),
        "dead": bool(player.get("isDead")),
        "respawn": round(float(player.get("respawnTimer") or 0), 1),
        "items": items,
        "itemsValue": sum(entrada["value"] for entrada in items),
        "spells": [
            (spells.get("summonerSpellOne") or {}).get("displayName") or "",
            (spells.get("summonerSpellTwo") or {}).get("displayName") or "",
        ],
    }


def _owner_side(objetivo: str, killer_side: str | None) -> str | None:
    """Lado al que se le acredita la caída. T1 = Order (azul), T2 = Chaos (rojo)."""
    if killer_side:
        return killer_side
    if objetivo.startswith("Turret_T1") or objetivo.startswith("Inhib_T1"):
        return "red"  # cayó una estructura azul: punto para el rojo
    if objetivo.startswith("Turret_T2") or objetivo.startswith("Inhib_T2"):
        return "blue"
    return None


def _objetivos(eventos: list[dict[str, Any]], equipo_de: dict[str, str]) -> dict[str, Any]:
    objetivo: dict[str, Any] = {
        "blue": {"dragons": [], "barons": 0, "heralds": 0, "grubs": 0, "towers": 0, "inhibs": 0, "plates": 0},
        "red": {"dragons": [], "barons": 0, "heralds": 0, "grubs": 0, "towers": 0, "inhibs": 0, "plates": 0},
    }
    ultimo_dragon: float | None = None
    ultimo_baron: float | None = None

    for evento in sorted(eventos, key=lambda e: float(e.get("EventTime") or 0)):
        nombre = str(evento.get("EventName") or "")
        if nombre not in ("DragonKill", "EpicMonsterKill", "BaronKill", "HeraldKill", "HordeKill",
                          "TurretKilled", "InhibKilled", "TurretPlateDestroyed"):
            continue
        momento = float(evento.get("EventTime") or 0)
        asesino = str(evento.get("KillerName") or "")
        lado = equipo_de.get(asesino.lower())
        monstruo = str(evento.get("MonsterType") or "").lower()

        if nombre == "DragonKill" or (nombre == "EpicMonsterKill" and monstruo == "dragon"):
            ultimo_dragon = momento
            destino = _owner_side("", lado)
            if destino:
                objetivo[destino]["dragons"].append(str(evento.get("DragonType") or "Fire"))
        elif nombre == "BaronKill" or (nombre == "EpicMonsterKill" and monstruo == "baron"):
            ultimo_baron = momento
            destino = _owner_side("", lado)
            if destino:
                objetivo[destino]["barons"] += 1
        elif nombre == "HeraldKill" or (nombre == "EpicMonsterKill" and monstruo in ("herald", "riftherald")):
            destino = _owner_side("", lado)
            if destino:
                objetivo[destino]["heralds"] += 1
        elif nombre == "HordeKill" or (nombre == "EpicMonsterKill" and monstruo in ("horde", "voidgrub")):
            destino = _owner_side("", lado)
            if destino:
                objetivo[destino]["grubs"] += 1
        elif nombre == "TurretKilled":
            destino = _owner_side(str(evento.get("TurretKilled") or ""), lado)
            if destino:
                objetivo[destino]["towers"] += 1
        elif nombre == "InhibKilled":
            destino = _owner_side(str(evento.get("InhibKilled") or ""), lado)
            if destino:
                objetivo[destino]["inhibs"] += 1
        elif nombre == "TurretPlateDestroyed":
            destino = equipo_de.get(str(evento.get("KillerName") or "").lower())
            if destino:
                objetivo[destino]["plates"] += 1

    # Próximas apariciones (segundos de partida absolutos).
    elder = any(sum(d != "Elder" for d in objetivo[side]["dragons"]) >= 4 for side in ("blue", "red")) or any(str(e.get("DragonType") or "").lower() == "elder" for e in eventos)
    dragon_next = (ultimo_dragon + (ELDER_RESPAWN if elder else DRAGON_RESPAWN)) if ultimo_dragon is not None else DRAGON_FIRST
    baron_next = (ultimo_baron + BARON_RESPAWN) if ultimo_baron is not None else BARON_FIRST
    objetivo["timers"] = {"dragon": round(dragon_next, 1), "baron": round(baron_next, 1), "dragonType": "Elder" if elder else "Dragon"}
    return objetivo


# Nombres de multikill que usa el cliente (KillStreak = 2..5).
_MULTIKILL = {2: "DOBLE", 3: "TRIPLE", 4: "CUÁDRUPLE", 5: "PENTAKILL"}


def _monstruo(evento: dict[str, Any]) -> str:
    nombre = str(evento.get("EventName") or "")
    monstruo = str(evento.get("MonsterType") or "").lower()
    if nombre == "DragonKill" or (nombre == "EpicMonsterKill" and monstruo == "dragon"):
        return "dragon"
    if nombre == "BaronKill" or (nombre == "EpicMonsterKill" and monstruo == "baron"):
        return "baron"
    if nombre == "HeraldKill" or (nombre == "EpicMonsterKill" and monstruo in ("herald", "riftherald")):
        return "herald"
    if nombre == "HordeKill" or (nombre == "EpicMonsterKill" and monstruo in ("horde", "voidgrub")):
        return "grubs"
    return ""


def _eventos_partida(
    eventos: list[dict[str, Any]], equipo_de: dict[str, str], jugadores: dict[str, dict[str, Any]]
) -> list[dict[str, Any]]:
    """Traduce los eventos crudos del cliente a algo que el HUD pueda animar."""

    def lado_de(nombre: str) -> str | None:
        return equipo_de.get((nombre or "").lower())

    def quien(nombre: str) -> dict[str, Any]:
        ficha = jugadores.get((nombre or "").lower()) or {}
        return {
            "nombre": nombre or "",
            "campeon": ficha.get("champion") or "",
            "clave": ficha.get("championKey") or "",
            "lado": ficha.get("lado") or lado_de(nombre),
        }

    salida: list[dict[str, Any]] = []
    vistos: set[tuple[Any, ...]] = set()

    def agregar(entrada: dict[str, Any]) -> None:
        """Evita duplicados: al rebobinar, el cliente reemite el mismo suceso
        con otro EventID, y no queremos repetirlo en el killfeed ni en la lista."""
        firma = (
            entrada.get("tipo"),
            round(float(entrada.get("tiempo") or 0), 1),
            (entrada.get("asesino") or {}).get("nombre"),
            (entrada.get("victima") or {}).get("nombre"),
            entrada.get("dragon"),
            entrada.get("etiqueta"),
            entrada.get("objetivo"),
        )
        if firma in vistos:
            return
        vistos.add(firma)
        salida.append(entrada)

    for evento in eventos:
        nombre = str(evento.get("EventName") or "")
        if not nombre:
            continue
        momento = round(float(evento.get("EventTime") or 0), 1)
        base: dict[str, Any] = {
            "id": evento.get("EventID"),
            "tiempo": momento,
            "robado": str(evento.get("Stolen") or "").lower() == "true",
        }

        if nombre == "ChampionKill":
            asesino = quien(str(evento.get("KillerName") or ""))
            victima = quien(str(evento.get("VictimName") or ""))
            asistentes = [quien(str(a)) for a in (evento.get("Assisters") or [])]
            agregar({**base, "tipo": "kill", "lado": asesino["lado"], "asesino": asesino,
                           "victima": victima, "asistentes": asistentes})
        elif nombre == "Multikill":
            asesino = quien(str(evento.get("KillerName") or ""))
            racha = int(evento.get("KillStreak") or 0)
            agregar({**base, "tipo": "multikill", "lado": asesino["lado"], "asesino": asesino,
                           "racha": racha, "etiqueta": _MULTIKILL.get(racha, "MULTIKILL")})
        elif nombre == "Ace":
            lado = str(evento.get("AcingTeam") or "").lower()
            lado = "blue" if lado in ("order", "blue", "1") else ("red" if lado in ("chaos", "red", "2") else None)
            agregar({**base, "tipo": "ace", "lado": lado, "asesino": quien(str(evento.get("Acer") or ""))})
        elif monstruo := _monstruo(evento):
            asesino = quien(str(evento.get("KillerName") or ""))
            agregar({**base, "tipo": monstruo, "lado": asesino["lado"], "asesino": asesino,
                           "dragon": str(evento.get("DragonType") or "")})
        elif nombre == "TurretKilled":
            agregar({**base, "tipo": "torre", "lado": _owner_side(str(evento.get("TurretKilled") or ""),
                                                                        lado_de(str(evento.get("KillerName") or ""))),
                           "asesino": quien(str(evento.get("KillerName") or "")),
                           "objetivo": str(evento.get("TurretKilled") or "")})
        elif nombre == "InhibKilled":
            agregar({**base, "tipo": "inhibidor", "lado": _owner_side(str(evento.get("InhibKilled") or ""),
                                                                            lado_de(str(evento.get("KillerName") or ""))),
                           "asesino": quien(str(evento.get("KillerName") or "")),
                           "objetivo": str(evento.get("InhibKilled") or "")})
        elif nombre == "TurretPlateDestroyed":
            agregar({**base, "tipo": "placa", "lado": lado_de(str(evento.get("KillerName") or "")),
                           "asesino": quien(str(evento.get("KillerName") or ""))})
        elif nombre == "FirstBlood":
            nombre_asesino = str(evento.get("Recipient") or evento.get("KillerName") or "")
            agregar({**base, "tipo": "primera_sangre", "lado": lado_de(nombre_asesino),
                           "asesino": quien(nombre_asesino)})
        elif nombre in ("FirstBrick", "FirstTower"):
            agregar({**base, "tipo": "primera_torre", "lado": lado_de(str(evento.get("KillerName") or ""))})
        elif nombre in ("FirstInhibitor",):
            agregar({**base, "tipo": "primer_inhibidor", "lado": lado_de(str(evento.get("KillerName") or ""))})
        elif nombre == "GameEnd":
            agregar({**base, "tipo": "fin", "lado": None, "resultado": str(evento.get("Result") or "")})

    return salida


def _sin_partida(motivo: str) -> dict[str, Any]:
    return {
        "active": False,
        "reason": motivo,
        "ddragon": None,
        "gameTime": 0,
        "gameMode": "",
        "teams": {
            "blue": {"kills": 0, "players": [], "objectives": {"dragons": [], "barons": 0, "towers": 0, "inhibs": 0}},
            "red": {"kills": 0, "players": [], "objectives": {"dragons": [], "barons": 0, "towers": 0, "inhibs": 0}},
        },
        "timers": {"dragon": DRAGON_FIRST, "baron": BARON_FIRST},
    }


_demo_contador = 0


def demo_game(compra: bool = False) -> dict[str, Any]:
    """Datos de ejemplo para ensayar el HUD y las alertas sin partida en curso.

    Con ``compra=True`` se alterna un objeto nuevo en cada llamada para poder
    ver la animación de compra del HUD.
    """
    global _demo_contador

    valores = _item_values(ddragon_version())

    def jugador(champ: str, clave: str, nombre: str, nivel: int, k: int, d: int, a: int, cs: int, wards: float,
                items: list[int], muerto: bool = False, respawn: float = 0.0, *, position: str) -> dict[str, Any]:
        return {
            "champion": champ, "championKey": clave, "name": nombre, "tag": "DEMO",
            "level": nivel, "position": position, "kills": k, "deaths": d, "assists": a, "cs": cs, "wards": wards,
            "dead": muerto, "respawn": respawn,
            "items": [{"id": i, "name": "", "count": 1, "slot": n,
                       "value": int(valores.get(str(i), 0))} for n, i in enumerate(items)],
            "itemsValue": sum(int(valores.get(str(i), 0)) for i in items),
            "spells": ["Destello", "Teleportación"],
        }

    azules = [
        jugador("Aatrox", "Aatrox", "Anáhuac Top", 14, 4, 1, 2, 187, 9.0, [6630, 3047, 3074, 6333, 1031, 3340], position="TOP"),
        jugador("LeeSin", "LeeSin", "Anáhuac Jungla", 13, 5, 2, 6, 143, 21.0, [6692, 3153, 3111, 1031, 1036, 3364], position="JUNGLE"),
        jugador("Ahri", "Ahri", "Anáhuac Medio", 14, 3, 0, 8, 201, 12.0, [6655, 3020, 3157, 3165, 1058, 3340], position="MIDDLE"),
        jugador("Jinx", "Jinx", "Anáhuac Tirador", 13, 2, 1, 5, 219, 7.0, [6672, 3006, 3094, 3031, 3072, 3340], True, 7.4, position="BOTTOM"),
        jugador("Thresh", "Thresh", "Anáhuac Soporte", 11, 0, 1, 11, 34, 38.0, [3869, 3190, 3117, 2055, 1031, 3364], position="UTILITY"),
    ]
    rojos = [
        jugador("Darius", "Darius", "Rival Top", 13, 3, 3, 1, 176, 6.0, [6631, 3111, 3047, 6333, 1031, 3340], position="TOP"),
        jugador("Viego", "Viego", "Rival Jungla", 12, 2, 4, 4, 138, 14.0, [6673, 3153, 3111, 1031, 1036, 3364], position="JUNGLE"),
        jugador("Syndra", "Syndra", "Rival Medio", 13, 2, 2, 3, 194, 8.0, [6655, 3020, 3157, 3165, 1058, 3340], position="MIDDLE"),
        jugador("Kaisa", "Kaisa", "Rival Tirador", 12, 2, 3, 2, 205, 5.0, [6672, 3006, 3094, 3031, 1031, 3340], position="BOTTOM"),
        jugador("Nautilus", "Nautilus", "Rival Soporte", 10, 0, 2, 6, 29, 31.0, [3869, 3190, 3117, 2055, 1031, 3364], position="UTILITY"),
    ]

    equipo_de: dict[str, str] = {}
    indice: dict[str, dict[str, Any]] = {}
    for equipo, jugadores_equipo in (("blue", azules), ("red", rojos)):
        for ficha in jugadores_equipo:
            ficha["lado"] = equipo
            equipo_de[ficha["name"].lower()] = equipo
            indice[ficha["name"].lower()] = ficha

    if compra:
        _demo_contador += 1
        if _demo_contador % 2 == 0:
            # Se cambia la última ranura para que el HUD detecte la compra.
            azules[0]["items"][5] = {"id": 3031, "name": "Filo Infinito", "count": 1, "slot": 5,
                                     "value": int(valores.get("3031", 0))}
            azules[0]["itemsValue"] = sum(int(x.get("value") or 0) for x in azules[0]["items"])

    crudos: list[dict[str, Any]] = [
        {"EventID": 1, "EventName": "GameStart", "EventTime": 0.0},
        {"EventID": 2, "EventName": "FirstBlood", "EventTime": 95.0, "Recipient": "Anáhuac Top"},
        {"EventID": 3, "EventName": "ChampionKill", "EventTime": 95.0, "KillerName": "Anáhuac Top", "VictimName": "Rival Top", "Assisters": ["Anáhuac Jungla"]},
        {"EventID": 4, "EventName": "ChampionKill", "EventTime": 212.0, "KillerName": "Rival Jungla", "VictimName": "Anáhuac Tirador", "Assisters": ["Rival Soporte"]},
        {"EventID": 5, "EventName": "DragonKill", "EventTime": 300.0, "DragonType": "Fire", "KillerName": "Anáhuac Jungla", "Stolen": "False"},
        {"EventID": 6, "EventName": "TurretPlateDestroyed", "EventTime": 330.0, "KillerName": "Anáhuac Medio"},
        {"EventID": 7, "EventName": "ChampionKill", "EventTime": 402.0, "KillerName": "Anáhuac Medio", "VictimName": "Rival Medio", "Assisters": []},
        {"EventID": 8, "EventName": "Multikill", "EventTime": 468.0, "KillerName": "Anáhuac Medio", "KillStreak": 3},
        {"EventID": 9, "EventName": "TurretKilled", "EventTime": 522.0, "TurretKilled": "Turret_T2_L_03_A", "KillerName": "Anáhuac Medio"},
        {"EventID": 10, "EventName": "DragonKill", "EventTime": 604.0, "DragonType": "Water", "KillerName": "Anáhuac Jungla", "Stolen": "False"},
        {"EventID": 11, "EventName": "DragonKill", "EventTime": 905.0, "DragonType": "Air", "KillerName": "Rival Jungla", "Stolen": "True"},
        {"EventID": 12, "EventName": "ChampionKill", "EventTime": 1_180.0, "KillerName": "Anáhuac Tirador", "VictimName": "Rival Tirador", "Assisters": ["Anáhuac Soporte"]},
        {"EventID": 13, "EventName": "Ace", "EventTime": 1_196.0, "Acer": "Anáhuac Medio", "AcingTeam": "ORDER"},
        {"EventID": 14, "EventName": "BaronKill", "EventTime": 1_218.0, "KillerName": "Anáhuac Jungla", "Stolen": "False"},
        {"EventID": 15, "EventName": "DragonKill", "EventTime": 1_265.0, "DragonType": "Chemtech", "KillerName": "Anáhuac Jungla", "Stolen": "False"},
        {"EventID": 16, "EventName": "InhibKilled", "EventTime": 1_300.0, "InhibKilled": "Inhib_T2_01_A", "KillerName": "Anáhuac Top"},
    ]

    objetivos = _objetivos(crudos, equipo_de)
    eventos = _eventos_partida(crudos, equipo_de, indice)

    return {
        "active": True,
        "reason": "demo",
        "ddragon": ddragon_version(),
        "gameTime": 1_310.0,
        "gameMode": "CLASSIC",
        "mapNumber": 11,
        "seguido": "Anáhuac Jungla",
        "teams": {
            "blue": {"kills": 14, "players": azules, "objectives": objetivos["blue"]},
            "red": {"kills": 9, "players": rojos, "objectives": objetivos["red"]},
        },
        "timers": objetivos["timers"],
        "eventos": eventos,
        "totalEventos": len(eventos),
    }


def live_game(forzar: bool = False) -> dict[str, Any]:
    """Estado normalizado de la partida en curso (con caché corta)."""
    ahora = time.time()
    with _lock:
        if not forzar and _cache["data"] is not None and ahora - _cache["at"] < _CACHE_TTL:
            return _cache["data"]

    resultado: dict[str, Any] | None = None
    crudo: dict[str, Any] | None = None
    try:
        crudo = _get_json(LIVE_URL, timeout=2.5)
    except urllib.error.HTTPError as exc:
        # El cliente responde 404 cuando no hay partida en curso.
        resultado = _sin_partida("sin partida" if exc.code == 404 else f"HTTP {exc.code}")
    except urllib.error.URLError:
        resultado = _sin_partida("cliente de LoL no disponible")
    except Exception as exc:  # noqa: BLE001 - cualquier fallo se reporta como sin datos
        resultado = _sin_partida(f"{type(exc).__name__}")

    if resultado is not None or crudo is None:
        resultado = resultado or _sin_partida("sin datos")
        with _lock:
            _cache["data"] = resultado
            _cache["at"] = ahora
        return resultado

    valores = _item_values(ddragon_version())
    jugadores = [_normalize_player(p, valores) for p in crudo.get("allPlayers") or []]
    equipos: dict[str, list[dict[str, Any]]] = {"blue": [], "red": []}
    equipo_de: dict[str, str] = {}
    indice: dict[str, dict[str, Any]] = {}
    for jugador, original in zip(jugadores, crudo.get("allPlayers") or []):
        lado = "blue" if str(original.get("team")) == "ORDER" else "red"
        jugador["lado"] = lado
        equipos[lado].append(jugador)
        for clave in (jugador["name"], original.get("summonerName") or "", original.get("riotId") or ""):
            if clave:
                equipo_de[str(clave).lower()] = lado
                indice[str(clave).lower()] = jugador

    # allPlayers may omit stats; only attach activePlayer telemetry to its exact identity.
    active_player = crudo.get("activePlayer") or {}
    active_name = active_player.get("riotIdGameName") or active_player.get("summonerName") or ""
    target = indice.get(str(active_name).lower())
    if target is not None and active_player.get("championStats"):
        telemetry = _normalize_player(active_player)
        for key in ("health", "maxHealth", "resource", "maxResource", "resourceType"):
            target[key] = telemetry[key]

    datos_juego = crudo.get("gameData") or {}
    eventos_crudos = (crudo.get("events") or {}).get("Events") or []
    objetivos = _objetivos(eventos_crudos, equipo_de)
    eventos = _eventos_partida(eventos_crudos, equipo_de, indice)

    resultado = {
        "active": True,
        "reason": "",
        "ddragon": ddragon_version(),
        "gameTime": round(float(datos_juego.get("gameTime") or 0), 1),
        "gameMode": datos_juego.get("gameMode") or "",
        "mapNumber": datos_juego.get("mapNumber"),
        "teams": {
            "blue": {
                "kills": sum(j["kills"] for j in equipos["blue"]),
                "players": equipos["blue"],
                "objectives": objetivos["blue"],
            },
            "red": {
                "kills": sum(j["kills"] for j in equipos["red"]),
                "players": equipos["red"],
                "objectives": objetivos["red"],
            },
        },
        "timers": objetivos["timers"],
        "eventos": eventos[-120:],
        "totalEventos": len(eventos),
    }

    with _lock:
        _cache["data"] = resultado
        _cache["at"] = ahora
    return resultado
