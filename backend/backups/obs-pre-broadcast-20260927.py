import base64
import os
import threading
import time
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any, TypeVar

import obsws_python as obs
from dotenv import load_dotenv, set_key
from obsws_python.error import OBSSDKRequestError


DRAFT_SCENE = "OBS FOX | Draft: Picks y Bans"
DRAFT_SOURCE = "OBS FOX | RCVolus Pick/Ban"
DEFAULT_DRAFT_URL = "http://127.0.0.1:8000/draft/?backend=ws://127.0.0.1:8999"
# Sube este numero al cambiar el diseno del overlay de draft para que OBS
# recargue el Browser Source sin cache al volver a crear la escena.
DRAFT_OVERLAY_VERSION = "16"
ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
# Carga backend/.env aunque uvicorn arranque sin --env-file, para que la
# contraseÃ±a guardada sobreviva reinicios y cambios de cÃ³digo.
load_dotenv(ENV_PATH, override=False)
T = TypeVar("T")
_runtime_password: str | None = None


def _saved_password() -> str:
    return os.environ.get("FOX_OBS_PASSWORD", "")


def has_saved_password() -> bool:
    if _runtime_password:
        return True
    if _saved_password():
        return True
    try:
        text = ENV_PATH.read_text(encoding="utf-8")
    except OSError:
        return False
    return "FOX_OBS_PASSWORD=" in text and any(
        line.strip().startswith("FOX_OBS_PASSWORD=") and len(line.strip()) > len("FOX_OBS_PASSWORD=")
        for line in text.splitlines()
        if not line.strip().startswith("#")
    )


def _persist_password(password: str) -> None:
    """Guarda la contraseÃ±a en backend/.env para no pedirla tras cada reinicio."""
    try:
        if not ENV_PATH.exists():
            example = ENV_PATH.with_name(".env.example")
            if example.exists():
                ENV_PATH.write_text(example.read_text(encoding="utf-8"), encoding="utf-8")
        set_key(str(ENV_PATH), "FOX_OBS_PASSWORD", password)
        os.environ["FOX_OBS_PASSWORD"] = password
    except Exception:
        # Si no se puede escribir (permisos, etc.), la sesiÃ³n sigue con memoria.
        pass


def forget_saved_password() -> bool:
    """Borra la contraseÃ±a guardada en memoria y en backend/.env."""
    global _runtime_password
    _runtime_password = None
    os.environ.pop("FOX_OBS_PASSWORD", None)
    try:
        if ENV_PATH.exists():
            set_key(str(ENV_PATH), "FOX_OBS_PASSWORD", "")
    except Exception:
        pass
    return False


def _scenes_base() -> str:
    """Base de los overlays animados servidos por la API (FOX_SCENES_URL)."""
    base = os.environ.get("FOX_SCENES_URL", "http://127.0.0.1:8000/scenes").rstrip("/")
    return base


# Sube este nÃºmero cuando cambie el diseÃ±o: fuerza a OBS a recargar la pÃ¡gina.
OVERLAY_VERSION = "42"

# Escena de análisis pre game (comparativa por carril con datos de Riot).
ANALYSIS_SCENE = "OBS FOX | Análisis pre game"
ANALYSIS_SOURCE = "OBS FOX | Overlay · Análisis pre game"

# Por defecto NO se refresca el overlay al entrar a la escena: OBS lo recargaba
# cada vez que el panel capturaba la escena para la vista previa, y las
# animaciones (barras, entradas, contadores) se reiniciaban sin parar.
# Pon FOX_OVERLAY_RESTART=1 para el comportamiento antiguo.
OVERLAY_RESTART = os.environ.get("FOX_OVERLAY_RESTART", "0") == "1"


def _overlay_source(name: str, page: str, query: str = "", version: str | None = None) -> dict[str, Any]:
    """Browser source 1080p con animaciones (sin apagarse al salir de escena)."""
    numero = version if version is not None else OVERLAY_VERSION
    url = f"{_scenes_base()}/{page}?v={numero}{f'&{query}' if query else ''}"
    return {
        "name": name,
        "kind": "browser_source",
        "settings": {
            "url": url,
            "width": 1920,
            "height": 1080,
            "shutdown": False,
            "restart_when_active": OVERLAY_RESTART,
            "fps": 60,
            "fps_custom": False,
            "reroute_audio": False,
        },
    }


