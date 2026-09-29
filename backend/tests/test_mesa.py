import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import mesa


class StatsTest(unittest.TestCase):
    def test_manual_respeta_solo_filas_con_nombre(self):
        stats = mesa._stats_manual({"statsManual": [
            {"nombre": "Visión", "valor": 68},
            {"nombre": "   ", "valor": 50},
            {"nombre": "Oro", "valor": 120},
        ]})

        self.assertEqual(stats, [
            {"nombre": "Visión", "valor": 68, "comparativa": False},
            {"nombre": "Oro", "valor": 100, "comparativa": False},
        ])

    def test_live_calcula_barras_comparativas(self):
        partida = {
            "active": True,
            "teams": {
                "blue": {
                    "kills": 14,
                    "objectives": {"dragons": ["Fire", "Water"], "barons": 1, "towers": 3, "inhibs": 0},
                    "players": [{"itemsValue": 40000, "wards": 40}, {"itemsValue": 10000, "wards": 20}],
                },
                "red": {
                    "kills": 9,
                    "objectives": {"dragons": ["Air"], "barons": 0, "towers": 2, "inhibs": 0},
                    "players": [{"itemsValue": 30000, "wards": 30}, {"itemsValue": 10000, "wards": 10}],
                },
            },
        }

        with patch.object(mesa.lol, "live_game", return_value=partida):
            stats = mesa._stats_live()

        self.assertEqual([s["nombre"] for s in stats], ["Ventaja de oro", "Objetivos", "Visión", "Eliminaciones"])
        self.assertEqual(stats[0]["azul"], 56)  # 50k contra 40k
        self.assertEqual(stats[0]["azul"] + stats[0]["rojo"], 100)
        self.assertEqual(stats[3]["detalle"], "14 – 9")
        self.assertEqual(stats[3]["lado"], "azul")

    def test_live_sin_partida_no_inventa_barras(self):
        with patch.object(mesa.lol, "live_game", return_value={"active": False}):
            self.assertEqual(mesa._stats_live(), [])

    def test_previa_usa_promedios_de_los_diez(self):
        tablero = {
            "resumen": {"favoritoPct": 57, "carrilesAzul": 3, "carrilesRojo": 2},
            "carriles": [
                {"azul": {"ejes": {"forma": 60, "maestria": 40}}, "rojo": {"ejes": {"forma": 50, "maestria": 80}}},
                {"azul": {"ejes": {"forma": 80, "maestria": 60}}, "rojo": {"ejes": {"forma": 70, "maestria": 20}}},
            ],
        }

        with patch.object(mesa.bd_analisis, "actual", return_value=tablero):
            stats = mesa._stats_previa()

        self.assertEqual([s["nombre"] for s in stats], ["Favorito", "Carriles", "Forma reciente", "Maestría"])
        self.assertEqual(stats[0]["azul"], 57)
        self.assertEqual(stats[1]["azul"], 60)
        self.assertEqual(stats[2]["azul"], 70)
        self.assertEqual(stats[3]["azul"], 50)


