"""Base de datos de jugadores: nick, alias, nombre real y foto.

El nick es la clave natural: la sección Equipos y el overlay de gameplay
consultan aquí para autocompletar nombres y mostrar la foto del jugador.
Las imágenes se guardan como archivo en ``data/jugadores`` y se sirven en
``/jugadores-fotos/<archivo>``.
"""

from __future__ import annotations

import base64
import binascii
import re
import time
import unicodedata
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func
from sqlmodel import Field, Session, SQLModel, select

from .database import DATA_DIR, engine

FOTOS_DIR = DATA_DIR / "jugadores"
FOTOS_DIR.mkdir(parents=True, exist_ok=True)

# Tipos aceptados al subir una foto y tamaño máximo del archivo.
TIPOS_FOTO = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
MAX_FOTO_BYTES = 6 * 1024 * 1024


class Jugador(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    nick: str = Field(index=True)
    alias: str = ""
    nombre: str = ""
    foto: str = ""
    equipo: str = ""
    # Riot ID completo (Nick#TAG) para verificar la cuenta con la API de Riot.
    cuenta: str = ""
    # Rol principal (TOP/JUN/MID/BOT/SUP) y país para la ficha.
    rol: str = ""
    pais: str = ""
    actualizado: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


def crear_tablas() -> None:
    SQLModel.metadata.create_all(engine)
    _migrar()


def _migrar() -> None:
    """Añade columnas nuevas a bases ya creadas (SQLite no las agrega solo)."""
    with engine.begin() as conexion:
        columnas = {fila[1] for fila in conexion.exec_driver_sql("PRAGMA table_info(jugador)").fetchall()}
        if columnas and "cuenta" not in columnas:
            conexion.exec_driver_sql("ALTER TABLE jugador ADD COLUMN cuenta VARCHAR NOT NULL DEFAULT ''")
        if columnas and "rol" not in columnas:
            conexion.exec_driver_sql("ALTER TABLE jugador ADD COLUMN rol VARCHAR NOT NULL DEFAULT ''")
        if columnas and "pais" not in columnas:
            conexion.exec_driver_sql("ALTER TABLE jugador ADD COLUMN pais VARCHAR NOT NULL DEFAULT ''")


def _nick_limpio(nick: str) -> str:
    return " ".join(str(nick or "").split()).strip()


ROLES = ("TOP", "JUN", "MID", "BOT", "SUP")


def _rol_limpio(valor: Any) -> str:
    rol = str(valor or "").strip().upper()
    return rol if rol in ROLES else ""


def _slug(texto: str) -> str:
    base = unicodedata.normalize("NFKD", texto)
    base = "".join(c for c in base if not unicodedata.combining(c))
    base = re.sub(r"[^a-zA-Z0-9]+", "-", base).strip("-").lower()
    return base[:40] or "jugador"


def _dict(jugador: Jugador) -> dict[str, Any]:
    return {
        "id": jugador.id,
        "nick": jugador.nick,
        "alias": jugador.alias,
        "nombre": jugador.nombre,
        "foto": jugador.foto,
        "equipo": jugador.equipo,
        "cuenta": jugador.cuenta,
        "rol": jugador.rol,
        "pais": jugador.pais,
    }


def _buscar(session: Session, nick: str) -> Jugador | None:
    clave = _nick_limpio(nick).lower()
    if not clave:
        return None
    return session.exec(select(Jugador).where(func.lower(Jugador.nick) == clave)).first()


def listar(q: str = "") -> list[dict[str, Any]]:
    with Session(engine) as session:
        consulta = select(Jugador).order_by(func.lower(Jugador.nick))
        jugadores = session.exec(consulta).all()
    clave = _nick_limpio(q).lower()
    if clave:
        jugadores = [
            j for j in jugadores
            if clave in j.nick.lower() or clave in j.alias.lower() or clave in j.nombre.lower()
        ]
    return [_dict(j) for j in jugadores]


def guardar(datos: dict[str, Any]) -> dict[str, Any]:
    """Crea o actualiza por nick (sin distinguir mayúsculas)."""
    nick = _nick_limpio(datos.get("nick", ""))
    if not nick:
        return {"ok": False, "motivo": "El nick no puede estar vacío."}
    with Session(engine) as session:
        jugador = _buscar(session, nick)
        if jugador is None:
            jugador = Jugador(nick=nick)
            session.add(jugador)
        jugador.nick = nick
        jugador.alias = str(datos.get("alias", "") or "").strip()
        jugador.nombre = str(datos.get("nombre", "") or "").strip()
        jugador.foto = str(datos.get("foto", "") or "").strip()
        jugador.equipo = str(datos.get("equipo", "") or "").strip()
        jugador.cuenta = " ".join(str(datos.get("cuenta", "") or "").split()).strip()
        jugador.rol = _rol_limpio(datos.get("rol"))
        jugador.pais = str(datos.get("pais", "") or "").strip()
        jugador.actualizado = datetime.now(timezone.utc)
        session.commit()
        session.refresh(jugador)
        return {"ok": True, "jugador": _dict(jugador)}


def borrar(id_jugador: int) -> dict[str, Any]:
    with Session(engine) as session:
        jugador = session.get(Jugador, id_jugador)
        if jugador is None:
            return {"ok": False, "motivo": "Ese jugador no existe."}
        session.delete(jugador)
        session.commit()
    return {"ok": True}


def _decodificar_imagen(imagen: str) -> tuple[bytes, str] | None:
    """Acepta data URL o base64 pelón y devuelve (bytes, extensión)."""
    texto = str(imagen or "").strip()
    mime = ""
    if texto.startswith("data:"):
        cabecera, _, texto = texto[5:].partition(",")
        mime = cabecera.split(";")[0].strip().lower()
    try:
        contenido = base64.b64decode(texto, validate=True)
    except (binascii.Error, ValueError):
        return None
    if not contenido or len(contenido) > MAX_FOTO_BYTES:
        return None
    if mime and mime not in TIPOS_FOTO:
        return None
    extension = TIPOS_FOTO.get(mime) or _extension_por_firma(contenido)
    if extension is None:
        return None
    return contenido, extension


def _extension_por_firma(contenido: bytes) -> str | None:
    if contenido.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if contenido.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if contenido.startswith(b"GIF8"):
        return ".gif"
    if contenido[:4] == b"RIFF" and contenido[8:12] == b"WEBP":
        return ".webp"
    return None


def guardar_foto(nick: str, imagen: str) -> dict[str, Any]:
    """Guarda la imagen del jugador y devuelve la ruta pública."""
    decodificada = _decodificar_imagen(imagen)
    if decodificada is None:
        return {"ok": False, "motivo": "Imagen no válida: usa PNG, JPG, WEBP o GIF (máx. 6 MB)."}
    contenido, extension = decodificada
    archivo = f"{_slug(nick) or 'jugador'}-{int(time.time())}{extension}"
    (FOTOS_DIR / archivo).write_bytes(contenido)
    return {"ok": True, "foto": f"/jugadores-fotos/{archivo}"}