# El orden de "sources" es de arriba hacia abajo en la escena.
BASE_SCENES: list[dict[str, Any]] = [
    {
        "scene": "OBS FOX | Previa",
        "sources": [_overlay_source("OBS FOX | Overlay Â· Previa", "previa.html")],
    },
    {
        "scene": "OBS FOX | Gameplay",
        "sources": [
            _overlay_source("OBS FOX | Overlay Â· Gameplay", "gameplay.html"),
            {"name": "OBS FOX | Captura de juego", "kind": "game_capture", "settings": {}},
        ],
    },
    {
        "scene": "OBS FOX | Mesa de anÃ¡lisis",
        "sources": [_overlay_source("OBS FOX | Overlay Â· Mesa de anÃ¡lisis", "mesa.html")],
    },
    {
        "scene": "OBS FOX | Pausa",
        "sources": [_overlay_source("OBS FOX | Overlay Â· Pausa", "pausa.html")],
    },
    {
        "scene": "OBS FOX | Cierre",
        "sources": [_overlay_source("OBS FOX | Overlay Â· Cierre", "cierre.html")],
    },
    {
        "scene": ANALYSIS_SCENE,
        "sources": [_overlay_source(ANALYSIS_SOURCE, "analisis.html")],
    },
]

# Fuentes del diseÃ±o anterior (fondo + texto) que se retiran al regenerar el set.
_LEGACY_TAGS = ["Previa", "Gameplay", "Mesa de anÃ¡lisis", "Pausa", "Cierre"]
_LEGACY_SUFFIXES = ["Fondo", "Franja", "TÃ­tulo", "SubtÃ­tulo", "Cintillo", "Etiqueta"]
LEGACY_INPUTS: list[str] = [
    f"OBS FOX | {suffix} Â· {tag}" for tag in _LEGACY_TAGS for suffix in _LEGACY_SUFFIXES
] + ["OBS FOX | Marcador Â· Gameplay", "OBS FOX | RÃ³tulo Â· Gameplay", "OBS FOX | Aviso Â· Gameplay"]


class ObsNotConfigured(Exception):
    pass


_client_lock = threading.RLock()
_client: obs.ReqClient | None = None
_client_key: tuple[str, int, str] | None = None


def _obs_target() -> tuple[str, int, str]:
    password = _runtime_password or os.environ.get("FOX_OBS_PASSWORD") or ""
    return (
        os.environ.get("FOX_OBS_HOST", "127.0.0.1"),
        int(os.environ.get("FOX_OBS_PORT", "4455")),
        password,
    )


def _drop_client() -> None:
    global _client, _client_key
    if _client is not None:
        try:
            _client.disconnect()
        except Exception:
            pass
    _client = None
    _client_key = None


def _get_client(key: tuple[str, int, str]) -> obs.ReqClient:
    """Reutiliza una Ãºnica conexiÃ³n con OBS: evita el saludo completo por peticiÃ³n."""
    global _client, _client_key
    if _client is not None and _client_key == key:
        return _client
    _drop_client()
    host, port, password = key
    _client = obs.ReqClient(host=host, port=port, password=password, timeout=3)
    _client_key = key
    return _client


def with_client(operation: Callable[[obs.ReqClient], T]) -> T:
    key = _obs_target()
    with _client_lock:
        try:
            return operation(_get_client(key))
        except (OBSSDKRequestError, ObsNotConfigured, ValueError):
            # OBS respondiÃ³ con un error de la peticiÃ³n o es validaciÃ³n nuestra:
            # no tiene sentido reintentar.
            raise
        except Exception:
            # La sesiÃ³n se cayÃ³: se reconstruye y se intenta una vez mÃ¡s.
            _drop_client()
            return operation(_get_client(key))


