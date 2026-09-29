"""Equipos con plantilla: titulares por rol y suplentes.

Cada equipo guarda su plantilla como JSON con referencias a jugadores del
directorio (por id). Al listar, se devuelven los jugadores ya resueltos para que
el panel no tenga que cruzar datos. Un jugador puede pertenecer a varios
equipos: la pertenencia vive solo aquí.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, Column, func
from sqlmodel import Field, Session, SQLModel, select

from .database import engine
from . import jugadores as bd

ROLES = ("TOP", "JUN", "MID", "BOT", "SUP")


class Equipo(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(index=True)
    siglas: str = ""
    logo: str = ""
    color: str = ""
    region: str = ""
    entrenador: str = ""
    entrenadorFoto: str = ""
    # { "titulares": {ROL: jugadorId|null}, "suplentes": [jugadorId, ...] }
    roster: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    actualizado: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


def crear_tablas() -> None:
    SQLModel.metadata.create_all(engine)


def _id_valido(valor: Any) -> int | None:
    if isinstance(valor, bool):
        return None
    if isinstance(valor, (int, float)) and int(valor) > 0:
        return int(valor)
    return None


def _normalizar_roster(crudo: Any) -> dict[str, Any]:
    datos = crudo if isinstance(crudo, dict) else {}
    titulares_crudos = datos.get("titulares") if isinstance(datos.get("titulares"), dict) else {}
    titulares: dict[str, int | None] = {}
    for rol in ROLES:
        titulares[rol] = _id_valido(titulares_crudos.get(rol))
    suplentes_crudos = datos.get("suplentes") if isinstance(datos.get("suplentes"), list) else []
    suplentes: list[int] = []
    for valor in suplentes_crudos:
        jid = _id_valido(valor)
        if jid and jid not in suplentes:
            suplentes.append(jid)
    # Un jugador no puede ser titular y suplente a la vez.
    titulares_ids = {v for v in titulares.values() if v}
    suplentes = [s for s in suplentes if s not in titulares_ids]
    return {"titulares": titulares, "suplentes": suplentes}


def _resolver(ids: list[int]) -> dict[int, dict[str, Any]]:
    if not ids:
        return {}
    with Session(engine) as session:
        jugadores = session.exec(select(bd.Jugador).where(bd.Jugador.id.in_(ids))).all()
    return {j.id: bd._dict(j) for j in jugadores if j.id is not None}


def _vista(equipo: Equipo, roster: dict[str, Any], resueltos: dict[int, dict[str, Any]]) -> dict[str, Any]:
    titulares = {
        rol: (resueltos.get(jid) if jid else None)
        for rol, jid in roster["titulares"].items()
    }
    suplentes = [resueltos[jid] for jid in roster["suplentes"] if jid in resueltos]
    return {
        "id": equipo.id,
        "nombre": equipo.nombre,
        "siglas": equipo.siglas,
        "logo": equipo.logo,
        "color": equipo.color,
        "region": equipo.region,
        "entrenador": equipo.entrenador,
        "entrenadorFoto": equipo.entrenadorFoto,
        "roster": {"titulares": titulares, "suplentes": suplentes},
    }


def _todas_las_ids(equipos: list[Equipo]) -> list[int]:
    ids: set[int] = set()
    for equipo in equipos:
        roster = _normalizar_roster(equipo.roster)
        ids |= {v for v in roster["titulares"].values() if v}
        ids |= set(roster["suplentes"])
    return sorted(ids)


def listar() -> list[dict[str, Any]]:
    with Session(engine) as session:
        equipos = list(session.exec(select(Equipo).order_by(func.lower(Equipo.nombre))).all())
    resueltos = _resolver(_todas_las_ids(equipos))
    return [_vista(equipo, _normalizar_roster(equipo.roster), resueltos) for equipo in equipos]


def guardar(datos: dict[str, Any]) -> dict[str, Any]:
    nombre = " ".join(str(datos.get("nombre", "") or "").split()).strip()
    if not nombre:
        return {"ok": False, "motivo": "El nombre del equipo no puede estar vacío."}
    roster = _normalizar_roster(datos.get("roster"))
    with Session(engine) as session:
        equipo = None
        if datos.get("id"):
            equipo = session.get(Equipo, int(datos["id"]))
        if equipo is None:
            equipo = Equipo(nombre=nombre)
            session.add(equipo)
        equipo.nombre = nombre
        equipo.siglas = str(datos.get("siglas", "") or "").strip()[:8]
        equipo.logo = str(datos.get("logo", "") or "").strip()
        equipo.color = str(datos.get("color", "") or "").strip()
        equipo.region = str(datos.get("region", "") or "").strip()[:40]
        equipo.entrenador = str(datos.get("entrenador", "") or "").strip()[:40]
        equipo.entrenadorFoto = str(datos.get("entrenadorFoto", "") or "").strip()
        equipo.roster = roster
        equipo.actualizado = datetime.now(timezone.utc)
        session.commit()
        session.refresh(equipo)
    resueltos = _resolver(_todas_las_ids([equipo]))
    return {"ok": True, "equipo": _vista(equipo, roster, resueltos)}


def borrar(id_equipo: int) -> dict[str, Any]:
    with Session(engine) as session:
        equipo = session.get(Equipo, id_equipo)
        if equipo is None:
            return {"ok": False, "motivo": "Ese equipo no existe."}
        session.delete(equipo)
        session.commit()
    return {"ok": True}
