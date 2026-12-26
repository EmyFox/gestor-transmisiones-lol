import base64
import json
import os
import re
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any, Literal, TypeVar

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlmodel import Session

from .database import DATA_DIR, engine
from . import jugadores as bd_jugadores
from . import equipos as bd_equipos
from . import torneos as bd_torneos
from . import analisis as bd_analisis
from . import mesa as bd_mesa
from . import riot
from . import red as red_equipo
from .lol import demo_game, live_game
from . import replay
from .tracking import Tracking, resolve, unique_aliases
from .obs import (
    ObsNotConfigured,
    activate_scene,
    configurar_transicion,
    connect_to_obs,
    forget_saved_password,
    get_program_preview,
    get_state,
    get_studio_previews,
    crear_camara,
    estado_paneles,
    listar_camaras,
    mjpeg_stream,
    provision_analysis_scene,
    provision_base_scenes,
    provision_camaras,
    provision_casters_scene,
    provision_draft_scene,
    provision_mesa_scene,
    provision_gameplay_scene,
    provision_panel,
    provision_paneles,
    revisar_camaras,
    salud as obs_salud,
    set_preview_scene,
    set_record,
    set_stream,
    set_studio_mode,
    switch_to_scene,
    transicionar_a,
    trigger_transition,
    video_estado,
)


app = FastAPI(title="Fox OBS API", docs_url="/api/docs", openapi_url="/api/openapi.json")

SCENES_DIR = Path(__file__).resolve().parent / "scenes"
if SCENES_DIR.is_dir():
    app.mount("/scenes", StaticFiles(directory=SCENES_DIR, html=True), name="scenes")

# Fotos de los jugadores subidas desde el panel.
bd_jugadores.crear_tablas()
bd_equipos.crear_tablas()
bd_torneos.crear_tablas()
bd_analisis.iniciar()
app.mount("/jugadores-fotos", StaticFiles(directory=bd_jugadores.FOTOS_DIR), name="jugadores-fotos")

DRAFT_BUILD = Path(__file__).resolve().parents[2] / "integrations" / "lol-pick-ban-ui" / "layouts" / "layout-volu-europe" / "build"
DRAFT_CACHE = DRAFT_BUILD.parents[2] / 'backend' / 'cache'
if DRAFT_CACHE.is_dir():
    app.mount('/draft-cache', StaticFiles(directory=DRAFT_CACHE), name='draft-cache')
if DRAFT_BUILD.is_dir():
    app.mount("/draft", StaticFiles(directory=DRAFT_BUILD, html=True), name="draft")
else:
    @app.get("/draft/")
    def draft_not_built() -> HTMLResponse:
        return HTMLResponse("El layout de draft aún no está compilado.", status_code=503)


@app.middleware("http")
async def _sin_cache_scenes(request: Request, call_next):
    """Los overlays de /scenes y las páginas HTML (panel y paneles) se revalidan
    siempre: un HTML viejo en la caché de CEF haría que OBS siga mostrando el
    diseño anterior. El bundle lleva hash, así que basta con no cachear el HTML."""
    respuesta = await call_next(request)
    ruta = request.url.path
    if ruta.startswith("/scenes/"):
        respuesta.headers["Cache-Control"] = "no-cache"
    elif respuesta.headers.get("content-type", "").startswith("text/html"):
        respuesta.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        respuesta.headers["Pragma"] = "no-cache"
        respuesta.headers["Expires"] = "0"
    return respuesta


@app.get("/api/health")
def health() -> dict[str, str]:
    with Session(engine) as session:
        session.exec(text("SELECT 1")).first()
    return {"status": "ok", "database": "ok"}


@app.get("/api/red")
def red_estado(forzar: bool = False) -> dict:
    """Salida a Internet e interfaz activa del equipo; solo lectura."""
    return red_equipo.estado(forzar=forzar)


@app.get("/api/obs/state")
def obs_state() -> dict:
    return get_state()


@app.get("/api/obs/salud")
def salud_obs() -> dict:
    """Salud de salidas y motor: solo lectura, sin métricas inventadas."""
    return obs_salud()


class SeguidoAccion(BaseModel):
    nombre: str = ""
    # Modo automático: la cámara del cliente manda. Si se apaga, el desplegable
    # fija jugador y cámara desde el panel.
    auto: bool | None = None


# Jugador que la cámara está siguiendo (lo fija el director desde el panel).
SEGUIDO: dict[str, Any] = {"nombre": "", "auto": True}
seguimiento = Tracking(replay, native_auto=True)


@app.post("/api/lol/seguido")
def fijar_seguido(accion: SeguidoAccion) -> dict:
    """Modo del jugador «En cámara».

    - ``auto=true``: manda la cámara del cliente; se suelta cualquier fijado.
    - ``auto=false``: modo manual; el desplegable fija jugador y cámara.
    - ``nombre``: elegir un jugador implica modo manual y pega la cámara a él.
    """
    resultado = seguimiento.select(accion.nombre, accion.auto, dict(live_game()))
    SEGUIDO.update(nombre=seguimiento.requested, auto=seguimiento.auto)
    return resultado


@app.get("/api/lol/seguimiento")
def seguimiento_actual() -> dict:
    """Fast read-only camera state, independent from stats and camera commands."""
    return replay.jugador_en_camara()


@app.get("/api/lol/live")
def lol_live() -> dict:
    """Datos de la partida en curso (Live Client Data API del cliente local)."""
    datos = dict(live_game())
    return seguimiento.decorate(datos)


@app.get("/api/lol/demo")
def lol_demo(compra: bool = False) -> dict:
    """Datos de ejemplo para ensayar el HUD sin partida. ?compra=true alterna
    un objeto nuevo para probar la animación de compra."""
    datos = dict(demo_game(compra=compra))
    datos["seguido"] = SEGUIDO["nombre"] or datos["seguido"]
    return datos