class DatosTest(unittest.TestCase):
    def test_auto_cae_a_las_barras_manuales(self):
        config = {
            "tema": "Rotaciones",
            "mascara": "circulo",
            "statsModo": "auto",
            "statsManual": [{"nombre": "Oro", "valor": 44}],
            "analistas": [],
        }
        with patch.object(mesa, "leer", return_value=config), \
                patch.object(mesa.lol, "live_game", return_value={"active": False}), \
                patch.object(mesa.bd_analisis, "actual", return_value=None):
            datos = mesa.datos()

        self.assertEqual(datos["fuente"], "manual")
        self.assertEqual(datos["stats"][0]["nombre"], "Oro")
        self.assertTrue(datos["aviso"])

    def test_demo_estrena_analistas_y_barras(self):
        with patch.object(mesa, "leer", return_value={
            "tema": "Rotaciones",
            "mascara": "circulo",
            "statsModo": "auto",
            "statsManual": [],
            "analistas": [{"nombre": "Analista 1", "rol": "Invitado", "foto": ""}],
        }):
            datos = mesa.datos(demo=True)

        self.assertEqual(datos["fuente"], "demo")
        self.assertEqual(len(datos["stats"]), 4)
        self.assertEqual(datos["config"]["analistas"][0]["nombre"], "Mariana Ríos")
        self.assertTrue(datos["camaras"]["activo"])
        self.assertEqual(len(datos["camaras"]["tiles"]), 2)  # Diego y Sofía comparten cámara
        self.assertTrue(datos["camaras"]["demo"])

    def test_demo_uno_muestra_un_solo_analista(self):
        with patch.object(mesa, "leer", return_value={
            "tema": "Rotaciones",
            "mascara": "circulo",
            "statsModo": "auto",
            "statsManual": [],
            "analistas": [{"nombre": "Analista 1", "rol": "Invitado", "foto": ""}],
        }):
            datos = mesa.datos(demo=True, uno=True)

        self.assertEqual(len(datos["config"]["analistas"]), 1)
        self.assertEqual(len(datos["camaras"]["tiles"]), 1)
        self.assertEqual(datos["camaras"]["tiles"][0]["h"], 360)


class CamarasTest(unittest.TestCase):
    def test_layout_ocupa_35_y_agrupa_camaras(self):
        config = {
            "camPct": 35,
            "analistas": [
                {"nombre": "Ana", "rol": "Caster", "foto": "", "camara": "Cam 1"},
                {"nombre": "Luis", "rol": "Coach", "foto": "", "camara": "Cam 2"},
                {"nombre": "Sofía", "rol": "Analista", "foto": "", "camara": "Cam 2"},
                {"nombre": "Paz", "rol": "Invitado", "foto": "", "camara": ""},
            ],
        }

        layout = mesa.layout_camaras(config)

        self.assertTrue(layout["activo"])
        self.assertEqual(layout["zona"], {"x": 1248, "y": 0, "w": 672, "h": 1080, "pct": 35})
        self.assertEqual(len(layout["tiles"]), 3)  # dos cámaras + una foto
        self.assertEqual([a["nombre"] for a in layout["tiles"][1]["analistas"]], ["Luis", "Sofía"])
        self.assertTrue(layout["tiles"][1]["compartida"])
        self.assertEqual(layout["tiles"][2]["camara"], "")
        for tile in layout["tiles"]:
            with self.subTest(tile=tile["camara"] or "foto"):
                self.assertGreaterEqual(tile["x"], layout["zona"]["x"])
                self.assertLessEqual(tile["x"] + tile["w"], 1920)
                self.assertGreaterEqual(tile["y"], 0)
                self.assertLessEqual(tile["y"] + tile["h"], 1080)

    def test_layout_sin_camaras_no_activa(self):
        layout = mesa.layout_camaras({"analistas": [{"nombre": "Ana", "camara": ""}]})

        self.assertFalse(layout["activo"])
        self.assertEqual(len(layout["tiles"]), 1)

    def test_un_solo_analista_con_camara_usa_recuadro_apaisado(self):
        layout = mesa.layout_camaras({
            "camPct": 35,
            "analistas": [{"nombre": "Ana", "rol": "Caster", "foto": "", "camara": "Cam 1"}],
        })

        self.assertTrue(layout["activo"])
        self.assertEqual(len(layout["tiles"]), 1)
        tile = layout["tiles"][0]
        self.assertEqual((tile["x"], tile["y"], tile["w"], tile["h"]), (1264, 360, 640, 360))  # 16:9 centrado
        self.assertFalse(tile["compartida"])

    def test_un_solo_analista_sin_camara_conserva_la_tarjeta_alta(self):
        layout = mesa.layout_camaras({"analistas": [{"nombre": "Ana", "camara": ""}]})

        self.assertFalse(layout["activo"])
        self.assertEqual(layout["tiles"][0]["h"], 1032)

    def test_pct_se_limita_al_rango(self):
        self.assertEqual(mesa.layout_camaras({"camPct": 80, "analistas": []})["pct"], 45)
        self.assertEqual(mesa.layout_camaras({"camPct": 5, "analistas": []})["pct"], 25)


