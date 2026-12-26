"""Repetición instantánea con la Replay API del cliente de LoL.

La misma API que usa League Director (https://127.0.0.1:2999/replay). Permite
rebobinar la partida, seguir al asesino y cambiar el campo de visión sin
depender del buffer de OBS.
"""

from __future__ import annotations

import json
import logging
import math
import os
import ssl
import threading
import time
import urllib.error
import urllib.request
from typing import Any

BASE = "https://127.0.0.1:2999"
_CTX = ssl.create_default_context()
_CTX.check_hostname = False
_CTX.verify_mode = ssl.CERT_NONE

_lock = threading.Lock()
_cancelar = threading.Event()
_estado: dict[str, Any] = {"activa": False, "fase": "", "motivo": "", "asesino": "", "campeon": "", "clave": "", "camara_objetivo": "", "hasta": 0.0, "vuelta": 0.0, "epica": False, "orbitando": False, "presentacion": False, "presentacion_fase": "", "presentacion_lado": ""}


def antes() -> float:
    return max(0.5, float(os.environ.get("FOX_REPLAY_BEFORE", "4")))


def despues() -> float:
    """Segundos tras la jugada. Corto a propósito: en directo no conviene colgarse."""
    return max(0.2, float(os.environ.get("FOX_REPLAY_AFTER", "1.5")))


def zoom() -> float:
    """Campo de visión durante la repetición (menor = más cerca). 0 lo desactiva."""
    return float(os.environ.get("FOX_REPLAY_ZOOM", "33"))


def epica_velocidad() -> float:
    """Velocidad de reproducción de la repetición épica: <1 es cámara lenta."""
    return max(0.25, min(1.0, float(os.environ.get("FOX_REPLAY_EPICA_VELOCIDAD", "0.5"))))


def epica_antes() -> float:
    """Segundos de jugada que se ven antes del evento en la repetición épica."""
    return max(1.0, float(os.environ.get("FOX_REPLAY_EPICA_ANTES", "5")))


def epica_despues() -> float:
    """Segundos tras el evento en la repetición épica."""
    return max(0.5, float(os.environ.get("FOX_REPLAY_EPICA_DESPUES", "2.5")))


def epica_zoom() -> float:
    """Campo de visión final de la épica (menor = más cerca)."""
    return max(10.0, float(os.environ.get("FOX_REPLAY_EPICA_ZOOM", "26")))


def entrada() -> float:
    """Margen antes de saltar, para que la cortinilla del HUD alcance a tapar."""
    return max(0.0, float(os.environ.get("FOX_REPLAY_ENTRADA", "0.9")))


def carga() -> float:
    """Tiempo de precarga EN PAUSA con la cortinilla ya cubriendo la pantalla.

    El salto se pide en pausa de inmediato y se le da este margen para que el
    cliente buffee la jugada; así no se ve el fotograma congelado.
    """
    return max(0.4, float(os.environ.get("FOX_REPLAY_CARGA", "2.2")))


def adelanto() -> float:
    """Cuánto reproduce la jugada mientras la cortinilla sigue puesta.

    La reproducción arranca antes de que la transición termine: cuando la
    cortinilla se levanta, el directo ya la descubre en movimiento.
    """
    return max(0.0, float(os.environ.get("FOX_REPLAY_ADELANTO", "0.5")))


def _preludio(fov_previo: float) -> float:
    """Tiempo total entre pedir la repetición y el primer fotograma reproducido."""
    zoom_t = min(1.0, antes()) if (zoom() > 0 and fov_previo > 0) else 0.0
    return carga() + zoom_t


def salida() -> float:
    """Margen con la cortinilla tapada antes de volver al directo."""
    return max(0.0, float(os.environ.get("FOX_REPLAY_SALIDA", "0.8")))


def fov_normal() -> float:
    return float(os.environ.get("FOX_REPLAY_FOV", "40"))


def _peticion(ruta: str, datos: dict[str, Any] | None = None, timeout: float = 3.0) -> Any:
    if datos is None:
        req = urllib.request.Request(BASE + ruta)
    else:
        req = urllib.request.Request(
            BASE + ruta, data=json.dumps(datos).encode(), headers={"Content-Type": "application/json"}
        )
    with urllib.request.urlopen(req, timeout=timeout, context=_CTX) as respuesta:
        texto = respuesta.read().decode("utf-8", errors="replace")
    return json.loads(texto) if texto.strip() else {}


def disponible() -> bool:
    try:
        _peticion("/replay/playback", timeout=1.5)
        return True
    except Exception:
        return False


def estado_cliente() -> dict[str, Any]:
    try:
        return dict(_peticion("/replay/playback", timeout=1.5))
    except urllib.error.URLError as exc:
        return {"error": f"sin conexión con la Replay API ({exc.reason})"}
    except Exception as exc:  # noqa: BLE001
        return {"error": f"{type(exc).__name__}"}


def identidad_cliente() -> int | None:
    """PID de la partida/espectador; cambia al abrir otra repetición."""
    try:
        return int(_peticion("/replay/game", timeout=1).get("processID") or 0) or None
    except Exception:
        return None


def estado() -> dict[str, Any]:
    with _lock:
        copia = dict(_estado)
    copia["restante"] = max(0.0, round(copia.get("hasta", 0.0) - time.time(), 1))
    copia["disponible"] = disponible()
    return copia


# ── Interfaz del juego (Replay API /replay/render) ─────────────────────────
# Con la misma Replay API se pueden apagar los widgets de LoL durante la
# partida: se oculta todo salvo el minimapa y el cuadro de cámara.

INTERFAZ_CLAVES: tuple[str, ...] = (
    "interfaceAll", "interfaceAnnounce", "interfaceChat", "interfaceFrames",
    "interfaceKillCallouts", "interfaceMinimap", "interfaceNeutralTimers",
    "interfaceQuests", "interfaceReplay", "interfaceScore", "interfaceScoreboard",
    "interfaceTarget", "interfaceTimeline",
)

# HUD de retransmisión: se conservan el minimapa (con su marco), el cuadro de
# cámara y los controles de reproducción. El timeline del cliente (la barra de
# avance para rebobinar) queda oculto: en emisión estorba y tapa el marcador.
# Ojo: ``interfaceAll`` es la compuerta maestra y debe quedar en True; si se
# apaga, el cliente oculta todo (incluido el minimapa) aunque las banderas
# individuales estén activas.
PRESET_HUD: dict[str, bool] = {clave: False for clave in INTERFAZ_CLAVES}
PRESET_HUD["interfaceAll"] = True
PRESET_HUD["interfaceMinimap"] = True
PRESET_HUD["interfaceTarget"] = True
PRESET_HUD["interfaceTimeline"] = False
PRESET_HUD["interfaceReplay"] = True

# Durante la jugada el overlay de OBS dibuja el único rótulo necesario.
# interfaceAll debe seguir activo: es la compuerta maestra del cliente.
PRESET_REPETICION: dict[str, bool] = {clave: False for clave in INTERFAZ_CLAVES}
PRESET_REPETICION["interfaceAll"] = True

_interfaz_lock = threading.Lock()
_interfaz_previo: dict[str, bool] | None = None


def estado_interfaz() -> dict[str, Any]:
    """Interfaz actual del cliente de LoL y si la Replay API responde."""
    if not disponible():
        return {"disponible": False, "interfaz": {}}
    try:
        render = dict(_peticion("/replay/render", timeout=1.5))
    except Exception as exc:  # noqa: BLE001
        return {"disponible": False, "interfaz": {}, "error": type(exc).__name__}
    return {"disponible": True, "interfaz": {clave: render.get(clave) for clave in INTERFAZ_CLAVES}}