class JugadorHud(BaseModel):
    """Integrante de la plantilla: nombre completo y apodo (opcional).

    Se guardan cinco huecos por equipo y el índice marca el rol
    (top, jungla, mid, bot, support), igual que el orden del HUD.
    """

    nombre: str = ""
    apodo: str = ""
    # Rol y país viajan también para que el draft/gameplay puedan mostrarlos.
    rol: str = ""
    pais: str = ""


class HudTeam(BaseModel):
    nombre: str = ""
    siglas: str = ""
    logo: str = ""
    color: str = ""
    # Cuerpo tecnico: nombre y foto del entrenador (se ve en los overlays).
    entrenador: str = ""
    entrenadorFoto: str = ""
    jugadores: list[JugadorHud] = Field(default_factory=list)
    # Equipo guardado del que salió este lado (para reeditarlo en Enfrentamiento).
    equipoId: int | None = None


class Patrocinador(BaseModel):
    nombre: str = ""
    logo: str = ""


class HudConfig(BaseModel):
    azul: HudTeam = Field(default_factory=HudTeam)
    rojo: HudTeam = Field(default_factory=HudTeam)
    serie: str = ""
    # Serie al mejor de N: la tarjeta "Serie" del panel la controla.
    bo: int = 3
    victoriasAzul: int = 0
    victoriasRojo: int = 0
    ganador: str = ""
    patrocinadores: list[Patrocinador] = Field(default_factory=list)
    patroSec: float = 8
    patroVisible: bool = True
    panelModo: Literal["compacto", "detalle"] = "compacto"
    # Copa o competición en curso: nombre y logo (se muestran en el draft).
    competencia: str = ""
    competenciaLogo: str = ""
    # De dónde sale el enfrentamiento actual: "sencillo" (por defecto) o "torneo".
    origen: str = "sencillo"
    torneoId: int | None = None
    matchId: str = ""
    ronda: str = ""
    # Cinta inferior de todas las escenas: una frase por elemento.
    cinta: list[str] = Field(default_factory=list)


HUD_PATH = DATA_DIR / "hud.json"


def _leer_hud_config() -> HudConfig:
    try:
        return HudConfig(**json.loads(HUD_PATH.read_text(encoding="utf-8")))
    except Exception:
        return HudConfig()


def _guardar_hud_config(config: HudConfig) -> None:
    HUD_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporal = HUD_PATH.with_suffix(".json.tmp")
    temporal.write_text(json.dumps(config.model_dump(), ensure_ascii=False, indent=2), encoding="utf-8")
    temporal.replace(HUD_PATH)


@app.get("/api/hud")
def leer_hud() -> dict:
    """Equipos del HUD: nombres, siglas, logos, serie y patrocinadores."""
    return _leer_hud_config().model_dump()


@app.put("/api/hud")
def guardar_hud(config: HudConfig) -> dict:
    # La cadena de serie siempre se deriva del marcador: así no quedan
    # valores viejos si el panel guarda Equipos con datos desfasados.
    config.serie = f"{config.victoriasAzul}-{config.victoriasRojo}"
    # El modo se cambia en la Cabina con su acción parcial. Los editores que
    # guardan un formulario antiguo no deben revertirlo con una copia obsoleta.
    config.panelModo = _leer_hud_config().panelModo
    _guardar_hud_config(config)
    return {"ok": True, "config": config.model_dump()}


class JugadorAccion(BaseModel):
    nick: str
    alias: str = ""
    nombre: str = ""
    foto: str = ""
    equipo: str = ""
    cuenta: str = ""
    rol: str = ""
    pais: str = ""


class FotoJugador(BaseModel):
    nick: str
    imagen: str


@app.get("/api/jugadores")
def listar_jugadores(q: str = "") -> dict:
    """Directorio de jugadores: apodos, nombres reales y fotos por nick."""
    return {"jugadores": bd_jugadores.listar(q)}


@app.put("/api/jugadores")
def guardar_jugador(datos: JugadorAccion) -> dict:
    return bd_jugadores.guardar(datos.model_dump())


@app.delete("/api/jugadores/{id_jugador}")
def borrar_jugador(id_jugador: int) -> dict:
    return bd_jugadores.borrar(id_jugador)


@app.post("/api/jugadores/foto")
def subir_foto_jugador(datos: FotoJugador) -> dict:
    """Guarda la foto (data URL o base64) y devuelve su ruta pública."""
    return bd_jugadores.guardar_foto(datos.nick, datos.imagen)


# ── Equipos y enfrentamiento ────────────────────────────────────────────────

class EquipoAccion(BaseModel):
    id: int | None = None
    nombre: str = ""
    siglas: str = ""
    logo: str = ""
    color: str = ""
    region: str = ""
    entrenador: str = ""
    entrenadorFoto: str = ""
    roster: dict = Field(default_factory=dict)


@app.get("/api/equipos")
def listar_equipos() -> dict:
    """Equipos guardados con su plantilla (titulares por rol y suplentes)."""
    return {"equipos": bd_equipos.listar()}


@app.put("/api/equipos")
def guardar_equipo(datos: EquipoAccion) -> dict:
    return bd_equipos.guardar(datos.model_dump())


@app.delete("/api/equipos/{id_equipo}")
def borrar_equipo(id_equipo: int) -> dict:
    return bd_equipos.borrar(id_equipo)


class MatchupAccion(BaseModel):
    azul: HudTeam = Field(default_factory=HudTeam)
    rojo: HudTeam = Field(default_factory=HudTeam)