def connect_to_obs(password: str, persist: bool = True) -> bool:
    global _runtime_password
    client = obs.ReqClient(
        host=os.environ.get("FOX_OBS_HOST", "127.0.0.1"),
        port=int(os.environ.get("FOX_OBS_PORT", "4455")),
        password=password,
        timeout=3,
    )
    try:
        client.get_version()
    finally:
        client.disconnect()
    _runtime_password = password
    # La prÃ³xima operaciÃ³n abrirÃ¡ sesiÃ³n con la contraseÃ±a nueva.
    with _client_lock:
        _drop_client()
    if persist:
        _persist_password(password)
        return True
    return has_saved_password()


def _resp_attr(resp: Any, *names: str, default: Any = "") -> Any:
    for name in names:
        if isinstance(resp, dict) and name in resp:
            return resp[name]
        if hasattr(resp, name):
            return getattr(resp, name)
    return default


def get_state() -> dict[str, Any]:
    def read(client: obs.ReqClient) -> dict[str, Any]:
        version = client.get_version().obs_version
        scene_data = client.get_scene_list()
        stream_data = client.get_stream_status()
        record_data = client.get_record_status()
        try:
            studio_mode = bool(_resp_attr(client.get_studio_mode_enabled(), "studio_mode_enabled", "studioModeEnabled", default=False))
        except Exception:
            studio_mode = False
        preview_scene = ""
        if studio_mode:
            try:
                preview_scene = str(
                    _resp_attr(
                        client.get_current_preview_scene(),
                        "current_preview_scene_name",
                        "currentPreviewSceneName",
                        "preview_scene",
                        default="",
                    )
                )
            except Exception:
                preview_scene = ""
        return {
            "connected": True,
            "configured": True,
            "password_saved": has_saved_password(),
            "version": version,
            "scenes": [scene["sceneName"] for scene in scene_data.scenes],
            "program_scene": scene_data.current_program_scene_name,
            "preview_scene": preview_scene or scene_data.current_program_scene_name,
            "studio_mode": studio_mode,
            "streaming": stream_data.output_active,
            "recording": record_data.output_active,
            "draft_scene": DRAFT_SCENE,
            "draft_url": os.environ.get("FOX_DRAFT_URL", DEFAULT_DRAFT_URL),
            "base_scenes": [spec["scene"] for spec in BASE_SCENES],
        }

    try:
        return with_client(read)
    except Exception as exc:
        return {
            "connected": False,
            "configured": not isinstance(exc, ObsNotConfigured),
            "password_saved": has_saved_password(),
            "version": "",
            "scenes": [],
            "program_scene": "",
            "preview_scene": "",
            "studio_mode": False,
            "streaming": False,
            "recording": False,
            "draft_scene": DRAFT_SCENE,
            "draft_url": os.environ.get("FOX_DRAFT_URL", DEFAULT_DRAFT_URL),
            "base_scenes": [spec["scene"] for spec in BASE_SCENES],
        }


def activate_scene(name: str) -> None:
    with_client(lambda client: client.set_current_program_scene(name))


def _ir(client: obs.ReqClient, name: str) -> None:
    """Lleva una escena a programa con la transición activa (modo estudio aware)."""
    try:
        studio = bool(_resp_attr(client.get_studio_mode_enabled(), "studio_mode_enabled", "studioModeEnabled", default=False))
    except Exception:
        studio = False
    if studio:
        client.set_current_preview_scene(name)
        client.trigger_studio_mode_transition()
    else:
        client.set_current_program_scene(name)


def transicionar_a(name: str) -> None:
    """Manda una escena a programa CON la transición activa de OBS.

    En modo estudio, cambiar el programa directamente es un corte seco; para
    que se vea la transición hay que poner la escena en previa y disparar la
    transición de estudio. Sin modo estudio, fijar el programa ya la aplica.
    """
    with_client(lambda client: _ir(client, name))


