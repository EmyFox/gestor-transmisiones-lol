import unittest
from unittest.mock import patch

from app import lol


class EventosPartidaTest(unittest.TestCase):
    def test_primera_sangre_usa_killer_name_si_falta_recipient(self):
        eventos = [{
            "EventID": 7,
            "EventName": "FirstBlood",
            "EventTime": 84.2,
            "KillerName": "Azul Top",
        }]
        jugadores = {
            "azul top": {"champion": "Aatrox", "championKey": "Aatrox", "lado": "blue"},
        }

        salida = lol._eventos_partida(eventos, {"azul top": "blue"}, jugadores)

        self.assertEqual(len(salida), 1)
        self.assertEqual(salida[0]["tipo"], "primera_sangre")
        self.assertEqual(salida[0]["lado"], "blue")
        self.assertEqual(salida[0]["asesino"], {
            "nombre": "Azul Top",
            "campeon": "Aatrox",
            "clave": "Aatrox",
            "lado": "blue",
        })

    def test_demo_respeta_tiempos_de_objetivos_y_reloj_actual(self):
        with patch.object(lol, "ddragon_version", return_value=None):
            datos = lol.demo_game()

        eventos = datos["eventos"]
        self.assertTrue(eventos)
        self.assertTrue(all(e["tiempo"] <= datos["gameTime"] for e in eventos))
        self.assertEqual(eventos, sorted(eventos, key=lambda e: e["tiempo"]))

        dragones = [e["tiempo"] for e in eventos if e["tipo"] == "dragon"]
        barones = [e["tiempo"] for e in eventos if e["tipo"] == "baron"]
        self.assertTrue(dragones)
        self.assertTrue(barones)
        self.assertGreaterEqual(dragones[0], lol.DRAGON_FIRST)
        self.assertGreaterEqual(barones[0], lol.BARON_FIRST)
        self.assertTrue(all(b - a >= lol.DRAGON_RESPAWN for a, b in zip(dragones, dragones[1:])))
        self.assertEqual(datos["timers"]["dragon"], dragones[-1] + lol.DRAGON_RESPAWN)
        self.assertEqual(datos["timers"]["baron"], barones[-1] + lol.BARON_RESPAWN)

    def test_demo_tiene_los_cinco_roles_en_ambos_equipos(self):
        with patch.object(lol, "ddragon_version", return_value=None):
            datos = lol.demo_game()

        roles = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"]
        self.assertEqual(datos["seguido"], "Anáhuac Jungla")
        for lado in ("blue", "red"):
            with self.subTest(lado=lado):
                self.assertEqual(
                    [jugador["position"] for jugador in datos["teams"][lado]["players"]],
                    roles,
                )


if __name__ == "__main__":
    unittest.main()