@app.post("/api/hud/matchup")
def guardar_matchup(accion: MatchupAccion) -> dict:
    """Aplica el enfrentamiento SENCILLO (sin torneo) sin tocar el resto del HUD."""
    config = _leer_hud_config()
    config.azul = accion.azul
    config.rojo = accion.rojo
    config.origen = "sencillo"
    config.torneoId = None
    config.matchId = ""
    config.ronda = ""
    _guardar_hud_config(config)
    return {"ok": True, "azul": config.azul.model_dump(), "rojo": config.rojo.model_dump()}


# ── Torneos (brackets) ──────────────────────────────────────────────────────

class TorneoAccion(BaseModel):
    id: int | None = None
    nombre: str = ""
    tamano: int = 8
    equipos: list[int] = Field(default_factory=list)
    boPorRonda: list[int] = Field(default_factory=list)


class TorneoResultado(BaseModel):
    llave: str
    ganador: int | None = None


class TorneoActual(BaseModel):
    llave: str = ""


def _hud_team_de_equipo(equipo: dict | None) -> HudTeam:
    if not equipo:
        return HudTeam()
    roster = equipo.get("roster") or {}
    titulares = roster.get("titulares") or {}
    jugadores: list[JugadorHud] = []
    for rol in ("TOP", "JUN", "MID", "BOT", "SUP"):
        j = titulares.get(rol) or {}
        jugadores.append(
            JugadorHud(
                nombre=str(j.get("nombre") or j.get("alias") or ""),
                apodo=str(j.get("nick") or ""),
                rol=rol,
                pais=str(j.get("pais") or ""),
            )
        )
    return HudTeam(
        nombre=str(equipo.get("nombre") or ""),
        siglas=str(equipo.get("siglas") or ""),
        logo=str(equipo.get("logo") or ""),
        color=str(equipo.get("color") or ""),
        entrenador=str(equipo.get("entrenador") or ""),
        entrenadorFoto=str(equipo.get("entrenadorFoto") or ""),
        jugadores=jugadores,
        equipoId=equipo.get("id"),
    )


def _aplicar_llave(id_torneo: int, llave: str) -> dict:
    """Vuelca una llave del cuadro al enfrentamiento actual del HUD."""
    partido = bd_torneos.llave_actual(id_torneo)
    if not partido or partido["id"] != llave:
        return {"ok": False, "motivo": "Esa llave no existe o ya no es la designada."}
    if not (partido.get("a") or partido.get("b")):
        return {"ok": False, "motivo": "La llave todavía no tiene equipos."}
    config = _leer_hud_config()
    config.azul = _hud_team_de_equipo(partido.get("a"))
    config.rojo = _hud_team_de_equipo(partido.get("b"))
    config.bo = max(1, min(9, int(partido.get("bo") or 1)))
    config.victoriasAzul = 0
    config.victoriasRojo = 0
    config.ganador = ""
    config.serie = "0-0"
    config.origen = "torneo"
    config.torneoId = int(partido["torneoId"])
    config.matchId = str(partido["id"])
    config.ronda = f"{partido.get('torneoNombre') or 'Torneo'} · {partido.get('rondaNombre') or ''}".strip(" ·")
    _guardar_hud_config(config)
    return {"ok": True, "azul": config.azul.model_dump(), "rojo": config.rojo.model_dump(), "bo": config.bo, "ronda": config.ronda}


@app.get("/api/torneos")
def listar_torneos() -> dict:
    return {"torneos": bd_torneos.listar()}


@app.put("/api/torneos")
def guardar_torneo(datos: TorneoAccion) -> dict:
    return bd_torneos.guardar(datos.model_dump())


@app.delete("/api/torneos/{id_torneo}")
def borrar_torneo(id_torneo: int) -> dict:
    return bd_torneos.borrar(id_torneo)


@app.post("/api/torneos/{id_torneo}/resultado")
def resultado_torneo(id_torneo: int, datos: TorneoResultado) -> dict:
    return bd_torneos.resultado(id_torneo, datos.llave, datos.ganador)


@app.post("/api/torneos/{id_torneo}/sortear")
def sortear_torneo(id_torneo: int) -> dict:
    return bd_torneos.sortear(id_torneo)


@app.post("/api/torneos/{id_torneo}/actual")
def designar_torneo(id_torneo: int, datos: TorneoActual) -> dict:
    """Designa la llave actual y, si tiene equipos, la aplica al HUD."""
    res = bd_torneos.designar(id_torneo, datos.llave)
    if not res.get("ok") or not datos.llave:
        return res
    aplicado = _aplicar_llave(id_torneo, datos.llave)
    res["aplicado"] = aplicado
    res["hud"] = {"origen": "torneo" if aplicado.get("ok") else "sencillo"}
    return res


@app.get("/api/torneos/actual")
def torneo_actual() -> dict:
    """Contexto del enfrentamiento actual: origen, torneo y llave."""
    config = _leer_hud_config()
    return {
        "origen": config.origen,
        "torneoId": config.torneoId,
        "matchId": config.matchId,
        "ronda": config.ronda,
        "bo": config.bo,
        "serie": config.serie,
        "victoriasAzul": config.victoriasAzul,
        "victoriasRojo": config.victoriasRojo,
        "ganador": config.ganador,
        "azul": config.azul.model_dump(),
        "rojo": config.rojo.model_dump(),
    }


# ── Análisis pre game ───────────────────────────────────────────────────────

class AnalisisPicksAccion(BaseModel):
    modo: str = "auto"
    manual: dict = Field(default_factory=dict)


class AnalisisPesosAccion(BaseModel):
    rango: float | None = None
    forma: float | None = None
    maestria: float | None = None


class AnalisisFocoAccion(BaseModel):
    vista: str = "TOP"
    auto: bool = False
    seg: int = 20
    tema: str = "oscuro"