def switch_to_scene(name: str) -> None:
    """Manda una escena a programa con un corte seco (sin transición).

    Fuerza temporalmente la transición de corte de OBS, cambia la escena y
    restaura la transición original. Es el «Corte» instantáneo del panel.
    """
    def op(client: obs.ReqClient) -> None:
        original = str(
            _resp_attr(client.get_current_scene_transition(), "transition_name", "transitionName", default="") or ""
        )
        corte = ""
        try:
            for t in client.get_scene_transition_list().transitions:
                if t.get("transitionKind") == "cut_transition":
                    corte = str(t.get("transitionName") or "")
                    break
        except Exception:
            corte = ""
        try:
            if corte and original and original != corte:
                try:
                    client.set_current_scene_transition(corte)
                except Exception:
                    original = ""
            try:
                studio = bool(_resp_attr(client.get_studio_mode_enabled(), "studio_mode_enabled", "studioModeEnabled", default=False))
            except Exception:
                studio = False
            if studio:
                client.set_current_preview_scene(name)
                try:
                    client.trigger_studio_mode_transition()
                    return
                except Exception:
                    pass
            client.set_current_program_scene(name)
        finally:
            if original and corte and original != corte:
                try:
                    client.set_current_scene_transition(original)
                except Exception:
                    pass

    with_client(op)


def set_preview_scene(name: str) -> None:
    def op(client: obs.ReqClient) -> None:
        try:
            studio = bool(_resp_attr(client.get_studio_mode_enabled(), "studio_mode_enabled", "studioModeEnabled", default=False))
        except Exception:
            studio = False
        if not studio:
            client.set_studio_mode_enabled(True)
        client.set_current_preview_scene(name)

    with_client(op)


def set_studio_mode(enabled: bool) -> None:
    with_client(lambda client: client.set_studio_mode_enabled(enabled))


def trigger_transition() -> None:
    def op(client: obs.ReqClient) -> None:
        try:
            studio = bool(_resp_attr(client.get_studio_mode_enabled(), "studio_mode_enabled", "studioModeEnabled", default=False))
        except Exception:
            studio = False
        if studio:
            try:
                client.trigger_studio_mode_transition()
                return
            except Exception:
                pass
        # Sin modo estudio (o si fallÃ³ el trigger): corte directo a la previa.
        try:
            preview = str(
                _resp_attr(
                    client.get_current_preview_scene(),
                    "current_preview_scene_name",
                    "currentPreviewSceneName",
                    default="",
                )
            )
        except Exception:
            preview = ""
        if preview:
            client.set_current_program_scene(preview)

    with_client(op)


def configurar_transicion(animada: bool, duracion_ms: int = 550) -> dict:
    """Pone el Desvanecimiento (con su duración) o el Corte como transición actual.

    Se busca por tipo (``fade_transition`` / ``cut_transition``) para no
    depender del idioma de OBS. El Desvanecimiento es la transición global
    fiable: se aplica sola en cada cambio de escena, también en modo estudio.
    """
    def op(client: obs.ReqClient) -> dict:
        def nombre_de(kind: str) -> str:
            try:
                for t in client.get_scene_transition_list().transitions:
                    if t.get("transitionKind") == kind:
                        return str(t.get("transitionName") or "")
            except Exception:
                pass
            return ""

        if animada:
            nombre = nombre_de("fade_transition")
            if not nombre:
                return {"animada": False, "motivo": "OBS no tiene transición de desvanecimiento"}
            client.set_current_scene_transition(nombre)
            try:
                client.set_current_scene_transition_duration(int(duracion_ms))
            except Exception:
                pass
            return {"animada": True, "nombre": nombre, "duracion": int(duracion_ms)}

        nombre = nombre_de("cut_transition")
        if nombre:
            try:
                client.set_current_scene_transition(nombre)
            except Exception:
                pass
        return {"animada": False, "nombre": nombre}

    return with_client(op)


def _screenshot(client: obs.ReqClient, scene: str) -> str:
    if not scene:
        raise ValueError("No hay escena para capturar")
    # 720p: nÃ­tido en el multiview del panel y ligero por WebSocket local.
    return client.get_source_screenshot(scene, "jpg", 1280, 720, 82).image_data


def get_program_preview() -> str:
    def read(client: obs.ReqClient) -> str:
        scene = client.get_scene_list().current_program_scene_name
        if not scene:
            raise ValueError("No hay una escena de programa en OBS")
        return _screenshot(client, scene)

    return with_client(read)