def jugador_en_camara() -> dict[str, Any]:
    """Jugador que la cámara sigue de verdad según la Replay API.

    ``selectionName`` es la unidad seleccionada en el cliente de LoL y
    ``cameraAttached`` indica si la cámara va pegada a ella. Con cámara libre
    devuelve el nombre vacío. Una selección solicitada nunca confirma seguimiento.
    """
    try:
        render = dict(_peticion("/replay/render", timeout=0.35))
        sequence = dict(_peticion("/replay/sequence", timeout=0.35))
    except Exception:  # noqa: BLE001 - la cámara es información extra
        return {"nombre": "", "adjunta": False, "confirmada": False, "disponible": False}
    # El cliente recuerda la última selección aunque sueltes la cámara: solo
    # cuenta como «en cámara» si la cámara va realmente pegada a la unidad.
    adjunta = render.get("cameraAttached") is True
    # Position keyframes can move the camera even while attachment stays true.
    overridden = any(sequence.get(k) for k in ("cameraPosition", "cameraRotation", "selectionOffset"))
    with _lock:
        overridden = overridden or bool(_estado.get("orbitando") or _estado.get("presentacion"))
    confirmed = bool(adjunta and render.get("selectionName") and render.get("cameraMode") == "fps" and not overridden)
    return {
        "nombre": str(render.get("selectionName") or "").strip() if confirmed else "",
        "seleccion": str(render.get("selectionName") or "").strip(),
        "adjunta": adjunta,
        "confirmada": confirmed,
        "disponible": True,
        "motivo": "Secuencia de cámara activa" if overridden else "",
    }


def activar_camara_automatica() -> dict[str, Any]:
    """Return camera ownership to the client's native directed camera."""
    return fijar_camara_jugador('', modo_auto='focus')


def fijar_camara_jugador(nombre: str, alternativas: tuple[str, ...] = (), *, confirmar: bool = True, modo_auto: str = 'top') -> dict[str, Any]:
    """Pega la cámara del cliente al jugador indicado (o la libera).

    Selecciona la unidad con ``selectionName`` y activa ``cameraAttached`` para
    que el cliente siga al jugador durante la partida; con nombre vacío se
    suelta la cámara. No pisa una repetición, órbita ni secuencia en curso.
    """
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}
    with _lock:
        ocupado = _estado.get("activa") or _estado.get("orbitando") or _estado.get("presentacion")
    if ocupado:
        return {"ok": False, "motivo": "Hay una repetición o presentación en curso; espera a que termine."}
    try:
        secuencia = dict(_peticion("/replay/sequence", timeout=1.5))
    except Exception:  # noqa: BLE001
        secuencia = {}
    if any(isinstance(valor, list) and valor for valor in secuencia.values()):
        return {"ok": False, "motivo": "Hay una secuencia de cámara activa; desactívala o espera a que termine."}

    objetivo = str(nombre or "").strip()
    try:
        if objetivo:
            if not confirmar:
                _peticion('/replay/render', _camara_seguimiento((alternativas or (objetivo,))[0]), timeout=0.5)
                # Maintenance acknowledges the command only; fresh reads are
                # still the sole evidence used by the HUD.
                return {'ok': True, 'solicitada': True}
            elegido = _fijar_asesino(alternativas or (objetivo,))
            if not elegido:
                return {"ok": False, "motivo": f"El cliente no confirmó seguimiento de «{objetivo}»."}
        else:
            # 'focus' is the native directed camera; 'top' is manual overhead.
            _peticion("/replay/render", {"cameraAttached": False, "cameraMode": modo_auto, "selectionName": ""}, timeout=2.5)
        actual = dict(_peticion("/replay/render", timeout=2))
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"{type(exc).__name__}: {exc}"}
    sigue = str(actual.get("selectionName") or "").strip()
    adjunta = actual.get("cameraAttached") is True
    if ((objetivo and not (adjunta and sigue.casefold() == elegido.casefold()))
            or (not objetivo and actual.get('cameraMode') != modo_auto)):
        return {
            "ok": False,
            "motivo": f"El cliente no fijó la cámara en «{objetivo}» (sigue «{sigue or 'libre'}»).",
            "nombre": sigue,
            "adjunta": adjunta,
        }
    return {"ok": True, "nombre": sigue if objetivo and adjunta else "", "adjunta": adjunta, "confirmada": bool(objetivo and adjunta)}


def configurar_interfaz(opciones: dict[str, Any]) -> dict[str, Any]:
    """Aplica un juego de interruptores de interfaz en el cliente."""
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}
    try:
        _peticion("/replay/render", opciones, timeout=2.5)
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"{type(exc).__name__}: {exc}"}
    return {"ok": True, "aplicado": opciones}


# ── Niebla de guerra ────────────────────────────────────────────────────────
# La Replay API solo expone un booleano. Con la niebla activa el cliente revela
# únicamente la visión del equipo observado; el operador cambia de equipo en el
# cliente. Se controla con FOX_NIEBLA_GUERRA (1 = activa, por defecto; 0 = sin
# niebla, se ven los dos equipos).


def niebla_esperada() -> bool:
    return os.environ.get("FOX_NIEBLA_GUERRA", "1") == "1"


def estado_niebla() -> dict[str, Any]:
    """Niebla de guerra actual del cliente, si la Replay API responde."""
    if not disponible():
        return {"disponible": False}
    try:
        render = dict(_peticion("/replay/render", timeout=1.5))
    except Exception as exc:  # noqa: BLE001
        return {"disponible": False, "error": type(exc).__name__}
    return {"disponible": True, "fogOfWar": render.get("fogOfWar")}


def configurar_niebla(mostrar: bool) -> dict[str, Any]:
    """Activa o desactiva la niebla de guerra del cliente."""
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}
    try:
        _peticion("/replay/render", {"fogOfWar": bool(mostrar)}, timeout=2.5)
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"{type(exc).__name__}: {exc}"}
    return {"ok": True, "fogOfWar": bool(mostrar)}


def asegurar_niebla() -> bool:
    """Deja la niebla en el modo configurado. True si hubo que corregirla."""
    deseada = niebla_esperada()
    try:
        actual = dict(_peticion("/replay/render", timeout=1.5)).get("fogOfWar")
    except Exception:  # noqa: BLE001
        return False
    if actual is None or bool(actual) == deseada:
        return False
    try:
        _peticion("/replay/render", {"fogOfWar": deseada}, timeout=2.5)
        return True
    except Exception:  # noqa: BLE001
        return False


def _interfaz_repeticion(render: dict[str, Any]) -> dict[str, bool]:
    """Apaga el HUD nativo y conserva exactamente sus valores para el retorno."""
    previo = {clave: render[clave] for clave in INTERFAZ_CLAVES
              if isinstance(render.get(clave), bool)}
    indispensables = ("interfaceAll", "interfaceFrames", "interfaceMinimap",
                     "interfaceReplay", "interfaceScore", "interfaceTarget",
                     "interfaceTimeline")
    if any(clave not in previo for clave in indispensables):
        raise RuntimeError("El cliente no entregó los controles principales del HUD")
    opciones = {clave: valor for clave, valor in PRESET_REPETICION.items()
                if clave in previo}
    _peticion("/replay/render", opciones, timeout=2.5)
    actual = dict(_peticion("/replay/render", timeout=2))
    if any(actual.get(clave) is not valor for clave, valor in opciones.items()):
        _peticion("/replay/render", previo, timeout=2.5)
        raise RuntimeError("El cliente no aplicó el HUD limpio de repetición")
    return previo


