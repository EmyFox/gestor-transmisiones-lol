"""Estado de la red del equipo para el panel de operación.

Solo lectura: comprueba la salida a Internet y describe la interfaz que lleva
el tráfico (la que resuelve la ruta por defecto), sin cambiar nada del sistema.
En Windows usa la API IP Helper; en otros sistemas se limita a la IP de salida.
"""

from __future__ import annotations

import ctypes
import os
import socket
import threading
import time
from datetime import datetime, timezone
from typing import Any

TTL = 8.0
TIMEOUT = 1.0
DESTINOS = (("1.1.1.1", 443), ("8.8.8.8", 53), ("9.9.9.9", 53))

IF_ETHERNET = 6
IF_IEEE80211 = 71
IF_LOOPBACK = 24
IF_OPER_UP = 1

_candado = threading.Lock()
_cache: tuple[float, dict[str, Any]] | None = None


# ────────────────────────────── Adaptadores (Windows) ──────────────────────────────

class _SOCKET_ADDRESS(ctypes.Structure):
    _fields_ = [("lpSockaddr", ctypes.c_void_p), ("iSockaddrLength", ctypes.c_int)]


class _UNICAST(ctypes.Structure):
    pass


_UNICAST._fields_ = [
    ("Length", ctypes.c_ulong),
    ("Flags", ctypes.c_ulong),
    ("Next", ctypes.POINTER(_UNICAST)),
    ("Address", _SOCKET_ADDRESS),
]


class _ADAPTER(ctypes.Structure):
    pass


_ADAPTER._fields_ = [
    ("Length", ctypes.c_ulong),
    ("IfIndex", ctypes.c_ulong),
    ("Next", ctypes.POINTER(_ADAPTER)),
    ("AdapterName", ctypes.c_char_p),
    ("FirstUnicastAddress", ctypes.POINTER(_UNICAST)),
    ("FirstAnycastAddress", ctypes.c_void_p),
    ("FirstMulticastAddress", ctypes.c_void_p),
    ("FirstDnsServerAddress", ctypes.c_void_p),
    ("DnsSuffix", ctypes.c_wchar_p),
    ("Description", ctypes.c_wchar_p),
    ("FriendlyName", ctypes.c_wchar_p),
    ("PhysicalAddress", ctypes.c_ubyte * 8),
    ("PhysicalAddressLength", ctypes.c_ulong),
    ("Flags", ctypes.c_ulong),
    ("Mtu", ctypes.c_ulong),
    ("IfType", ctypes.c_ulong),
    ("OperStatus", ctypes.c_int),
    ("Ipv6IfIndex", ctypes.c_ulong),
    ("ZoneIndices", ctypes.c_ulong * 16),
    ("FirstPrefix", ctypes.c_void_p),
    ("TransmitLinkSpeed", ctypes.c_ulonglong),
    ("ReceiveLinkSpeed", ctypes.c_ulonglong),
]

_ERROR_BUFFER_OVERFLOW = 111


def _leer_adaptadores() -> list[dict[str, Any]] | None:
    """Adaptadores IPv4 del equipo, o None si la API no está disponible."""
    if os.name != "nt":
        return None
    try:
        tamano = ctypes.c_ulong(16_384)
        banderas = 0x0002 | 0x0004 | 0x0008  # sin anycast, multicast ni DNS
        for _ in range(3):
            buffer = ctypes.create_string_buffer(tamano.value)
            resultado = ctypes.windll.iphlpapi.GetAdaptersAddresses(  # type: ignore[attr-defined]
                0, banderas, None, buffer, ctypes.byref(tamano)
            )
            if resultado != _ERROR_BUFFER_OVERFLOW:
                break
        if resultado != 0:
            return None
        puntero = ctypes.cast(buffer, ctypes.POINTER(_ADAPTER))
        adaptadores: list[dict[str, Any]] = []
        while puntero:
            datos = puntero.contents
            direcciones: list[str] = []
            unica = datos.FirstUnicastAddress
            while unica:
                direccion = unica.contents.Address
                if direccion.lpSockaddr and direccion.iSockaddrLength >= 8:
                    crudo = ctypes.string_at(direccion.lpSockaddr, direccion.iSockaddrLength)
                    if crudo[0] == socket.AF_INET:
                        direcciones.append(".".join(str(byte) for byte in crudo[4:8]))
                unica = unica.contents.Next
            adaptadores.append(
                {
                    "nombre": datos.FriendlyName or "",
                    "descripcion": datos.Description or "",
                    "tipo": int(datos.IfType),
                    "estado": int(datos.OperStatus),
                    "velocidad": int(datos.ReceiveLinkSpeed),
                    "ips": direcciones,
                }
            )
            puntero = datos.Next
        return adaptadores
    except (AttributeError, OSError, ValueError):
        return None