def get_studio_previews() -> dict[str, str]:
    def read(client: obs.ReqClient) -> dict[str, str]:
        scenes = client.get_scene_list()
        program = scenes.current_program_scene_name or ""
        try:
            studio = bool(_resp_attr(client.get_studio_mode_enabled(), "studio_mode_enabled", "studioModeEnabled", default=False))
        except Exception:
            studio = False
        preview = program
        if studio:
            try:
                preview = (
                    str(
                        _resp_attr(
                            client.get_current_preview_scene(),
                            "current_preview_scene_name",
                            "currentPreviewSceneName",
                            default="",
                        )
                    )
                    or program
                )
            except Exception:
                preview = program
        out: dict[str, str] = {"program_scene": program, "preview_scene": preview, "studio_mode": studio}  # type: ignore[dict-item]
        try:
            out["program"] = _screenshot(client, program) if program else ""
        except Exception:
            out["program"] = ""
        try:
            out["preview"] = _screenshot(client, preview) if preview else ""
        except Exception:
            out["preview"] = out.get("program", "")
        return out  # type: ignore[return-value]

    return with_client(read)


def set_stream(active: bool) -> None:
    with_client(lambda client: client.start_stream() if active else client.stop_stream())


def set_record(active: bool) -> None:
    with_client(lambda client: client.start_record() if active else client.stop_record())


# â”€â”€ Vista previa como video (MJPEG) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# OBS no entrega video por WebSocket, asÃ­ que se capturan cuadros seguidos y se
# sirven como flujo multipart, que el navegador reproduce como video. Una sola
# bomba de cuadros alimenta a todos los clientes: el costo en OBS es fijo y solo
# existe mientras hay alguien mirando.

_pump_lock = threading.Lock()
_pump_clientes = 0
_pump_hilo: threading.Thread | None = None
_pump_parar = threading.Event()
_pump_frames: dict[str, bytes] = {}
_pump_escenas: dict[str, str] = {}


def video_fps() -> int:
    return max(1, min(15, int(os.environ.get("FOX_PREVIEW_FPS", "6"))))


def _video_tamano() -> tuple[int, int, int]:
    ancho = max(240, min(1920, int(os.environ.get("FOX_PREVIEW_WIDTH", "960"))))
    return ancho, round(ancho * 9 / 16), max(40, min(100, int(os.environ.get("FOX_PREVIEW_QUALITY", "70"))))


def _jpeg(client: obs.ReqClient, escena: str, ancho: int, alto: int, calidad: int) -> bytes:
    datos = client.get_source_screenshot(escena, "jpg", ancho, alto, calidad).image_data
    if "," in datos:
        datos = datos.split(",", 1)[1]
    return base64.b64decode(datos)


def _pump_ciclo() -> None:
    ancho, alto, calidad = _video_tamano()

    def capturar(client: obs.ReqClient) -> None:
        escenas = client.get_scene_list()
        programa = escenas.current_program_scene_name or ""
        try:
            previa = client.get_current_preview_scene().current_preview_scene_name or programa
        except Exception:
            previa = programa
        if programa:
            _pump_escenas["programa"] = programa
        if previa:
            _pump_escenas["previa"] = previa
        for vista, escena in (("programa", programa), ("previa", previa)):
            if not escena:
                continue
            try:
                _pump_frames[vista] = _jpeg(client, escena, ancho, alto, calidad)
            except Exception:
                pass

    with_client(capturar)


def _pump_loop() -> None:
    global _pump_hilo
    intervalo = 1.0 / video_fps()
    while not _pump_parar.is_set():
        inicio = time.time()
        try:
            _pump_ciclo()
        except Exception:
            # Sin OBS la bomba sigue viva esperando a que vuelva la conexiÃ³n.
            time.sleep(0.5)
        restante = intervalo - (time.time() - inicio)
        if restante > 0:
            time.sleep(restante)
    with _pump_lock:
        _pump_hilo = None


def _pump_arrancar() -> None:
    global _pump_hilo
    with _pump_lock:
        if _pump_hilo is not None and _pump_hilo.is_alive():
            return
        _pump_parar.clear()
        _pump_hilo = threading.Thread(target=_pump_loop, name="fox-preview-video", daemon=True)
        _pump_hilo.start()