def _restaurar_interfaz_repeticion(previo: dict[str, bool]) -> None:
    if previo:
        try:
            _peticion("/replay/render", previo, timeout=2.5)
        except Exception:
            logging.exception("No se pudo restaurar el HUD tras la repetición")


def ocultar_interfaz() -> dict[str, Any]:
    """Guarda cómo estaba la interfaz y deja solo el minimapa y la cámara."""
    global _interfaz_previo
    actual = estado_interfaz()
    if not actual.get("disponible"):
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}
    with _interfaz_lock:
        if _interfaz_previo is None:
            _interfaz_previo = {clave: bool(actual["interfaz"].get(clave)) for clave in INTERFAZ_CLAVES}
    resultado = configurar_interfaz(dict(PRESET_HUD))
    if resultado.get("ok"):
        resultado["preset"] = "hud"
    return resultado


def restaurar_interfaz() -> dict[str, Any]:
    """Devuelve la interfaz a como estaba antes de ocultarla."""
    global _interfaz_previo
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}
    with _interfaz_lock:
        destino = dict(_interfaz_previo) if _interfaz_previo else {clave: True for clave in INTERFAZ_CLAVES}
    resultado = configurar_interfaz(destino)
    if resultado.get("ok"):
        with _interfaz_lock:
            _interfaz_previo = None
        resultado["preset"] = "restaurar"
    return resultado


def _fov(valor: float) -> None:
    try:
        _peticion("/replay/render", {"fieldOfView": round(valor, 2)}, timeout=1.5)
    except Exception:
        pass


def _rampa_fov(desde: float, hasta: float, duracion: float) -> None:
    pasos = max(2, int(duracion / 0.12))
    for i in range(1, pasos + 1):
        _fov(desde + (hasta - desde) * (i / pasos))
        time.sleep(duracion / pasos)


def _fase(valor: str) -> None:
    with _lock:
        _estado["fase"] = valor


def _esperar(segundos: float) -> bool:
    """Espera en trozos cortos para poder abortar. False si se canceló."""
    fin = time.time() + segundos
    while time.time() < fin:
        if _cancelar.is_set():
            return False
        time.sleep(min(0.12, max(0.0, fin - time.time())))
    return not _cancelar.is_set()


def _camara_seguimiento(nombre: str) -> dict[str, Any]:
    # Attachment controls the FPS camera. In top mode selectionName selects
    # the unit without centering/following it. Keep the usual broadcast view.
    altura = 1900.0
    inclinacion = 56.0
    return {
        'cameraMode': 'fps', 'selectionName': nombre, 'cameraAttached': True,
        'cameraRotation': {'x': 0, 'y': inclinacion, 'z': 0},
        'cameraLockX': False, 'cameraLockY': False, 'cameraLockZ': False,
        'selectionOffset': {'x': 0, 'y': altura, 'z': -altura / math.tan(math.radians(inclinacion))},
    }


def _fijar_asesino(nombres: tuple[str, ...]) -> str:
    """Selecciona al asesino en el cliente y confirma que la cámara lo sigue."""
    vistos: set[str] = set()
    identidades = {s.strip().casefold() for s in nombres if s.strip()}
    for nombre in nombres:
        nombre = nombre.strip()
        if not nombre or nombre.casefold() in vistos:
            continue
        vistos.add(nombre.casefold())
        try:
            _peticion("/replay/render", _camara_seguimiento(nombre), timeout=2)
            # A POST can echo an invalid name before the game resolves it.
            # Confirm after game ticks, accepting the canonical player name
            # returned when a champion alias was selected.
            time.sleep(1.1)
            for intento in range(4):
                actual = _peticion("/replay/render", timeout=2)
                seleccionado = str(actual.get("selectionName") or "").strip()
                if (actual.get("cameraAttached") is True
                        and seleccionado.casefold() in identidades):
                    return seleccionado
                if intento < 3:
                    time.sleep(0.075)
        except Exception:
            continue
    return ""


def _asegurar_asesino(nombre: str, alternativas: tuple[str, ...]) -> str:
    try:
        actual = _peticion("/replay/render", timeout=2)
        if (actual.get("cameraAttached") is True
                and str(actual.get("selectionName") or "").casefold() == nombre.casefold()):
            return nombre
    except Exception:
        pass
    return _fijar_asesino(alternativas)


def _esperar_con_camara(segundos: float, nombre: str, alternativas: tuple[str, ...]) -> bool:
    fin = time.monotonic() + segundos
    while time.monotonic() < fin:
        if _cancelar.is_set():
            return False
        if nombre:
            confirmado = _asegurar_asesino(nombre, alternativas)
            if not confirmado:
                with _lock:
                    _estado["motivo"] = "Se perdió el seguimiento del asesino."
                return False
            if confirmado != nombre:
                nombre = confirmado
                with _lock:
                    _estado["camara_objetivo"] = confirmado
        time.sleep(min(0.6, max(0.0, fin - time.monotonic())))
    return not _cancelar.is_set()


def _restaurar_camara(render: dict[str, Any]) -> None:
    if not render:
        return
    campos = ("cameraMode", "cameraAttached", "selectionName", "selectionOffset", "fieldOfView")
    previo = {clave: render[clave] for clave in campos if clave in render}
    if previo:
        try:
            _peticion("/replay/render", previo, timeout=2)
        except Exception:
            logging.exception("No se pudo restaurar la cámara tras la repetición")


def _programar_epica(inicio: float, evento: float, fin: float,
                    velocidad: float, fov: tuple[float, float]) -> bool:
    """Deja al cliente, no al sondeo de Python, el instante de la cámara lenta."""
    enviado = False
    try:
        anterior = dict(_peticion("/replay/sequence", timeout=2))
        if any(isinstance(track, list) and track for track in anterior.values()):
            return False  # No pisar una secuencia que otro control está usando.
        lento_desde = max(inicio, evento - 0.8)
        lento_hasta = min(fin, evento + 0.25)
        inicial, final = fov
        secuencia = {
            "playbackSpeed": [
                # En el cliente, snap toma el valor del siguiente punto para
                # el tramo anterior: un punto de guarda evita ralentizarlo.
                {"time": inicio, "value": 1.0, "blend": "snap"},
                {"time": max(inicio, lento_desde - 0.05), "value": 1.0,
                 "blend": "snap"},
                {"time": lento_desde, "value": velocidad, "blend": "snap"},
                {"time": max(lento_desde, lento_hasta - 0.05),
                 "value": velocidad, "blend": "snap"},
                {"time": lento_hasta, "value": 1.0, "blend": "snap"},
            ],
            "fieldOfView": [
                {"time": inicio, "value": inicial, "blend": "smoothStep"},
                {"time": lento_desde, "value": (inicial + final) / 2,
                 "blend": "smoothStep"},
                {"time": evento, "value": final - 2.8, "blend": "smoothStep"},
                {"time": lento_hasta, "value": final, "blend": "smoothStep"},
                {"time": fin, "value": final, "blend": "smoothStep"},
            ],
        }
        _peticion("/replay/sequence", secuencia, timeout=4)
        enviado = True
        confirmado = dict(_peticion("/replay/sequence", timeout=2))
        if any(len(confirmado.get(clave) or []) != len(track)
               for clave, track in secuencia.items()):
            raise RuntimeError("El cliente no confirmó la secuencia épica")
        with _lock:
            _estado["secuencia_replay"] = True
        return True
    except Exception:
        logging.exception("Secuencia épica no disponible; se usa el control de velocidad anterior")
        if enviado:
            try:
                _peticion("/replay/sequence", {}, timeout=2)
            except Exception:
                pass
        return False