@app.get("/api/analisis")
def leer_analisis(demo: bool = Query(False)) -> dict:
    """Tablero del análisis pre game (con estado y progreso)."""
    if demo:
        return {"estado": {"fuente": "demo", "ocupado": False}, "analisis": bd_analisis.demo(), "ocupado": False}
    return bd_analisis.leer()


@app.post("/api/analisis/refrescar")
def refrescar_analisis() -> dict:
    return bd_analisis.refrescar()


@app.get("/api/analisis/estado")
def estado_analisis() -> dict:
    return bd_analisis.estado()


@app.get("/api/analisis/opciones")
def opciones_analisis() -> dict:
    """Campeones para la asignación manual y el estado del modo."""
    return bd_analisis.opciones_manuales()


@app.put("/api/analisis/picks")
def guardar_picks_analisis(datos: AnalisisPicksAccion) -> dict:
    return bd_analisis.guardar_picks(datos.model_dump())


@app.get("/api/analisis/pesos")
def leer_pesos_analisis() -> dict:
    return bd_analisis.pesos()


@app.put("/api/analisis/pesos")
def guardar_pesos_analisis(datos: AnalisisPesosAccion) -> dict:
    return bd_analisis.guardar_pesos(datos.model_dump())


@app.post("/api/analisis/foco")
def foco_analisis(accion: AnalisisFocoAccion) -> dict:
    """Fija la diapositiva (o el automático) y el tema; el overlay lo sigue en vivo.

    Ya no reescribe la URL del Browser Source: la escena aplica el cambio sin
    recargarse, así el paso entre diapositivas es una transición suave.
    """
    return {"ok": True, "foco": bd_analisis.fijar_foco(accion.vista, accion.auto, accion.seg, accion.tema)}


# ── Mesa de análisis ────────────────────────────────────────────────────────

class AnalistaMesaAccion(BaseModel):
    nombre: str = ""
    rol: str = ""
    foto: str = ""
    camara: str = ""


class StatMesaAccion(BaseModel):
    nombre: str = ""
    valor: int = 0


class MesaAccion(BaseModel):
    tema: str | None = None
    mascara: str | None = None
    statsModo: str | None = None
    camPct: int | None = None
    statsManual: list[StatMesaAccion] | None = None
    analistas: list[AnalistaMesaAccion] | None = None


class CamaraMesaAccion(BaseModel):
    nombre: str = ""


@app.get("/api/mesa")
def leer_mesa(demo: bool = Query(False), uno: bool = Query(False)) -> dict:
    """Configuración de la mesa y barras de la lectura del juego.

    Con ``?demo=1`` devuelve contenido de ejemplo para revisar el diseño;
    ``?demo=1&uno=1`` enseña el caso de un único analista con cámara.
    """
    return bd_mesa.datos(demo=demo, uno=uno)


@app.put("/api/mesa")
def guardar_mesa(datos: MesaAccion) -> dict:
    """Guarda analistas, tema, máscara, cámaras y barras manuales de la mesa."""
    return bd_mesa.guardar(datos.model_dump(exclude_none=True))


@app.get("/api/mesa/camaras")
def leer_camaras_mesa() -> dict:
    """Cámaras disponibles en OBS para asignarlas a cada analista."""
    try:
        return {"camaras": run_obs(listar_camaras), "aviso": ""}
    except HTTPException as exc:
        return {"camaras": [], "aviso": str(exc.detail)}


@app.post("/api/mesa/camaras")
def aplicar_camaras_mesa() -> dict:
    """Coloca las cámaras asignadas en la mesa y en la escena de casters."""
    resultado = run_obs(provision_camaras)
    return {**resultado, "obs": get_state()}


@app.post("/api/mesa/camaras/crear")
def crear_camara_mesa(accion: CamaraMesaAccion) -> dict:
    """Crea una fuente de cámara nueva en OBS (apagada hasta asignarla)."""
    resultado = run_obs(lambda: crear_camara(accion.nombre))
    return {**resultado, "obs": get_state()}


class RiotConfigAccion(BaseModel):
    apiKey: str | None = None
    region: str | None = None


class RiotVerificacion(BaseModel):
    cuenta: str
    region: str | None = None


@app.get("/api/riot/config")
def riot_config() -> dict:
    """Estado de la clave de Riot: tipo (prueba/producción), región y pista."""
    return riot.config()


@app.put("/api/riot/config")
def riot_guardar(datos: RiotConfigAccion) -> dict:
    """Guarda la clave y la región en backend/.env (sobrevive reinicios)."""
    return riot.guardar(datos.apiKey, datos.region)


@app.delete("/api/riot/config")
def riot_olvidar() -> dict:
    return riot.guardar("", None)


@app.post("/api/riot/probar")
def riot_probar() -> dict:
    """Comprueba la clave contra la API de estado de la plataforma."""
    return riot.probar()


@app.post("/api/riot/verificar")
def riot_verificar(datos: RiotVerificacion) -> dict:
    """Busca una cuenta de Riot y devuelve nivel, icono y rango."""
    return riot.verificar(datos.cuenta, datos.region)


class RiotBusqueda(BaseModel):
    nombre: str
    region: str | None = None


@app.post("/api/riot/buscar")
def riot_buscar(datos: RiotBusqueda) -> dict:
    """Verifica si existe un usuario por nombre o Riot ID (Nick#TAG)."""
    return riot.buscar(datos.nombre, datos.region)


class PatroVisible(BaseModel):
    visible: bool


class SerieAccion(BaseModel):
    """Cambios parciales de la serie: solo se toca lo que llega."""

    bo: int | None = None
    victoriasAzul: int | None = None
    victoriasRojo: int | None = None
    ganador: str | None = None