def mjpeg_stream(vista: str) -> Iterator[bytes]:
    """Flujo MJPEG con el Ãºltimo cuadro disponible de la vista pedida."""
    global _pump_clientes
    _pump_arrancar()
    with _pump_lock:
        _pump_clientes += 1
    borde = b"--foxframe"
    try:
        while True:
            cuadro = _pump_frames.get(vista)
            if cuadro:
                yield (
                    borde
                    + b"\r\nContent-Type: image/jpeg\r\nContent-Length: "
                    + str(len(cuadro)).encode()
                    + b"\r\n\r\n"
                    + cuadro
                    + b"\r\n"
                )
            time.sleep(1.0 / video_fps())
    finally:
        with _pump_lock:
            _pump_clientes = max(0, _pump_clientes - 1)
            if _pump_clientes == 0:
                _pump_parar.set()


def video_estado() -> dict[str, Any]:
    return {
        "fps": video_fps(),
        "clientes": _pump_clientes,
        "vistas": {vista: len(cuadro) for vista, cuadro in _pump_frames.items()},
        "escenas": dict(_pump_escenas),
    }


def _ensure_scene(client: obs.ReqClient, scene: str) -> None:
    scenes = {item["sceneName"] for item in client.get_scene_list().scenes}
    if scene not in scenes:
        client.create_scene(scene)


def _ensure_input(
    client: obs.ReqClient,
    scene: str,
    name: str,
    kind: str,
    settings: dict[str, Any],
    sync_settings: bool = False,
) -> None:
    inputs = {item["inputName"]: item for item in client.get_input_list().inputs}
    if name not in inputs:
        client.create_input(scene, name, kind, settings, True)
        return
    existing_kind = inputs[name].get("inputKind", "")
    # Acepta la misma familia aunque cambie la versiÃ³n (_v2, _v3â€¦).
    def _base(k: str) -> str:
        if "_v" in k:
            head, tail = k.rsplit("_v", 1)
            if tail.isdigit():
                return head
        return k

    if existing_kind != kind and _base(existing_kind) != _base(kind):
        raise ValueError(f"{name} ya existe con otro tipo de fuente ({existing_kind})")
    items = client.get_scene_item_list(scene).scene_items
    if not any(item["sourceName"] == name for item in items):
        client.create_scene_item(scene, name, True)
    if sync_settings:
        client.set_input_settings(name, settings, True)


def _with_draft_version(url: str) -> str:
    separator = "&" if "?" in url else "?"
    return f"{url}{separator}v={DRAFT_OVERLAY_VERSION}"


def _provision_draft(client: obs.ReqClient) -> str:
    url = _with_draft_version(os.environ.get("FOX_DRAFT_URL", DEFAULT_DRAFT_URL))
    _ensure_scene(client, DRAFT_SCENE)
    _ensure_input(
        client,
        DRAFT_SCENE,
        DRAFT_SOURCE,
        "browser_source",
        {"url": url, "width": 1920, "height": 1080},
        sync_settings=True,
    )
    _order_scene(client, DRAFT_SCENE, [DRAFT_SOURCE])
    return url


def provision_draft_scene() -> dict[str, str]:
    url = with_client(_provision_draft)
    return {"scene": DRAFT_SCENE, "source": DRAFT_SOURCE, "url": url}


def _provision_analysis(client: obs.ReqClient) -> None:
    _ensure_scene(client, ANALYSIS_SCENE)
    for spec in BASE_SCENES:
        if spec["scene"] != ANALYSIS_SCENE:
            continue
        for source in spec["sources"]:
            _ensure_input(client, ANALYSIS_SCENE, source["name"], source["kind"], source["settings"], sync_settings=True)
        _order_scene(client, ANALYSIS_SCENE, [source["name"] for source in spec["sources"]])


def provision_analysis_scene() -> dict[str, str]:
    with_client(_provision_analysis)
    return {"scene": ANALYSIS_SCENE, "source": ANALYSIS_SOURCE}