def _limpiar_secuencia_replay() -> None:
    with _lock:
        activa = bool(_estado.get("secuencia_replay"))
    if activa:
        _peticion("/replay/sequence", {}, timeout=2)
        with _lock:
            _estado["secuencia_replay"] = False


def _secuencia(
    inicio: float,
    duracion: float,
    vuelta: float,
    fov_previo: float,
    velocidad: float = 1.0,
    zoom_epico: tuple[float, float] | None = None,
    impacto: float = 0.5,
    tiempo_evento: float | None = None,
    fin_juego: float | None = None,
    nombres_asesino: tuple[str, ...] = (),
    camara_previa: dict[str, Any] | None = None,
    pausa_previa: bool = False,
    velocidad_previa: float = 1.0,
) -> None:
    """Carga la jugada EN PAUSA y la reproduce detrás de la cortinilla.

    Va por fases para que el HUD sepa cuándo tapar: ``cargando`` →
    ``reproduciendo`` → ``saliendo``. El salto se pide en pausa de inmediato,
    así el cliente buffea mientras la cortinilla baja; la reproducción arranca
    antes de que la cortinilla se levante, así nunca se ve el fotograma
    congelado de la carga. Se puede abortar con :func:`abortar`.

    La épica reproduce el acercamiento de forma continua, pero ralentiza sólo
    un tramo corto alrededor de ``tiempo_evento``.
    """
    usar_zoom = zoom() > 0 and fov_previo > 0 and zoom_epico is None
    restaurar_fov = fov_previo > 0 and (usar_zoom or zoom_epico is not None)
    cancelado = False
    objetivo_camara = ""
    epica_programada = False

    # 1) Salto en pausa: el cliente carga la jugada mientras la cortinilla cubre.
    try:
        _peticion("/replay/playback", {"time": inicio, "paused": True, "speed": 1.0})
    except Exception:
        return
    _fase("cargando")

    # Se espera la carga REAL: mínimo `carga` y, mientras el cliente siga
    # buscando, se le da margen para no descubrir un fotograma congelado.
    inicio_carga = time.time()
    while True:
        transcurrido = time.time() - inicio_carga
        if transcurrido >= carga():
            actual = estado_cliente()
            if "error" in actual or not actual.get("seeking"):
                break
        if transcurrido > carga() + 3.0:
            break
        if _cancelar.is_set():
            cancelado = True
            break
        time.sleep(0.12)

    # 2) Ajuste de campo de visión con la jugada ya cargada (todavía en pausa).
    #    Normal: acercón fijo antes de reproducir. Épica: un primer tramo del
    #    zoom detrás de la cortinilla; el resto se anima durante la jugada.
    if not cancelado:
        if usar_zoom:
            _rampa_fov(fov_previo, zoom(), min(1.0, antes()))
        elif zoom_epico is not None:
            _rampa_fov(fov_previo, zoom_epico[0], min(1.0, carga()))

    if not cancelado and nombres_asesino:
        fijado = _fijar_asesino(nombres_asesino)
        if not fijado:
            logging.warning("Repetición cancelada: no se pudo fijar la cámara en %s", nombres_asesino)
            with _lock:
                _estado["motivo"] = "No se pudo fijar la cámara en el asesino."
            cancelado = True
        else:
            objetivo_camara = fijado
            with _lock:
                _estado["camara_objetivo"] = fijado

    if not cancelado and zoom_epico is not None and tiempo_evento is not None:
        epica_programada = _programar_epica(
            inicio, tiempo_evento, fin_juego or inicio + duracion,
            velocidad, zoom_epico,
        )

    # 3) Reproducir: arranca antes de que la cortinilla termine de levantarse.
    if not cancelado:
        try:
            _peticion("/replay/playback", {"time": inicio, "paused": False, "speed": 1.0})
        except Exception:
            pass
        if adelanto() and not _esperar(adelanto()):
            cancelado = True
    if not cancelado:
        _fase("reproduciendo")

    if not cancelado:
        if zoom_epico is None:
            cancelado = not _esperar_con_camara(
                max(0.0, duracion - adelanto()), objetivo_camara, nombres_asesino)
        else:
            # El reloj del juego manda: 1x en la preparación y la salida;
            # cámara lenta sólo desde ~0.8 s antes hasta ~0.25 s después.
            desde, hasta = zoom_epico
            fin_juego = fin_juego if fin_juego is not None else inicio + duracion
            inicio_lento = max(inicio, (tiempo_evento or inicio) - 0.8)
            fin_lento = min(fin_juego, (tiempo_evento or inicio) + 0.25)
            en_lento = False
            limite = time.monotonic() + duracion + 6
            siguiente_revision = 0.0
            while True:
                if _cancelar.is_set():
                    cancelado = True
                    break
                actual = estado_cliente()
                if "error" in actual or time.monotonic() >= limite:
                    cancelado = True
                    break
                juego = float(actual.get("time") or inicio)
                if juego >= fin_juego:
                    break
                if objetivo_camara and time.monotonic() >= siguiente_revision:
                    objetivo_camara = _asegurar_asesino(objetivo_camara, nombres_asesino)
                    if not objetivo_camara:
                        with _lock:
                            _estado["motivo"] = "Se perdió el seguimiento del asesino."
                        cancelado = True
                        break
                    with _lock:
                        _estado["camara_objetivo"] = objetivo_camara
                    siguiente_revision = time.monotonic() + 0.6
                try:
                    if not epica_programada and juego >= inicio_lento and juego < fin_lento and not en_lento:
                        _peticion("/replay/playback", {"speed": velocidad})
                        en_lento = True
                    elif not epica_programada and juego >= fin_lento and en_lento:
                        _peticion("/replay/playback", {"speed": 1.0})
                        en_lento = False
                except Exception:
                    logging.exception("No se pudo cambiar la velocidad de la repetición")
                    cancelado = True
                    break
                frac = min(1.0, max(0.0, (juego - inicio) / (fin_juego - inicio)))
                tramo = min(1.0, frac / 0.88)
                suave = tramo * tramo * (3 - 2 * tramo)
                destino = desde + (hasta - desde) * suave
                impulso = 2.8 * math.exp(-((frac - impacto) / 0.16) ** 2)
                if not epica_programada:
                    _fov(destino - impulso)
                if not _esperar(0.12):
                    cancelado = True
                    break
            if not cancelado and not epica_programada:
                _fov(hasta)

    # Salida: se avisa para que el HUD tape antes del salto de vuelta. Si se
    # abortó, la cortina baja un instante y se vuelve de inmediato.
    _fase("saliendo")
    _esperar(0.35 if cancelado else salida())

    if epica_programada:
        try:
            _limpiar_secuencia_replay()
        except Exception:
            logging.exception("No se pudo retirar la secuencia de la repetición")

    if camara_previa:
        _restaurar_camara(camara_previa)
    elif restaurar_fov:
        _fov(fov_previo)

    try:
        # Se vuelve al directo y se sigue desde ahí. La cortinilla se queda
        # puesta hasta que el cliente TERMINÓ de cargar el directo: si se
        # levanta antes, se ve el fotograma congelado del salto de vuelta.
        objetivo = round(vuelta, 2)
        _peticion("/replay/playback", {"time": objetivo, "paused": pausa_previa,
                                       "speed": velocidad_previa})
        limite = time.time() + 4.0
        while time.time() < limite:
            actual = estado_cliente()
            if "error" in actual:
                break
            if not actual.get("seeking") and abs(float(actual.get("time") or 0) - objetivo) <= 2.5:
                break
            time.sleep(0.12)
        time.sleep(0.25)
    except Exception:
        pass


