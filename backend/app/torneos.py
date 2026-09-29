"""Torneos de eliminación simple con cuadro derivado.

El cuadro NO se guarda: se guarda la siembra y los resultados, y la estructura
de rondas se calcula (función pura). Así marcar o cambiar un ganador avanza
solo y nunca quedan estados inconsistentes. Los byes se resuelven solos.
"""

from __future__ import annotations

import math
import random
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, Column, func
from sqlmodel import Field, Session, SQLModel, select

from .database import engine
from . import equipos as bd_equipos

TAMANOS = (4, 8, 16)


class Torneo(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(index=True)
    tamano: int = 8
    # Siembra: lista de ids de equipo, en orden de llave (1, 2, 3...).
    equipos: list[int] = Field(default_factory=list, sa_column=Column(JSON))
    # BO por ronda, de la primera a la final (p. ej. [1, 3, 5]).
    boPorRonda: list[int] = Field(default_factory=list, sa_column=Column(JSON))
    # { "idDeLlave": equipoIdGanador }
    resultados: dict[str, int] = Field(default_factory=dict, sa_column=Column(JSON))
    # Llave designada como enfrentamiento actual (o "").
    actual: str = ""
    actualizado: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


def crear_tablas() -> None:
    SQLModel.metadata.create_all(engine)


def _tamano(valor: Any) -> int:
    try:
        numero = int(valor)
    except Exception:
        numero = 8
    return numero if numero in TAMANOS else 8


def _bo_por_ronda(crudo: Any, rondas: int) -> list[int]:
    lista = crudo if isinstance(crudo, list) else []
    salida: list[int] = []
    for i in range(rondas):
        try:
            bo = int(lista[i])
        except Exception:
            bo = 1
        salida.append(max(1, min(9, bo)))
    return salida


def _siembra(crudo: Any, tamano: int) -> list[int]:
    lista: list[int] = []
    for valor in (crudo if isinstance(crudo, list) else []):
        if isinstance(valor, bool):
            continue
        if isinstance(valor, (int, float)) and int(valor) > 0 and int(valor) not in lista:
            lista.append(int(valor))
    return lista[:tamano]


def _orden_siembra(n: int) -> list[int]:
    """Orden clásico de llaves (1 vs n, 4 vs n-3…) en índices 0-based."""
    orden = [0]
    tamano = 1
    while tamano < max(1, n):
        tamano *= 2
        nuevo: list[int] = []
        for x in orden:
            nuevo.append(x)
            nuevo.append(tamano - 1 - x)
        orden = nuevo
    return orden


def _estructura(rondas: int) -> list[list[str]]:
    """Ids de llave por ronda: r0 = "r0m0"…, r1 = "r1m0"…"""
    return [[f"r{r}m{m}" for m in range(2 ** (rondas - 1 - r))] for r in range(rondas)]


def _nombre_ronda(rondas: int, indice: int) -> str:
    restantes = rondas - indice
    return {
        1: "Final",
        2: "Semifinal",
        3: "Cuartos",
        4: "Octavos",
        5: "Ronda de 32",
    }.get(restantes, f"Ronda {indice + 1}")


def _resolver_equipos(ids: list[int]) -> dict[int, dict[str, Any]]:
    if not ids:
        return {}
    equipos = {e["id"]: e for e in bd_equipos.listar()}
    return {jid: equipos[jid] for jid in ids if jid in equipos}


def cuadro(torneo: Torneo) -> dict[str, Any]:
    """Calcula el cuadro desde la siembra y los resultados."""
    tamano = _tamano(torneo.tamano)
    rondas = max(1, int(math.log2(tamano)))
    siembra = _siembra(torneo.equipos, tamano)
    orden = _orden_siembra(tamano)
    # Ranuras de la primera ronda en orden de llave.
    ranuras: list[int | None] = []
    for indice in orden:
        ranuras.append(siembra[indice] if indice < len(siembra) else None)

    resultados = torneo.resultados if isinstance(torneo.resultados, dict) else {}
    ids = _estructura(rondas)
    salida: list[dict[str, Any]] = []
    participantes: dict[str, int | None] = {}

    for r in range(rondas):
        partidos: list[dict[str, Any]] = []
        for m, llave in enumerate(ids[r]):
            if r == 0:
                a = ranuras[m * 2]
                b = ranuras[m * 2 + 1]
            else:
                a = participantes.get(ids[r - 1][m * 2])
                b = participantes.get(ids[r - 1][m * 2 + 1])
            # Bye: si solo hay un equipo, avanza sin jugar.
            ganador = None
            if a and not b:
                ganador = a
            elif b and not a:
                ganador = b
            elif a and b:
                marcado = resultados.get(llave)
                ganador = marcado if marcado in (a, b) else None
            participantes[llave] = ganador
            partidos.append({
                "id": llave,
                "ronda": r,
                "rondaNombre": _nombre_ronda(rondas, r),
                "bo": _bo_por_ronda(torneo.boPorRonda, rondas)[r],
                "a": a,
                "b": b,
                "ganador": ganador,
                "bye": bool((a and not b) or (b and not a)),
                "jugable": bool(a and b),
                "actual": llave == torneo.actual,
            })
        salida.append({"indice": r, "nombre": _nombre_ronda(rondas, r), "partidos": partidos})

    campeon = participantes.get(ids[-1][0]) if ids else None
    return {"rondas": salida, "campeon": campeon}


def _mapa_equipos(torneo: Torneo) -> dict[int, dict[str, Any]]:
    ids = set(_siembra(torneo.equipos, _tamano(torneo.tamano)))
    ids |= {v for v in (torneo.resultados or {}).values() if isinstance(v, int)}
    return _resolver_equipos(sorted(ids))


def _vista(torneo: Torneo) -> dict[str, Any]:
    equipos = _mapa_equipos(torneo)
    data = cuadro(torneo)

    def equipo(jid: Any) -> dict[str, Any] | None:
        if not isinstance(jid, int):
            return None
        e = equipos.get(jid)
        if not e:
            return {"id": jid, "nombre": "", "siglas": "", "logo": "", "color": ""}
        return {"id": e["id"], "nombre": e["nombre"], "siglas": e["siglas"], "logo": e["logo"], "color": e["color"]}

    rondas = []
    for ronda in data["rondas"]:
        rondas.append({
            "indice": ronda["indice"],
            "nombre": ronda["nombre"],
            "partidos": [{
                **{k: partido[k] for k in ("id", "bo", "bye", "jugable", "actual")},
                "a": equipo(partido["a"]),
                "b": equipo(partido["b"]),
                "ganador": partido["ganador"] if partido["ganador"] is None else (equipo(partido["ganador"]) or {}).get("id"),
            } for partido in ronda["partidos"]],
        })
    return {
        "id": torneo.id,
        "nombre": torneo.nombre,
        "tamano": _tamano(torneo.tamano),
        "equipos": [equipo(jid) for jid in _siembra(torneo.equipos, _tamano(torneo.tamano))],
        "boPorRonda": _bo_por_ronda(torneo.boPorRonda, max(1, int(math.log2(_tamano(torneo.tamano))))),
        "actual": torneo.actual,
        "campeon": equipo(data["campeon"]),
        "rondas": rondas,
    }


def listar() -> list[dict[str, Any]]:
    with Session(engine) as session:
        torneos = list(session.exec(select(Torneo).order_by(func.lower(Torneo.nombre))).all())
    return [_vista(t) for t in torneos]


def obtener(id_torneo: int) -> Torneo | None:
    with Session(engine) as session:
        return session.get(Torneo, id_torneo)


def guardar(datos: dict[str, Any]) -> dict[str, Any]:
    nombre = " ".join(str(datos.get("nombre", "") or "").split()).strip()
    if not nombre:
        return {"ok": False, "motivo": "El torneo necesita un nombre."}
    tamano = _tamano(datos.get("tamano"))
    rondas = max(1, int(math.log2(tamano)))
    with Session(engine) as session:
        torneo = session.get(Torneo, int(datos["id"])) if datos.get("id") else None
        if torneo is None:
            torneo = Torneo(nombre=nombre)
            session.add(torneo)
        torneo.nombre = nombre
        torneo.tamano = tamano
        torneo.equipos = _siembra(datos.get("equipos"), tamano)
        torneo.boPorRonda = _bo_por_ronda(datos.get("boPorRonda"), rondas)
        # Al cambiar siembra/tamaño los resultados viejos pueden no valer.
        torneo.resultados = {}
        torneo.actual = ""
        torneo.actualizado = datetime.now(timezone.utc)
        session.commit()
        session.refresh(torneo)
    return {"ok": True, "torneo": _vista(torneo)}


def borrar(id_torneo: int) -> dict[str, Any]:
    with Session(engine) as session:
        torneo = session.get(Torneo, id_torneo)
        if torneo is None:
            return {"ok": False, "motivo": "Ese torneo no existe."}
        session.delete(torneo)
        session.commit()
    return {"ok": True}


def resultado(id_torneo: int, llave: str, ganador: int | None) -> dict[str, Any]:
    with Session(engine) as session:
        torneo = session.get(Torneo, id_torneo)
        if torneo is None:
            return {"ok": False, "motivo": "Ese torneo no existe."}
        resultados = dict(torneo.resultados or {})
        if ganador:
            resultados[str(llave)] = int(ganador)
        else:
            resultados.pop(str(llave), None)
        torneo.resultados = resultados
        torneo.actualizado = datetime.now(timezone.utc)
        session.commit()
        session.refresh(torneo)
    return {"ok": True, "torneo": _vista(torneo)}


def designar(id_torneo: int, llave: str) -> dict[str, Any]:
    with Session(engine) as session:
        torneo = session.get(Torneo, id_torneo)
        if torneo is None:
            return {"ok": False, "motivo": "Ese torneo no existe."}
        torneo.actual = str(llave or "")
        torneo.actualizado = datetime.now(timezone.utc)
        session.commit()
        session.refresh(torneo)
    return {"ok": True, "torneo": _vista(torneo)}


def llave_actual(id_torneo: int) -> dict[str, Any] | None:
    torneo = obtener(id_torneo)
    if torneo is None or not torneo.actual:
        return None
    data = cuadro(torneo)
    for ronda in data["rondas"]:
        for partido in ronda["partidos"]:
            if partido["id"] == torneo.actual:
                equipos = _mapa_equipos(torneo)
                return {
                    **partido,
                    "torneoId": torneo.id,
                    "torneoNombre": torneo.nombre,
                    "rondaNombre": ronda["nombre"],
                    "a": equipos.get(partido["a"]) if partido["a"] else None,
                    "b": equipos.get(partido["b"]) if partido["b"] else None,
                    "ganador": equipos.get(partido["ganador"]) if partido["ganador"] else None,
                }
    return None


def sortear(id_torneo: int) -> dict[str, Any]:
    torneo = obtener(id_torneo)
    if torneo is None:
        return {"ok": False, "motivo": "Ese torneo no existe."}
    siembra = _siembra(torneo.equipos, _tamano(torneo.tamano))
    random.shuffle(siembra)
    return guardar({
        "id": torneo.id,
        "nombre": torneo.nombre,
        "tamano": torneo.tamano,
        "equipos": siembra,
        "boPorRonda": torneo.boPorRonda,
    })