@app.post("/api/hud/serie")
def guardar_serie(accion: SerieAccion) -> dict:
    """Mueve el marcador de la serie sin pisar el resto de la configuración."""
    config = _leer_hud_config()
    if accion.bo is not None:
        config.bo = max(1, min(9, accion.bo))
    if accion.victoriasAzul is not None:
        config.victoriasAzul = max(0, min(9, accion.victoriasAzul))
    if accion.victoriasRojo is not None:
        config.victoriasRojo = max(0, min(9, accion.victoriasRojo))
    if accion.ganador is not None:
        config.ganador = accion.ganador if accion.ganador in ("", "azul", "rojo") else ""
    config.serie = f"{config.victoriasAzul}-{config.victoriasRojo}"
    _guardar_hud_config(config)
    return {
        "ok": True,
        "serie": config.serie,
        "bo": config.bo,
        "victoriasAzul": config.victoriasAzul,
        "victoriasRojo": config.victoriasRojo,
        "ganador": config.ganador,
    }


@app.post("/api/hud/patrocinios")
def patrocinios_visible(accion: PatroVisible) -> dict:
    """Muestra u oculta los patrocinadores del HUD sin borrar la lista."""
    config = _leer_hud_config()
    config.patroVisible = accion.visible
    _guardar_hud_config(config)
    return {"ok": True, "visible": config.patroVisible}


class PanelModoAccion(BaseModel):
    modo: Literal["compacto", "detalle"]


@app.post("/api/hud/panel")
def guardar_panel_modo(accion: PanelModoAccion) -> dict:
    """Cambia solo la densidad de los paneles de Gameplay en vivo."""
    config = _leer_hud_config()
    config.panelModo = accion.modo
    _guardar_hud_config(config)
    return {"ok": True, "modo": config.panelModo}


LOGOS_DIR = SCENES_DIR / "logos"
MIMES_IMAGEN = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp",
                "image/gif": ".gif", "image/svg+xml": ".svg"}
MIMES_VIDEO = {"video/mp4": ".mp4", "video/webm": ".webm", "video/ogg": ".ogv"}
MAX_ARCHIVO = 8 * 1024 * 1024


class ArchivoHud(BaseModel):
    lado: str = "equipo"
    nombre: str = ""
    data: str = ""


@app.post("/api/hud/archivo")
def subir_archivo_hud(archivo: ArchivoHud) -> dict:
    """Guarda un logo de equipo (o media de patrocinador) enviado como data URL.

    Devuelve la ruta servida en ``/scenes/logos/`` para usarla como logo.
    """
    lado = archivo.lado if archivo.lado in ("azul", "rojo", "patro", "couch-azul", "couch-rojo", "competencia") else "equipo"
    coincidencia = re.match(r"data:(image/[\w.+-]+|video/[\w.+-]+);base64,(.+)", archivo.data or "", re.S)
    if not coincidencia:
        return {"ok": False, "motivo": "Formato de archivo no válido."}
    mime, b64 = coincidencia.group(1).lower(), coincidencia.group(2)
    permitidos = {**MIMES_IMAGEN, **(MIMES_VIDEO if lado == "patro" else {})}
    ext = permitidos.get(mime) or (Path(archivo.nombre).suffix.lower() if archivo.nombre else "")
    if ext not in set(permitidos.values()):
        return {"ok": False, "motivo": "Tipo de archivo no permitido."}
    try:
        contenido = base64.b64decode(b64)
    except Exception:
        return {"ok": False, "motivo": "No se pudo leer el archivo."}
    if len(contenido) > MAX_ARCHIVO:
        return {"ok": False, "motivo": "El archivo supera los 8 MB."}
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    if lado in ("azul", "rojo", "couch-azul", "couch-rojo", "competencia"):
        # Cada equipo (o la competición) conserva un solo archivo: se reemplaza al volver a subir.
        for viejo in LOGOS_DIR.glob(f"{lado}-*"):
            try:
                viejo.unlink()
            except Exception:
                pass
    destino = LOGOS_DIR / f"{lado}-{int(time.time())}{ext}"
    destino.write_bytes(contenido)
    return {"ok": True, "url": f"/scenes/logos/{destino.name}", "bytes": len(contenido)}


class InterfazAccion(BaseModel):
    accion: str


# El automático se pausa si el operador muestra la interfaz a mano; se reactiva
# al volver a ocultarla o al empezar la siguiente partida.
_auto_interfaz = {"activo": True}


@app.get("/api/lol/interfaz")
def interfaz_estado() -> dict:
    """Interfaz del cliente de LoL y si el ocultado automático está activo."""
    return {
        **replay.estado_interfaz(),
        "auto": os.environ.get("FOX_HUD_AUTO", "1") == "1" and _auto_interfaz["activo"],
    }


@app.post("/api/lol/interfaz")
def interfaz_accion(accion: InterfazAccion) -> dict:
    """Oculta la interfaz del juego (solo mapa + cámara) o la restaura."""
    if accion.accion == "hud":
        _auto_interfaz["activo"] = True
        return replay.ocultar_interfaz()
    if accion.accion in ("todo", "restaurar"):
        _auto_interfaz["activo"] = False
        return replay.restaurar_interfaz()
    raise HTTPException(status_code=400, detail="Acción no válida: usa 'hud' o 'todo'.")