def abortar() -> dict[str, Any]:
    """Corta la repetición en curso y devuelve la señal al directo."""
    with _lock:
        if not _estado["activa"]:
            return {"ok": False, "motivo": "No hay ninguna repetición en curso."}
        _estado["fase"] = "saliendo"
    _cancelar.set()
    return {"ok": True}


# ── Cámara orbital ──────────────────────────────────────────────────────────
# Al arrancar la partida los equipos están en la fuente, y las fuentes de la
# Grieta son coordenadas fijas conocidas: se puede orbitar alrededor de ellas
# con una cámara cinematográfica. (En kills no es posible: la API no entrega
# posiciones del mundo de los campeones.)

ALTURA_CAMARA = 1600.0


def _centro(lado: str) -> tuple[float, float]:
    # Centros de las PLATAFORMAS de aparición, calibrados con los diez
    # campeones visibles a 0:12/0:17. Antes se filmaba la torreta azul.
    if lado == "rojo":
        return (
            float(os.environ.get("FOX_ORBITA_X_ROJO", "13000")),
            float(os.environ.get("FOX_ORBITA_Z_ROJO", "13100")),
        )
    return (
        float(os.environ.get("FOX_ORBITA_X_AZUL", "400")),
        float(os.environ.get("FOX_ORBITA_Z_AZUL", "400")),
    )


def _trazo_orbita(
    lado: str, centro: tuple[float, float], radio: float, vueltas: float,
    duracion: float, altura: float, inicio: float, fov: float,
    barrido_fov: float, yaw_offset: float, invertir: bool,
) -> dict[str, list[dict[str, Any]]]:
    """Arco por el interior del mapa; 17 muestras aproximan un círculo, no dos cuerdas.

    Arcos CORTOS alrededor de las plataformas; la abertura máxima evita
    salir del mapa o cortar a los jugadores que aparecen en la fuente.
    """
    cx, cz = centro
    medio = math.radians(236 if lado == "rojo" else 221)
    barrido = min(abs(vueltas), 0.04) * 2 * math.pi * (-1 if vueltas < 0 else 1)
    posicion: list[dict[str, Any]] = []
    rotacion: list[dict[str, Any]] = []
    campo: list[dict[str, Any]] = []
    # Azul y=1550/r=1000/pitch=43°; rojo y=1600/r=1050/pitch=45°.
    # Apuntar al terreno (y=0) sacaba a los jugadores de la imagen.
    objetivo_y = 620 if lado == "azul" else 550
    pitch = max(25.0, min(65.0, math.degrees(math.atan2(altura - objetivo_y, radio))))
    for i in range(17):
        fraccion = i / 16
        # La facilidad se aplica UNA sola vez a la curva entera: smoothStep
        # en cada tramo hacía que la cámara se frenara 16 veces.
        progreso = (1 - math.cos(math.pi * fraccion)) / 2
        angulo = medio + barrido * (progreso - 0.5)
        x = cx + radio * math.cos(angulo)
        z = cz + radio * math.sin(angulo)
        # Sin normalizar a [0, 360): evita saltos al interpolar de 359 a 0.
        yaw = 270 - math.degrees(angulo) + yaw_offset + (180 if invertir else 0)
        # Equivale a atan2(cx-x, cz-z), desenrollado para interpolación lineal.
        fotograma = round(inicio + duracion * fraccion, 3)
        posicion.append({"time": fotograma, "value": {"x": round(x, 2), "y": altura, "z": round(z, 2)}, "blend": "linear"})
        rotacion.append({"time": fotograma, "value": {"x": round(pitch, 2), "y": round(yaw, 2), "z": 0}, "blend": "linear"})
        if i in (0, 8, 16):
            campo.append({"time": fotograma, "value": round(fov - barrido_fov * math.sin(math.pi * fraccion), 2), "blend": "sineEaseInOut"})
    return {"cameraPosition": posicion, "cameraRotation": rotacion, "fieldOfView": campo}


def _trazo_presentacion(lado: str, inicio: float, duracion: float) -> dict[str, list[dict[str, Any]]]:
    """Revela la fuente en un arco con acercamiento continuo y remate estable."""
    cx, cz = _centro(lado)
    rojo = lado == "rojo"
    medio = math.radians(236 if rojo else 221)
    arco = math.radians(13 if rojo else 15)
    radio_inicio, radio_final = (1150.0, 880.0) if rojo else (1100.0, 850.0)
    altura_inicio, altura_final = (1740.0, 1390.0) if rojo else (1670.0, 1340.0)
    # Calibrado en el cliente a 0:12: la fuente roja queda detrás del nexo.
    # Un pitch geométrico de ~44° encuadraba el nexo y cortaba a los jugadores.
    pitch_inicio, pitch_final = (38.0, 30.0) if rojo else (39.0, 34.0)
    posicion: list[dict[str, Any]] = []
    rotacion: list[dict[str, Any]] = []
    for i in range(25):
        fraccion = i / 24
        # La curva acelera y frena una vez en toda la toma. Los puntos
        # intermedios son lineales para evitar 24 frenadas pequeñas.
        avance = fraccion * fraccion * (3 - 2 * fraccion)
        angulo = medio + arco * (avance - 0.5)
        radio = radio_inicio + (radio_final - radio_inicio) * avance
        altura = altura_inicio + (altura_final - altura_inicio) * avance
        x = cx + radio * math.cos(angulo)
        z = cz + radio * math.sin(angulo)
        pitch = pitch_inicio + (pitch_final - pitch_inicio) * avance
        yaw = 270 - math.degrees(angulo)
        tiempo = round(inicio + duracion * fraccion, 3)
        posicion.append({"time": tiempo, "value": {
            "x": round(x, 2), "y": round(altura, 2), "z": round(z, 2)},
            "blend": "linear"})
        rotacion.append({"time": tiempo, "value": {
            "x": round(pitch, 2), "y": round(yaw, 2), "z": 0},
            "blend": "linear"})
    return {
        "cameraPosition": posicion,
        "cameraRotation": rotacion,
        "fieldOfView": [
            {"time": round(inicio, 3), "value": 52 if rojo else 53,
             "blend": "sineEaseInOut"},
            {"time": round(inicio + duracion * 0.72, 3), "value": 45,
             "blend": "sineEaseInOut"},
            {"time": round(inicio + duracion, 3), "value": 43,
             "blend": "sineEaseInOut"},
        ],
    }


def _limpiar_orbita(fov: float, attached: bool) -> None:
    """Quita los keyframes antes de devolver la cámara; sin esto siguen actuando."""
    try:
        _peticion("/replay/sequence", {}, timeout=3)
    except Exception:
        pass
    try:
        _peticion("/replay/render", {"cameraMode": "top", "cameraAttached": attached, "fieldOfView": fov}, timeout=3)
    except Exception:
        pass