def _tipo_interfaz(nombre: str, descripcion: str, iftype: int) -> str:
    texto = f"{nombre} {descripcion}".lower()
    if iftype == IF_IEEE80211 or any(clave in texto for clave in ("wi-fi", "wifi", "wireless", "802.11", "inalámbric", "inalambric")):
        return "wifi"
    if iftype in (53, 131) or any(clave in texto for clave in ("tailscale", "wireguard", "vpn", "tunnel", "túnel", "tunel")):
        return "vpn"
    if iftype == IF_ETHERNET and not any(clave in texto for clave in ("loopback", "bluetooth")):
        return "ethernet"
    return "otra"


def _elegir_interfaz(adaptadores: list[dict[str, Any]] | None, ip_local: str | None) -> dict[str, Any] | None:
    if not adaptadores:
        return None
    candidatos = [
        adaptador
        for adaptador in adaptadores
        if adaptador["tipo"] != IF_LOOPBACK
        and adaptador["ips"]
        and (ip_local is None or ip_local in adaptador["ips"])
    ]
    if not candidatos:
        return None
    candidatos.sort(key=lambda adaptador: (adaptador["estado"] != IF_OPER_UP, -adaptador["velocidad"]))
    return candidatos[0]


def _resumen_interfaz(adaptador: dict[str, Any] | None) -> dict[str, Any] | None:
    if not adaptador:
        return None
    velocidad = adaptador["velocidad"]
    return {
        "nombre": adaptador["nombre"],
        "tipo": _tipo_interfaz(adaptador["nombre"], adaptador["descripcion"], adaptador["tipo"]),
        "descripcion": adaptador["descripcion"],
        "velocidad_mbps": round(velocidad / 1_000_000) if velocidad else None,
    }


# ────────────────────────────── Sondeo de salida ──────────────────────────────

def _ip_local() -> str | None:
    """IP de origen que usaría la ruta por defecto (no envía paquetes)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sonda:
            sonda.settimeout(0.5)
            sonda.connect(("1.1.1.1", 443))
            return sonda.getsockname()[0]
    except OSError:
        return None


def _probar(destino: tuple[str, int]) -> float | None:
    inicio = time.perf_counter()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sonda:
            sonda.settimeout(TIMEOUT)
            sonda.connect(destino)
    except OSError:
        return None
    return (time.perf_counter() - inicio) * 1000


def _medir_salida() -> float | None:
    """Latencia del primer destino que responda; None si no hay salida."""
    resultados: list[float] = []
    candado = threading.Lock()

    def correr(destino: tuple[str, int]) -> None:
        valor = _probar(destino)
        if valor is not None:
            with candado:
                resultados.append(valor)

    hilos = [threading.Thread(target=correr, args=(destino,), daemon=True) for destino in DESTINOS]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(TIMEOUT + 0.4)
    return min(resultados) if resultados else None


def _medir() -> dict[str, Any]:
    ip_local = _ip_local()
    latencia = _medir_salida()
    interfaz = _resumen_interfaz(_elegir_interfaz(_leer_adaptadores(), ip_local))
    return {
        "internet": latencia is not None,
        "latencia_ms": round(latencia) if latencia is not None else None,
        "ip_local": ip_local,
        "interfaz": interfaz,
        "comprobado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def estado(forzar: bool = False) -> dict[str, Any]:
    """Foto del estado de red; cacheada unos segundos salvo que se fuerce."""
    global _cache
    with _candado:
        ahora = time.monotonic()
        if not forzar and _cache is not None and ahora - _cache[0] < TTL:
            return _cache[1]
        foto = _medir()
        _cache = (ahora, foto)
        return foto


def limpiar_cache() -> None:
    global _cache
    with _candado:
        _cache = None