def _vigilante_interfaz() -> None:
    """Oculta la interfaz al empezar la partida y la restaura al terminar."""
    previo = False
    ultimo_refuerzo = 0.0
    while True:
        try:
            activo = bool(live_game().get("active"))
            ahora = time.time()
            if activo and not previo:
                _auto_interfaz["activo"] = True
                replay.ocultar_interfaz()
                ultimo_refuerzo = ahora
            elif not activo and previo:
                replay.restaurar_interfaz()
                _auto_interfaz["activo"] = True
            elif activo and _auto_interfaz["activo"] and ahora - ultimo_refuerzo > 8:
                estado_camara = replay.estado()
                if not estado_camara.get("activa") and not estado_camara.get("presentacion"):
                    # El directo recupera su preset al terminar cada toma.
                    estado = replay.estado_interfaz()
                    interfaz = estado.get("interfaz") or {}
                    desviado = any(
                        interfaz.get(clave) is not None and bool(interfaz.get(clave)) != esperado
                        for clave, esperado in replay.PRESET_HUD.items()
                        if clave != "interfaceQuests"
                    )
                    if desviado:
                        replay.configurar_interfaz(dict(replay.PRESET_HUD))
                ultimo_refuerzo = ahora
            previo = activo
        except Exception:  # noqa: BLE001 - el vigilante nunca debe caerse
            pass
        time.sleep(2)


@app.on_event("startup")
def _iniciar_vigilante_interfaz() -> None:
    if os.environ.get("FOX_HUD_AUTO", "1") != "1":
        return
    hilo = threading.Thread(target=_vigilante_interfaz, name="fox-hud-auto", daemon=True)
    hilo.start()


class InicioAutomatico:
    """Una presentación por partida, incluso si se rebobina la repetición."""

    def __init__(self) -> None:
        self.consumido = False
        self.sin_partida_desde: float | None = None
        self.identidad: int | None = None

    def observar(self, datos: dict, ahora: float, identidad: int | None = None) -> bool:
        if identidad is not None:
            if self.identidad is not None and identidad != self.identidad:
                self.consumido = False
            self.identidad = identidad
        if not datos.get("active"):
            if self.sin_partida_desde is None:
                self.sin_partida_desde = ahora
            elif ahora - self.sin_partida_desde >= 15:
                self.consumido = False
            return False
        self.sin_partida_desde = None
        tiempo = float(datos.get("gameTime") or 0)
        if tiempo > 15:
            self.consumido = True
        return (not self.consumido and 9 <= tiempo <= 15
                and datos.get("mapNumber") == 11 and datos.get("gameMode") == "CLASSIC")


def _vigilante_inicio() -> None:
    control = InicioAutomatico()
    while True:
        try:
            datos = live_game()
            if control.observar(datos, time.monotonic(), replay.identidad_cliente() if datos.get("active") else None):
                if replay.presentar_inicio(automatico=True).get("ok"):
                    control.consumido = True
        except Exception:  # noqa: BLE001 - mantener el vigilante vivo
            pass
        time.sleep(1)


@app.on_event("startup")
def _iniciar_vigilante_inicio() -> None:
    if os.environ.get("FOX_INTRO_AUTO", "1") == "1":
        threading.Thread(target=_vigilante_inicio, name="fox-intro-auto", daemon=True).start()


@app.on_event("startup")
def _iniciar_seguimiento() -> None:
    def vigilar() -> None:
        while True:
            try:
                seguimiento.observe(dict(live_game()))
            except Exception:
                pass
            time.sleep(0.75)
    threading.Thread(target=vigilar, name="fox-camera-tracking", daemon=True).start()


class EventoRepeticion(BaseModel):
    tiempo: float
    asesino: str = ""
    campeon: str = ""
    clave: str = ""
    # Modo épico: cámara lenta y zoom cinematográfico con empujón en el impacto.
    epica: bool = False
    # Datos del evento para la tarjeta de la transición (X mató a X).
    victima: str = ""
    victimaCampeon: str = ""
    victimaClave: str = ""
    tipo: str = ""
    etiqueta: str = ""


@app.post("/api/lol/repeticion")
def lanzar_repeticion(evento: EventoRepeticion) -> dict:
    """Repite una jugada con la Replay API (rebobina y hace zoom)."""
    datos = dict(live_game())
    objetivo = resolve(evento.asesino, datos) if evento.asesino else None
    if evento.asesino and not objetivo:
        return {"ok": False, "motivo": "No se pudo identificar al autor de la jugada en esta partida."}
    return replay.repetir(
        evento.tiempo,
        evento.asesino,
        evento.campeon,
        evento.clave,
        epica=evento.epica,
        victima=evento.victima,
        victima_campeon=evento.victimaCampeon,
        victima_clave=evento.victimaClave,
        tipo=evento.tipo,
        etiqueta=evento.etiqueta,
        nombres_confirmables=unique_aliases(objetivo, datos) if objetivo else None,
    )


@app.get("/api/lol/repeticion")
def estado_repeticion() -> dict:
    return replay.estado()


@app.post("/api/lol/repeticion/abortar")
def abortar_repeticion() -> dict:
    """Corta la repetición en curso y devuelve la señal al directo."""
    return replay.abortar()


class TramoInicio(BaseModel):
    desde: float = 0
    duracion: float = 20


@app.post("/api/lol/repeticion/inicio")
def repetir_inicio(tramo: TramoInicio) -> dict:
    """Repite el arranque de la partida (salida de base) y vuelve al directo."""
    return replay.repetir_inicio(desde=tramo.desde, duracion=tramo.duracion)


class OrbitaAccion(BaseModel):
    lado: str = "rojo"
    radio: float | None = None
    vueltas: float = 0.025
    duracion: float = 12
    altura: float | None = None
    barrido_fov: float = 0
    yaw_offset: float = 0
    invertir: bool = False


@app.post("/api/lol/camara/orbita")
def lanzar_orbita(accion: OrbitaAccion) -> dict:
    """Órbita cinematográfica alrededor de una fuente (inicio de partida)."""
    return replay.orbita(
        lado=accion.lado,
        radio=accion.radio,
        vueltas=accion.vueltas,
        duracion=accion.duracion,
        altura=accion.altura,
        barrido_fov=accion.barrido_fov,
        yaw_offset=accion.yaw_offset,
        invertir=accion.invertir,
    )