def orbita(
    lado: str = "rojo",
    radio: float | None = None,
    vueltas: float = 0.025,
    duracion: float = 12.0,
    altura: float | None = None,
    barrido_fov: float = 0.0,
    yaw_offset: float = 0.0,
    invertir: bool = False,
) -> dict[str, Any]:
    """Movimiento continuo de cámara alrededor de la base, sin salir del mapa."""
    if lado not in ("azul", "rojo"):
        return {"ok": False, "motivo": "El lado debe ser 'azul' o 'rojo'."}
    radio = max(800.0, min(1500.0, radio if radio is not None else (1000.0 if lado == "azul" else 1050.0)))
    altura = max(700.0, min(2100.0, altura if altura is not None else (1550.0 if lado == "azul" else ALTURA_CAMARA)))
    duracion = max(4.0, min(30.0, duracion))
    vueltas = max(-0.04, min(0.04, vueltas))

    with _lock:
        if _estado["activa"]:
            return {"ok": False, "motivo": "Hay una repetición en curso."}
        if _estado["orbitando"]:
            return {"ok": False, "motivo": "Ya hay una órbita en curso."}
        _estado["orbitando"] = True
        _cancelar.clear()

    render: dict[str, Any] | None = None
    secuencia_iniciada = False
    hilo_iniciado = False
    try:
        playback = dict(_peticion("/replay/playback", timeout=2))
        if playback.get("paused") or not playback.get("speed"):
            return {"ok": False, "motivo": "Reproduce la partida antes de lanzar la órbita."}
        base = float(playback["time"])
        velocidad = float(playback["speed"])
        if base + duracion * velocidad + 1 >= float(playback["length"]):
            return {"ok": False, "motivo": "No queda tiempo suficiente en esta repetición."}

        render = dict(_peticion("/replay/render", timeout=2))
        fov = float(render["fieldOfView"])
        attached = bool(render.get("cameraAttached"))
        actual = dict(_peticion("/replay/sequence", timeout=2))
        # Una secuencia de League Director activa no es nuestra: nunca pisarla.
        previa = actual.get("cameraPosition") or []
        rotacion_previa = actual.get("cameraRotation") or []
        legacy = (len(previa) == len(rotacion_previa) == 3
                  and all(p.get("blend") == "smoothStep" for p in previa)
                  and all(p.get("value", {}).get("x") == -35 for p in rotacion_previa))
        if any(isinstance(valor, list) and valor for valor in actual.values()) and not legacy:
            return {"ok": False, "motivo": "Hay una secuencia de cámara activa. Desactívala antes de lanzar la órbita."}

        centro = _centro(lado)
        # La secuencia empieza en el futuro inmediato para que el cliente tenga
        # tiempo de recibirla. Se fija también el primer fotograma en render.
        inicio = base + 0.6 * velocidad
        secuencia = _trazo_orbita(lado, centro, radio, vueltas, duracion * velocidad,
                                 altura, inicio, fov, max(0.0, min(8.0, barrido_fov)), yaw_offset, invertir)
        _peticion("/replay/sequence", {}, timeout=2)
        secuencia_iniciada = True
        _peticion("/replay/render", {
            "cameraMode": "fps", "cameraAttached": False,
            "cameraPosition": secuencia["cameraPosition"][0]["value"],
            "cameraRotation": secuencia["cameraRotation"][0]["value"],
        }, timeout=3)
        _peticion("/replay/sequence", secuencia, timeout=4)
        confirmado = dict(_peticion("/replay/sequence", timeout=3))
        if len(confirmado.get("cameraPosition") or []) != len(secuencia["cameraPosition"]):
            raise RuntimeError("El cliente no aplicó los keyframes de posición")

        def correr() -> None:
            try:
                limite = time.monotonic() + duracion + 5
                while time.monotonic() < limite and not _cancelar.wait(0.2):
                    actual_t = estado_cliente()
                    if "error" in actual_t or actual_t.get("seeking"):
                        break
                    if float(actual_t.get("time") or 0) >= inicio + duracion * velocidad:
                        break
            finally:
                _limpiar_orbita(fov, attached)
                with _lock:
                    _estado["orbitando"] = False
                    _cancelar.clear()

        threading.Thread(target=correr, name="fox-orbita", daemon=True).start()
        hilo_iniciado = True
        return {"ok": True, "via": "sequence", "centro": list(centro), "radio": radio,
                "altura": altura, "pitch": secuencia["cameraRotation"][0]["value"]["x"],
                "vueltas": vueltas, "duracion": duracion, "fotogramas": len(secuencia["cameraPosition"])}
    except Exception as exc:  # noqa: BLE001
        if secuencia_iniciada and render is not None:
            _limpiar_orbita(float(render["fieldOfView"]), bool(render.get("cameraAttached")))
        return {"ok": False, "motivo": f"No se pudo iniciar la órbita ({type(exc).__name__}: {exc})"}
    finally:
        # Cuando el hilo se inicia, él es dueño de la bandera. En los demás
        # casos se libera aquí (también en los retornos de validación).
        if not hilo_iniciado:
            with _lock:
                _estado["orbitando"] = False
                _cancelar.clear()


def detener_orbita() -> dict[str, Any]:
    with _lock:
        if not _estado.get("orbitando"):
            return {"ok": False, "motivo": "No hay ninguna órbita en curso."}
    _cancelar.set()
    return {"ok": True}


def restaurar_camara() -> dict[str, Any]:
    """Devuelve la cámara al directo: quita secuencias y reengancha el programa.

    Sirve para desatascar el cliente si una órbita, una presentación o una
    repetición se quedó a medias con keyframes vivos (la cámara se queda en
    modo fps apuntando a un punto fijo y no sigue la partida).
    """
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}
    with _lock:
        if _estado["activa"] or _estado["orbitando"]:
            return {"ok": False, "motivo": "Hay una repetición u órbita en curso: espera a que termine."}
    errores: list[str] = []
    try:
        _peticion("/replay/sequence", {}, timeout=3)
    except Exception as exc:  # noqa: BLE001
        errores.append(f"secuencia: {type(exc).__name__}")
    try:
        _peticion("/replay/render", {
            "cameraMode": "top",
            "cameraAttached": True,
            "fieldOfView": fov_normal(),
        }, timeout=3)
    except Exception as exc:  # noqa: BLE001
        errores.append(f"render: {type(exc).__name__}")
    resultado = camara_estado()
    if errores:
        return {"ok": False, "motivo": "; ".join(errores), "camara": resultado}
    return {"ok": True, "camara": resultado}


