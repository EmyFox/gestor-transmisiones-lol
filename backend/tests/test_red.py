import unittest
from unittest.mock import patch

from app import red


def adaptador(nombre, descripcion, tipo, ips, estado=red.IF_OPER_UP, velocidad=1_000_000_000):
    return {
        "nombre": nombre,
        "descripcion": descripcion,
        "tipo": tipo,
        "estado": estado,
        "velocidad": velocidad,
        "ips": ips,
    }


class TipoInterfazTest(unittest.TestCase):
    def test_detecta_wifi_por_tipo_y_por_nombre(self):
        self.assertEqual(red._tipo_interfaz("Wi-Fi 3", "TP-Link USB", red.IF_IEEE80211), "wifi")
        self.assertEqual(red._tipo_interfaz("Wi-Fi 2", "Intel AX201", 6), "wifi")

    def test_detecta_ethernet_real_y_no_bluetooth(self):
        self.assertEqual(red._tipo_interfaz("Ethernet", "Realtek PCIe GbE", red.IF_ETHERNET), "ethernet")
        self.assertEqual(red._tipo_interfaz("Conexión de red Bluetooth", "Bluetooth PAN", red.IF_ETHERNET), "otra")

    def test_detecta_vpn_para_no_confundirla_con_la_salida(self):
        self.assertEqual(red._tipo_interfaz("Tailscale", "Tailscale Tunnel", 53), "vpn")
        self.assertEqual(red._tipo_interfaz("wg0", "WireGuard", 6), "vpn")


class InterfazActivaTest(unittest.TestCase):
    def test_elige_la_interfaz_que_tiene_la_ip_de_salida(self):
        adaptadores = [
            adaptador("Tailscale", "Tailscale Tunnel", 53, ["100.101.1.1"]),
            adaptador("Wi-Fi 3", "TP-Link USB", red.IF_IEEE80211, ["10.0.225.2"], velocidad=173_000_000),
            adaptador("Ethernet", "Realtek PCIe GbE", 6, ["192.168.1.20"], estado=2),
        ]
        elegido = red._elegir_interfaz(adaptadores, "10.0.225.2")
        self.assertIsNotNone(elegido)
        self.assertEqual(elegido["nombre"], "Wi-Fi 3")

    def test_prefiere_una_interfaz_activa_y_sin_loopback(self):
        adaptadores = [
            adaptador("Loopback Pseudo-Interface 1", "Software Loopback Interface 1", 24, ["127.0.0.1"]),
            adaptador("Ethernet", "Realtek PCIe GbE", 6, ["10.0.0.5"], estado=2),
            adaptador("Wi-Fi 3", "TP-Link USB", red.IF_IEEE80211, ["10.0.0.6"]),
        ]
        self.assertEqual(red._elegir_interfaz(adaptadores, None)["nombre"], "Wi-Fi 3")

    def test_sin_adaptadores_devuelve_none(self):
        self.assertIsNone(red._elegir_interfaz(None, "10.0.0.5"))
        self.assertIsNone(red._elegir_interfaz([], "10.0.0.5"))
        self.assertIsNone(red._elegir_interfaz([adaptador("Ethernet", "Realtek", 6, [])], None))

    def test_resumen_traduce_velocidad_a_mbps(self):
        resumen = red._resumen_interfaz(adaptador("Ethernet", "Realtek PCIe GbE", 6, ["10.0.0.5"], velocidad=1_000_000_000))
        self.assertEqual(resumen["tipo"], "ethernet")
        self.assertEqual(resumen["velocidad_mbps"], 1000)
        self.assertIsNone(red._resumen_interfaz(None))


class EstadoTest(unittest.TestCase):
    def setUp(self):
        red.limpiar_cache()

    def tearDown(self):
        red.limpiar_cache()

    def test_sin_salida_reporta_internet_falso_pero_conserva_interfaz(self):
        with (
            patch.object(red, "_ip_local", return_value="10.0.0.5"),
            patch.object(red, "_medir_salida", return_value=None),
            patch.object(red, "_leer_adaptadores", return_value=[adaptador("Ethernet", "Realtek", 6, ["10.0.0.5"])]),
        ):
            estado = red.estado(forzar=True)
        self.assertFalse(estado["internet"])
        self.assertIsNone(estado["latencia_ms"])
        self.assertEqual(estado["interfaz"]["nombre"], "Ethernet")
        self.assertEqual(estado["ip_local"], "10.0.0.5")

    def test_redondea_latencia_y_marca_comprobado(self):
        with (
            patch.object(red, "_ip_local", return_value="10.0.0.5"),
            patch.object(red, "_medir_salida", return_value=23.6),
            patch.object(red, "_leer_adaptadores", return_value=[]),
        ):
            estado = red.estado(forzar=True)
        self.assertTrue(estado["internet"])
        self.assertEqual(estado["latencia_ms"], 24)
        self.assertIsNone(estado["interfaz"])
        self.assertIn("T", estado["comprobado"])

    def test_cache_evita_repetir_el_sondeo_y_forzar_lo_actualiza(self):
        with (
            patch.object(red, "_ip_local", return_value="10.0.0.5"),
            patch.object(red, "_medir_salida", return_value=12.0) as salida,
            patch.object(red, "_leer_adaptadores", return_value=[]),
        ):
            primera = red.estado()
            segunda = red.estado()
            self.assertEqual(salida.call_count, 1)
            self.assertIs(primera, segunda)
            red.estado(forzar=True)
            self.assertEqual(salida.call_count, 2)


if __name__ == "__main__":
    unittest.main()