@app.post("/api/lol/camara/orbita/detener")
def detener_orbita() -> dict:
    return replay.detener_orbita()


@app.post("/api/lol/camara/presentacion")
def presentar_equipos() -> dict:
    """Presentación manual: azul, transición de equipos y rojo."""
    return replay.presentar_inicio()


@app.post("/api/lol/camara/presentacion/detener")
def detener_presentacion() -> dict:
    return replay.detener_orbita()


@app.post("/api/lol/camara/restaurar")
def restaurar_camara() -> dict:
    """Quita secuencias viejas y devuelve la cámara al directo (desatasco)."""
    return replay.restaurar_camara()


@app.get("/api/lol/camara")
def leer_camara() -> dict:
    """Cámara actual del cliente (para calibrar la fuente a mano)."""
    return replay.camara_estado()


class MoverCamara(BaseModel):
    x: float | None = None
    z: float | None = None
    altura: float | None = None
    pitch: float | None = None
    yaw: float | None = None
    modo: str | None = None


@app.post("/api/lol/camara")
def mover_camara(accion: MoverCamara) -> dict:
    return replay.camara_mover(accion.x, accion.z, accion.altura, accion.pitch, accion.yaw, accion.modo)


class OutputAction(BaseModel):
    active: bool


class ObsConnection(BaseModel):
    password: str


class StudioModeAction(BaseModel):
    enabled: bool


T = TypeVar("T")


def run_obs(operation: Callable[[], T]) -> T:
    try:
        return operation()
    except ObsNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        detalle = f"{type(exc).__name__}: {exc}".strip()
        if "failed to identify" in detalle:
            raise HTTPException(
                status_code=502,
                detail=(
                    "OBS rechazó la contraseña. Cópiala de nuevo en OBS: "
                    "Herramientas → Ajustes del servidor WebSocket → Mostrar información de conexión. "
                    "Si desactivaste la autenticación allí, deja el campo vacío y pulsa Conectar."
                ),
            ) from exc
        if "authentication enabled but no password" in detalle:
            raise HTTPException(
                status_code=502,
                detail=(
                    "OBS pide contraseña. Escríbela en el campo, o desactiva «Activar autenticación» "
                    "en Herramientas → Ajustes del servidor WebSocket y conecta con el campo vacío."
                ),
            ) from exc
        if detalle.endswith(":"):
            detalle = f"{type(exc).__name__} sin mensaje (revisa la terminal de la API y el log de OBS)"
        raise HTTPException(status_code=502, detail=f"OBS no respondió a la operación ({detalle})") from exc


@app.post("/api/obs/connection")
def connect_obs(connection: ObsConnection) -> dict:
    # Si OBS tiene la autenticación desactivada, la contraseña puede ir vacía.
    run_obs(lambda: connect_to_obs(connection.password))
    return get_state()


@app.delete("/api/obs/connection")
def forget_obs() -> dict:
    run_obs(forget_saved_password)
    return get_state()


@app.post("/api/obs/scenes/{name}/activate")
def switch_scene(name: str) -> dict:
    run_obs(lambda: activate_scene(name))
    return get_state()


@app.post("/api/obs/preview-scenes/{name}")
def preview_scene(name: str) -> dict:
    """Pone una escena en previa (activa el modo estudio si estaba apagado)."""
    run_obs(lambda: set_preview_scene(name))
    return get_state()


@app.post("/api/obs/studio-mode")
def studio_mode(action: StudioModeAction) -> dict:
    run_obs(lambda: set_studio_mode(action.enabled))
    return get_state()


# ── Transición global de OBS ────────────────────────────────────────────────
# La transición de escenas la aplica OBS con la transición que esté activa:
# Desvanecimiento (animada, con duración cómoda) o Corte (seca). El panel la
# elige con el interruptor «Transición».

class TransicionModo(BaseModel):
    animada: bool = True
    duracionMs: int = 550


@app.post("/api/obs/transicion-modo")
def transicion_modo(accion: TransicionModo) -> dict:
    """Activa el Desvanecimiento (animada) o el Corte como transición global."""
    return run_obs(lambda: configurar_transicion(accion.animada, accion.duracionMs))


@app.post("/api/obs/transition")
def transition() -> dict:
    """Transición a la escena en previa (modo estudio) con la transición activa."""
    run_obs(trigger_transition)
    return get_state()


@app.post("/api/obs/transicion/{name}")
def transicion_a_scene(name: str) -> dict:
    """Manda una escena a programa con la transición activa (con efecto)."""
    run_obs(lambda: transicionar_a(name))
    return get_state()


@app.post("/api/obs/corte/{name}")
def corte_a(name: str) -> dict:
    """Manda una escena a programa con un corte seco (sin transición)."""
    run_obs(lambda: switch_to_scene(name))
    return get_state()


@app.post("/api/obs/camaras/revisar")
def revisar_camaras_obs() -> dict:
    """Reencuadra cámaras de mesa/casters. Única vía que mueve fuentes al consultar.

    Consultar ``/api/obs/state`` ya no recoloca cámaras. Esta acción es
    explícita y devuelve el estado junto con el resultado del reencuadre.
    """
    resultado = run_obs(revisar_camaras)
    return {**get_state(), "revision": resultado}


@app.get("/api/obs/program-preview")
def program_preview() -> dict[str, str]:
    return {"image": run_obs(get_program_preview)}


@app.get("/api/obs/studio-previews")
def studio_previews() -> dict:
    return run_obs(get_studio_previews)


@app.get("/api/obs/video")
def obs_video(vista: str = Query("programa", pattern="^(programa|previa)$")) -> StreamingResponse:
    """Vista previa como video: MJPEG continuo del programa o de la previa."""
    return StreamingResponse(
        mjpeg_stream(vista),
        media_type="multipart/x-mixed-replace; boundary=foxframe",
        headers={"Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache"},
    )