def fijar_vista_analisis(vista: str = "TOP", auto: bool = False, seg: int = 20, tema: str = "oscuro") -> None:
    """Reescribe la URL de la fuente de análisis: fija una diapositiva o activa el automático.

    ``vista`` acepta TOP/JUN/MID/BOT/SUP/general, ``auto`` recorre todas las
    diapositivas cada ``seg`` segundos y ``tema`` alterna claro/oscuro.
    """
    limpia = str(vista or "").strip()
    if limpia.lower() == "general":
        limpia = "general"
    else:
        limpia = limpia.upper()
        if limpia not in ("TOP", "JUN", "MID", "BOT", "SUP"):
            limpia = "TOP"
    partes = [f"auto=1&seg={max(5, min(180, int(seg)))}" if auto else f"solo={limpia}"]
    if str(tema or "").strip().lower() in ("claro", "light"):
        partes.append("tema=claro")
    fuente = _overlay_source(ANALYSIS_SOURCE, "analisis.html", query="&".join(partes))

    def op(client: obs.ReqClient) -> None:
        _ensure_scene(client, ANALYSIS_SCENE)
        _ensure_input(client, ANALYSIS_SCENE, ANALYSIS_SOURCE, "browser_source", fuente["settings"], sync_settings=True)

    with_client(op)


def _order_scene(client: obs.ReqClient, scene: str, names: list[str]) -> None:
    """Apila las fuentes indicadas: la primera de la lista queda arriba del todo.

    En OBS el Ã­ndice mayor se dibuja encima, asÃ­ que se asignan los Ã­ndices de
    abajo hacia arriba (se recorre la lista al revÃ©s empezando por 0).
    """
    try:
        items = {item["sourceName"]: item["itemId"] for item in client.get_scene_item_list(scene).scene_items}
    except Exception:
        return
    presentes = [name for name in names if name in items]
    for index, name in enumerate(reversed(presentes)):
        try:
            client.set_scene_item_index(scene, items[name], index)
        except Exception:
            # El orden es cosmÃ©tico: no debe tumbar la generaciÃ³n del set.
            pass


def _remove_legacy_inputs(client: obs.ReqClient) -> None:
    """Retira el diseÃ±o anterior (fondo + textos) para no dejar capas viejas."""
    try:
        existing = {item["inputName"] for item in client.get_input_list().inputs}
    except Exception:
        return
    for name in LEGACY_INPUTS:
        if name not in existing:
            continue
        try:
            client.remove_input(name)
        except Exception:
            pass


def provision_base_scenes() -> dict[str, Any]:
    warnings: list[str] = []

    def provision(client: obs.ReqClient) -> None:
        _remove_legacy_inputs(client)
        for spec in BASE_SCENES:
            try:
                _ensure_scene(client, spec["scene"])
            except Exception as exc:
                warnings.append(f"{spec['scene']}: no se pudo crear la escena ({type(exc).__name__}: {exc})")
                continue
            for source in spec["sources"]:
                # Los overlays se re-sincronizan en cada ejecuciÃ³n (URL y ajustes
                # al dÃ­a); la captura de juego se respeta si ya existe.
                want_sync = source["kind"] == "browser_source"
                try:
                    _ensure_input(
                        client,
                        spec["scene"],
                        source["name"],
                        source["kind"],
                        source["settings"],
                        sync_settings=want_sync,
                    )
                except Exception as exc:
                    # game_capture suele fallar sin juego abierto o por permisos:
                    # no debe bloquear el resto del set.
                    detail = f"{type(exc).__name__}: {exc}".strip()
                    if not detail or detail.endswith(":"):
                        detail = f"{type(exc).__name__} sin mensaje (revisa el log de OBS)"
                    warnings.append(f"{spec['scene']} Â· {source['name']}: {detail}")
            _order_scene(client, spec["scene"], [source["name"] for source in spec["sources"]])
        try:
            _provision_draft(client)
        except Exception as exc:
            warnings.append(f"Draft: {type(exc).__name__}: {exc}")

    with_client(provision)
    scenes = [spec["scene"] for spec in BASE_SCENES] + [DRAFT_SCENE]
    result: dict[str, Any] = {"scenes": scenes}
    if warnings:
        result["warnings"] = warnings
    return result