class CastersTest(unittest.TestCase):
    def test_dos_casters_van_en_una_fila_16_9(self):
        layout = mesa.layout_casters({
            "analistas": [
                {"nombre": "Ana", "rol": "Caster", "foto": "", "camara": "Cam 1"},
                {"nombre": "Luis", "rol": "Coach", "foto": "", "camara": "Cam 2"},
            ],
        })

        self.assertTrue(layout["activo"])
        self.assertEqual(len(layout["tiles"]), 2)
        primero, segundo = layout["tiles"]
        self.assertEqual((primero["x"], primero["y"], primero["w"], primero["h"]), (48, 274, 896, 504))
        self.assertEqual(segundo["x"] - (primero["x"] + primero["w"]), 32)  # hueco entre celdas
        self.assertAlmostEqual(primero["w"] / primero["h"], 16 / 9, places=2)

    def test_cuatro_casters_en_dos_por_dos(self):
        layout = mesa.layout_casters({
            "analistas": [
                {"nombre": f"Caster {i}", "rol": "Caster", "foto": "", "camara": f"Cam {i}"}
                for i in range(4)
            ],
        })

        tiles = layout["tiles"]
        self.assertEqual(len(tiles), 4)
        self.assertEqual(tiles[0]["y"], tiles[1]["y"])
        self.assertLess(tiles[0]["y"], tiles[2]["y"])
        for tile in tiles:
            with self.subTest(camara=tile["camara"]):
                self.assertGreaterEqual(tile["x"], 0)
                self.assertLessEqual(tile["x"] + tile["w"], 1920)
                self.assertLessEqual(tile["y"] + tile["h"] + tile["barra"], 1080)

    def test_compartir_camara_junta_casters(self):
        layout = mesa.layout_casters({
            "analistas": [
                {"nombre": "Ana", "rol": "Caster", "foto": "", "camara": "Cam 1"},
                {"nombre": "Luis", "rol": "Coach", "foto": "", "camara": "Cam 1"},
            ],
        })

        self.assertEqual(len(layout["tiles"]), 1)
        self.assertTrue(layout["tiles"][0]["compartida"])
        self.assertEqual(len(layout["tiles"][0]["analistas"]), 2)


class ConfigTest(unittest.TestCase):
    def test_guardar_recorta_y_normaliza(self):
        with tempfile.TemporaryDirectory() as temp:
            ruta = Path(temp) / "mesa.json"
            with patch.object(mesa, "MESA_PATH", ruta):
                resultado = mesa.guardar({
                    "tema": "  Rotaciones y río  ",
                    "mascara": "hex",
                    "statsModo": "manual",
                    "camPct": 99,
                    "analistas": [{"nombre": f"Analista {i}", "rol": "Caster", "foto": "", "camara": "Cam 1"} for i in range(7)],
                    "statsManual": [{"nombre": f"Barra {i}", "valor": 150} for i in range(6)],
                })
                config = mesa.leer()

        self.assertTrue(resultado["ok"])
        self.assertEqual(config["tema"], "Rotaciones y río")
        self.assertEqual(config["mascara"], "hex")
        self.assertEqual(config["statsModo"], "manual")
        self.assertEqual(config["camPct"], 45)
        self.assertEqual(len(config["analistas"]), 6)
        self.assertEqual(config["analistas"][0]["camara"], "Cam 1")
        self.assertEqual(len(config["statsManual"]), 4)
        self.assertEqual(config["statsManual"][0]["valor"], 100)

    def test_sin_archivo_usa_los_valores_por_defecto(self):
        with tempfile.TemporaryDirectory() as temp:
            with patch.object(mesa, "MESA_PATH", Path(temp) / "no-existe.json"):
                config = mesa.leer()

        self.assertEqual(config["tema"], mesa.TEMA_POR_DEFECTO)
        self.assertEqual(config["mascara"], "circulo")
        self.assertEqual(config["statsModo"], "auto")
        self.assertEqual(config["statsManual"], [])
        self.assertEqual(len(config["analistas"]), len(mesa.ANALISTAS_POR_DEFECTO))


if __name__ == "__main__":
    unittest.main()