@app.get("/api/obs/video/estado")
def obs_video_estado() -> dict:
    return video_estado()


@app.post("/api/obs/stream")
def stream(action: OutputAction) -> dict:
    run_obs(lambda: set_stream(action.active))
    return get_state()


@app.post("/api/obs/record")
def record(action: OutputAction) -> dict:
    run_obs(lambda: set_record(action.active))
    return get_state()


@app.post("/api/obs/draft-scene")
def create_draft_scene() -> dict:
    scene = run_obs(provision_draft_scene)
    return {"provisioned": scene, "obs": get_state()}


@app.post("/api/obs/analysis-scene")
def create_analysis_scene() -> dict:
    scene = run_obs(provision_analysis_scene)
    return {"provisioned": scene, "obs": get_state()}


@app.post("/api/obs/mesa-scene")
def create_mesa_scene() -> dict:
    """Crea o actualiza solo la escena de la mesa de análisis en OBS."""
    scene = run_obs(provision_mesa_scene)
    return {"provisioned": scene, "obs": get_state()}


@app.post("/api/obs/casters-scene")
def create_casters_scene() -> dict:
    """Crea o actualiza la escena de casters (solo cámaras) en OBS."""
    scene = run_obs(provision_casters_scene)
    return {"provisioned": scene, "obs": get_state()}


@app.post("/api/obs/base-scenes")
def create_base_scenes() -> dict:
    scenes = run_obs(provision_base_scenes)
    return {"provisioned": scenes, "obs": get_state()}


@app.post("/api/obs/gameplay-scene")
def refresh_gameplay_scene() -> dict:
    """Sincroniza solo el Browser Source del HUD y su escena en OBS."""
    scene = run_obs(provision_gameplay_scene)
    return {"provisioned": scene, "obs": get_state()}


# ── Paneles operativos de la Cabina (Browser Source en la escena de control) ─
# Cada panel de la sección Pantallas se abre por su URL y se opera dentro de
# OBS como Browser Source. La provisión nunca toca programa ni previa.


class PanelAccion(BaseModel):
    """URL absoluta con la que el operador abrió el panel (opcional)."""

    url: str = ""


class PanelesAccion(BaseModel):
    """Base para crear el set completo de paneles (opcional)."""

    urlBase: str = ""


@app.get("/api/obs/paneles")
def leer_paneles() -> dict:
    """Catálogo de paneles y si cada fuente ya está en la escena de control."""
    return estado_paneles()


@app.post("/api/obs/paneles")
def crear_paneles(accion: PanelesAccion) -> dict:
    """Crea o actualiza todas las fuentes de panel de una vez."""
    provision = run_obs(lambda: provision_paneles(accion.urlBase or None))
    return {"provisioned": provision, "obs": get_state()}


@app.post("/api/obs/paneles/{slug}")
def crear_panel(slug: str, accion: PanelAccion) -> dict:
    """Crea o actualiza la fuente de un panel sin tocar programa ni previa."""
    provision = run_obs(lambda: provision_panel(slug, accion.url or None))
    return {"provisioned": provision, "obs": get_state()}


@app.websocket("/ws")
async def websocket_status(websocket: WebSocket) -> None:
    await websocket.accept()
    await websocket.send_json({"type": "ready"})
    try:
        while True:
            message = await websocket.receive_text()
            if message == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass


# Base-skin GLBs are prepared separately from broadcast actions.
@app.get('/api/champions3d/{champion}')
def champion_3d_status(champion: str) -> dict:
    from . import champions3d
    try:
        return champions3d.status(champion)
    except ValueError:
        raise HTTPException(status_code=400, detail='Invalid champion identifier')


@app.post('/api/champions3d/{champion}/prepare')
def champion_3d_prepare(champion: str) -> dict:
    from . import champions3d
    try:
        return champions3d.request(champion)
    except ValueError:
        raise HTTPException(status_code=400, detail='Invalid champion identifier')


@app.get('/api/champions3d/{champion}/death')
def champion_death_status(champion: str) -> dict:
    from . import champions3d
    try:
        return champions3d.status(champion, 'death')
    except ValueError:
        raise HTTPException(status_code=400, detail='Invalid champion identifier')


@app.post('/api/champions3d/{champion}/death/prepare')
def champion_death_prepare(champion: str) -> dict:
    from . import champions3d
    try:
        return champions3d.request(champion, 'death')
    except ValueError:
        raise HTTPException(status_code=400, detail='Invalid champion identifier')


# Production serves the compiled panel from the same origin as API/overlays.
# Keep this last so API, WebSocket and existing assets retain their routes.
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if os.environ.get("FOX_SERVE_FRONTEND") == "1":
    if not (FRONTEND_DIST / "index.html").is_file():
        raise RuntimeError("Compila frontend antes de iniciar producción.")

    @app.get("/paneles")
    @app.get("/paneles/{slug}")
    def paneles_spa(slug: str | None = None) -> FileResponse:
        """Deep links de la SPA de paneles: sirve index.html, no un 404."""
        return FileResponse(FRONTEND_DIST / "index.html")

    def seccion_spa() -> FileResponse:
        """Deep links de la consola (rutas con historial): sirve la SPA."""
        return FileResponse(FRONTEND_DIST / "index.html")

    for _ruta in ("/cabina", "/equipos", "/enfrentamiento", "/jugadores", "/apis", "/pantallas", "/torneo", "/config", "/escaleta", "/preflight", "/conexiones", "/escenas", "/sistema/estados"):
        app.add_api_route(_ruta, seccion_spa, methods=["GET"], include_in_schema=False)

    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="control-panel")