def presentar_inicio(automatico: bool = False) -> dict[str, Any]:
    """Presenta ambos equipos con dos arcos independientes y un corte tapado.

    Un viaje continuo entre bases atravesaría terreno que el cliente no
    renderiza. El overlay tapa la cámara antes de cada salto y al restaurarla.
    """
    with _lock:
        if _estado["activa"] or _estado["orbitando"]:
            return {"ok": False, "motivo": "Hay otra operación de cámara o repetición en curso."}
        _estado["orbitando"] = True
        _cancelar.clear()

    lanzado = False
    hud_previo: dict[str, bool] = {}
    try:
        playback = dict(_peticion("/replay/playback", timeout=2))
        if playback.get("paused") or playback.get("seeking") or float(playback.get("speed") or 0) <= 0:
            return {"ok": False, "motivo": "Reproduce la partida antes de iniciar la presentación."}
        manual_rebobinar = not automatico and float(playback["time"]) > 8
        if float(playback["length"]) - float(playback["time"]) < (25 if manual_rebobinar else 17) * float(playback["speed"]):
            return {"ok": False, "motivo": "No queda tiempo para presentar los equipos."}
        render = dict(_peticion("/replay/render", timeout=2))
        fov = float(render["fieldOfView"])
        attached = bool(render.get("cameraAttached"))
        secuencia = dict(_peticion("/replay/sequence", timeout=2))
        if any(isinstance(valor, list) and valor for valor in secuencia.values()):
            return {"ok": False, "motivo": "Hay una secuencia de cámara activa. Desactívala antes de presentar los equipos."}

        def fase(nombre: str, lado: str = "") -> None:
            with _lock:
                _estado["presentacion_fase"] = nombre
                _estado["presentacion_lado"] = lado

        def buscar(segundos: float) -> bool:
            _peticion("/replay/playback", {"time": segundos, "paused": False,
                                           "speed": 1.0}, timeout=4)
            limite = time.monotonic() + 8
            while time.monotonic() < limite:
                ahora = estado_cliente()
                if (not ahora.get("seeking")
                        and abs(float(ahora.get("time") or -1) - segundos) < 2):
                    return True
                if not _esperar(0.15):
                    return False
            raise RuntimeError("No se pudo buscar la aparición de los equipos")

        def toma(lado: str, duracion: float) -> bool:
            if _cancelar.is_set():
                return False
            actual = estado_cliente()
            if actual.get("error") or actual.get("paused") or actual.get("seeking"):
                return False
            velocidad = float(actual.get("speed") or 0)
            if velocidad <= 0:
                return False
            fotogramas = _trazo_presentacion(
                lado, float(actual["time"]) + 0.5 * velocidad,
                duracion * velocidad,
            )
            _peticion("/replay/sequence", {}, timeout=3)
            _peticion("/replay/render", {
                "cameraMode": "fps", "cameraAttached": False,
                "cameraPosition": fotogramas["cameraPosition"][0]["value"],
                "cameraRotation": fotogramas["cameraRotation"][0]["value"],
                "fieldOfView": fotogramas["fieldOfView"][0]["value"],
            }, timeout=3)
            _peticion("/replay/sequence", fotogramas, timeout=4)
            confirmado = dict(_peticion("/replay/sequence", timeout=3))
            if len(confirmado.get("cameraPosition") or []) != 25:
                raise RuntimeError("El cliente no aplicó la toma de cámara")
            fase(lado, lado)
            return _esperar(duracion + 0.55)

        def correr() -> None:
            iniciado = time.monotonic()
            try:
                # El navegador tarda hasta 350 ms en recibir el estado y la
                # cortina otros 420 ms en tapar; esperar antes del primer salto.
                if not _esperar(0.95):
                    return
                if manual_rebobinar or float(playback["time"]) < 9.5:
                    if not buscar(10.5):
                        return
                if not toma("azul", 4.7):
                    return
                fase("corte")
                # El corte cubre el salto: ambos equipos salen desde el mismo
                # instante y la segunda fuente no queda vacía por llegar tarde.
                if not _esperar(0.65) or not buscar(10.5):
                    return
                if not _esperar(0.85):
                    return
                if not toma("rojo", 4.7):
                    return
                fase("duelo")
                if not _esperar(1.0):
                    return
            except Exception:  # noqa: BLE001 - restaurar incluso si falla LoL
                logging.exception("Falló la presentación de inicio")
            finally:
                fase("salida")
                # La señal vuelve a TOP solo cuando el overlay ya está opaco.
                time.sleep(0.8)
                _limpiar_orbita(fov, attached)
                try:
                    destino = float(playback["time"]) + (time.monotonic() - iniciado) * float(playback["speed"])
                    _peticion("/replay/playback", {"time": round(destino, 2), "paused": False,
                                                   "speed": float(playback["speed"])}, timeout=4)
                    # No abrir la cortina en un fotograma intermedio del seek.
                    limite = time.monotonic() + 10
                    while time.monotonic() < limite:
                        actual = estado_cliente()
                        if not actual.get("seeking") and abs(float(actual.get("time") or 0) - destino) < 5:
                            break
                        time.sleep(0.2)
                except Exception:  # noqa: BLE001
                    logging.exception("No se pudo volver a la posición inicial del directo")
                _restaurar_interfaz_repeticion(hud_previo)
                time.sleep(0.3)
                with _lock:
                    _estado["orbitando"] = False
                    _estado["presentacion"] = False
                    _estado["presentacion_fase"] = ""
                    _estado["presentacion_lado"] = ""
                    _cancelar.clear()

        with _lock:
            _estado["presentacion"] = True
            _estado["presentacion_fase"] = "entrada"
            _estado["presentacion_lado"] = ""
        hud_previo = _interfaz_repeticion(render)
        threading.Thread(target=correr, name="fox-presentacion", daemon=True).start()
        lanzado = True
        return {"ok": True, "automatico": automatico, "rebobina": manual_rebobinar,
                "duracion": 18.0, "orden": ["azul", "rojo"]}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"No se pudo iniciar la presentación ({type(exc).__name__}: {exc})"}
    finally:
        if not lanzado:
            _restaurar_interfaz_repeticion(hud_previo)
            with _lock:
                _estado["orbitando"] = False
                _estado["presentacion"] = False
                _estado["presentacion_fase"] = ""
                _estado["presentacion_lado"] = ""
                _cancelar.clear()


def repetir_inicio(desde: float = 0.0, duracion: float = 20.0) -> dict[str, Any]:
    """Repite el arranque de la partida (salida de base) como una jugada.

    Es el mismo mecanismo que la repetición de un evento, pero con un tramo
    explícito: desde el segundo indicado durante N segundos, y luego vuelve.
    """
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}

    with _lock:
        if _estado["activa"]:
            return {"ok": False, "motivo": "Ya hay una repetición en curso."}
        if _estado["orbitando"]:
            return {"ok": False, "motivo": "Espera a que termine la órbita de cámara."}

    playback = estado_cliente()
    if "error" in playback:
        return {"ok": False, "motivo": playback["error"]}

    render: dict[str, Any] = {}
    try:
        render = dict(_peticion("/replay/render", timeout=1.5))
    except Exception:
        pass
    fov_previo = float(render.get("fieldOfView") or fov_normal())

    duracion = max(4.0, min(120.0, duracion))
    inicio = max(0.0, desde)
    preludio = _preludio(fov_previo)
    pausa_previa = bool(playback.get("paused"))
    velocidad_previa = float(playback.get("speed") or 1.0)
    vuelta = float(playback.get("time") or 0)
    if not pausa_previa:
        vuelta += (preludio + duracion + salida() + 0.5) * velocidad_previa

    _cancelar.clear()
    with _lock:
        _estado.update(
            {
                "activa": True,
                "fase": "cargando",
                "motivo": "",
                "asesino": "Inicio de partida",
                "campeon": "",
                "clave": "",
                "victima": "",
                "victimaCampeon": "",
                "victimaClave": "",
                "tipo": "inicio",
                "etiqueta": "Inicio de partida",
                "hasta": time.time() + preludio + duracion + salida(),
                "inicio": round(inicio, 1),
                "vuelta": round(vuelta, 1),
            }
        )

    def correr() -> None:
        try:
            _secuencia(inicio, duracion, vuelta, fov_previo,
                       pausa_previa=pausa_previa, velocidad_previa=velocidad_previa)
        finally:
            with _lock:
                _estado["activa"] = False
                _estado["fase"] = ""
                _estado["hasta"] = 0.0

    threading.Thread(target=correr, name="fox-replay-inicio", daemon=True).start()
    return {"ok": True, "desde": inicio, "hasta": round(inicio + duracion, 1), "duracion": duracion,
            "fov": zoom() if zoom() > 0 else fov_previo}


def camara_estado() -> dict[str, Any]:
    """Cámara actual del cliente: sirve para calibrar a mano una posición."""
    try:
        r = _peticion("/replay/render", timeout=2)
        return {
            "ok": True,
            "modo": r.get("cameraMode"),
            "fov": r.get("fieldOfView"),
            "posicion": r.get("cameraPosition"),
            "rotacion": r.get("cameraRotation"),
        }
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"{type(exc).__name__}: {exc}"}


def camara_mover(
    x: float | None = None,
    z: float | None = None,
    altura: float | None = None,
    pitch: float | None = None,
    yaw: float | None = None,
    modo: str | None = None,
) -> dict[str, Any]:
    """Coloca la cámara en un punto (para buscar la fuente a mano)."""
    cambios: dict[str, Any] = {}
    if modo:
        cambios["cameraMode"] = modo
    actual = {}
    try:
        actual = dict(_peticion("/replay/render", timeout=2))
    except Exception:
        pass
    pos = dict(actual.get("cameraPosition") or {"x": 0, "y": 1900, "z": 0})
    rot = dict(actual.get("cameraRotation") or {"x": -30, "y": 45, "z": 0})
    if x is not None:
        pos["x"] = x
    if z is not None:
        pos["z"] = z
    if altura is not None:
        pos["y"] = altura
    if pitch is not None:
        rot["x"] = pitch
    if yaw is not None:
        rot["y"] = yaw
    cambios["cameraPosition"] = pos
    cambios["cameraRotation"] = rot
    try:
        _peticion("/replay/render", cambios, timeout=2)
        return {"ok": True, "posicion": pos, "rotacion": rot, "modo": cambios.get("cameraMode") or actual.get("cameraMode")}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "motivo": f"{type(exc).__name__}: {exc}"}


def repetir(
    tiempo_evento: float,
    asesino: str = "",
    campeon: str = "",
    clave: str = "",
    epica: bool = False,
    victima: str = "",
    victima_campeon: str = "",
    victima_clave: str = "",
    tipo: str = "",
    etiqueta: str = "",
    nombres_confirmables: tuple[str, ...] | None = None,
) -> dict[str, Any]:
    """Lanza la repetición de un evento (en segundo plano).

    Con ``tiempo_evento`` <= 0 se repite desde el punto actual, lo que sirve
    como prueba manual desde el panel. La épica reserva la cámara lenta para
    el instante de la baja. ``victima``/``tipo``/``etiqueta`` alimentan la
    tarjeta de la transición (X mató a X u objetivo + autor).
    """
    if not disponible():
        return {"ok": False, "motivo": "La Replay API no está disponible: abre el cliente en espectador o repetición."}

    with _lock:
        if _estado["activa"]:
            return {"ok": False, "motivo": "Ya hay una repetición en curso."}
        if _estado["orbitando"]:
            return {"ok": False, "motivo": "Espera a que termine la órbita de cámara."}

    playback = estado_cliente()
    if "error" in playback:
        return {"ok": False, "motivo": playback["error"]}

    if tiempo_evento <= 0:
        tiempo_evento = float(playback.get("time") or 0)
        asesino = asesino or "Prueba del sistema"

    render: dict[str, Any] = {}
    try:
        render = dict(_peticion("/replay/render", timeout=1.5))
    except Exception:
        pass

    if asesino and asesino != "Prueba del sistema" and not render:
        return {"ok": False, "motivo": "No se pudo leer la cámara para fijar al asesino y restaurarla después."}
    fov_previo = float(render.get("fieldOfView") or fov_normal())

    if epica:
        segundos_antes = epica_antes()
        segundos_despues = epica_despues()
        velocidad = epica_velocidad()
        duracion_juego = segundos_antes + segundos_despues
        tramo_lento = min(segundos_antes, 0.8) + min(segundos_despues, 0.25)
        # Sólo el entorno del impacto dura más en tiempo real.
        duracion = duracion_juego + tramo_lento * (1 / velocidad - 1)
        impacto = segundos_antes / duracion_juego
        objetivo_zoom = epica_zoom()
        zoom_epico = ((fov_previo + objetivo_zoom) / 2, objetivo_zoom) if fov_previo > 0 else None
        # Sin acercón previo: la mitad del zoom se da en pausa y el resto en vivo.
        preludio = carga() + min(1.0, carga())
    else:
        segundos_antes = antes()
        velocidad = 1.0
        duracion = antes() + despues()
        impacto = 0.5
        zoom_epico = None
        preludio = _preludio(fov_previo)
        duracion_juego = duracion

    inicio = max(0.0, float(tiempo_evento) - segundos_antes)
    fin_juego = inicio + duracion_juego
    pausa_previa = bool(playback.get("paused"))
    velocidad_previa = float(playback.get("speed") or 1.0)
    vuelta = float(playback.get("time") or 0)
    if not pausa_previa:
        vuelta += (preludio + duracion + salida() + 0.5) * velocidad_previa

    _cancelar.clear()
    with _lock:
        _estado.update(
            {
                "activa": True,
                "fase": "cargando",
                "motivo": "",
                "asesino": asesino,
                "campeon": campeon,
                "clave": clave,
                "victima": victima,
                "victimaCampeon": victima_campeon,
                "victimaClave": victima_clave,
                "tipo": tipo,
                "etiqueta": etiqueta,
                "epica": epica,
                "camara_objetivo": "",
                "secuencia_replay": False,
                "hasta": time.time() + preludio + duracion + salida(),
                "inicio": round(inicio, 1),
                "vuelta": round(vuelta, 1),
            }
        )

    try:
        interfaz_previa = _interfaz_repeticion(render)
    except Exception as exc:
        with _lock:
            _estado["activa"] = False
            _estado["fase"] = ""
            _estado["hasta"] = 0.0
        return {"ok": False, "motivo": f"No se pudo limpiar el HUD para la repetición: {exc}"}

    def correr() -> None:
        try:
            _secuencia(inicio, duracion, vuelta, fov_previo, velocidad=velocidad,
                       zoom_epico=zoom_epico, impacto=impacto,
                       tiempo_evento=tiempo_evento if epica else None,
                       fin_juego=fin_juego,
                       nombres_asesino=(nombres_confirmables if nombres_confirmables is not None else (asesino, campeon, clave)) if asesino != "Prueba del sistema" else (),
                        camara_previa=render, pausa_previa=pausa_previa,
                        velocidad_previa=velocidad_previa)
        finally:
            try:
                _limpiar_secuencia_replay()
            except Exception:
                logging.exception("No se pudo retirar la secuencia épica")
            _restaurar_interfaz_repeticion(interfaz_previa)
            with _lock:
                _estado["activa"] = False
                _estado["fase"] = ""
                _estado["hasta"] = 0.0
                _estado["epica"] = False
                _estado["camara_objetivo"] = ""
                _estado["victima"] = ""
                _estado["victimaCampeon"] = ""
                _estado["victimaClave"] = ""
                _estado["tipo"] = ""
                _estado["etiqueta"] = ""

    try:
        threading.Thread(target=correr, name="fox-replay", daemon=True).start()
    except Exception:
        _restaurar_interfaz_repeticion(interfaz_previa)
        with _lock:
            _estado["activa"] = False
            _estado["fase"] = ""
        raise
    return {
        "ok": True,
        "desde": round(inicio, 1),
        "hasta": round(fin_juego, 1),
        "duracion": round(duracion, 1),
        "epica": epica,
        "velocidad": velocidad,
        "camara_solicitada": asesino if asesino != "Prueba del sistema" else "",
        "fov": (zoom_epico[1] if zoom_epico else (zoom() if zoom() > 0 else fov_previo)),
    }
