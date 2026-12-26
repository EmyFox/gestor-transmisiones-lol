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

    def test_objective_respawns_and_soul_use_real_event_times(self):
        events = [{'EventName': 'DragonKill', 'EventTime': t, 'KillerName': 'Blue', 'DragonType': 'Fire'} for t in (360, 680, 1000, 1320)]
        events += [{'EventName': 'BaronKill', 'EventTime': 1450, 'KillerName': 'Red'}]
        result = lol._objetivos(list(reversed(events)), {'blue': 'blue', 'red': 'red'})
        self.assertEqual(len(result['blue']['dragons']), 4)
        self.assertEqual(result['red']['barons'], 1)
        self.assertEqual(result['timers'], {'dragon': 1680, 'baron': 1810, 'dragonType': 'Elder'})
        events.append({'EventName': 'DragonKill', 'EventTime': 1700, 'KillerName': 'Red', 'DragonType': 'Elder'})
        self.assertEqual(lol._objetivos(events, {'blue': 'blue', 'red': 'red'})['timers']['dragon'], 2060)
        before_soul = lol._objetivos(events[:2], {'blue': 'blue'})
        self.assertEqual(before_soul['timers']['dragon'], 980)
        self.assertEqual(before_soul['timers']['dragonType'], 'Dragon')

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


class PlayerTelemetryTest(unittest.TestCase):
    def test_missing_stats_stay_unknown_and_zero_is_preserved(self):
        unknown = lol._normalize_player({})
        self.assertIsNone(unknown['health'])
        self.assertIsNone(unknown['resource'])
        zero = lol._normalize_player({'championStats': {'currentHealth': 0, 'maxHealth': 1800,
                                                       'resourceValue': 0, 'resourceMax': 500}})
        self.assertEqual(zero['health'], 0)
        self.assertEqual(zero['maxHealth'], 1800)
        self.assertEqual(zero['resource'], 0)

    def test_active_player_stats_only_attach_to_matching_player(self):
        raw = {'allPlayers': [{'summonerName': 'Blue', 'team': 'ORDER'},
                              {'summonerName': 'Red', 'team': 'CHAOS'}],
               'activePlayer': {'summonerName': 'Red', 'championStats': {
                   'currentHealth': 800, 'maxHealth': 1600, 'resourceValue': 200, 'resourceMax': 400}},
               'gameData': {'gameTime': 12}, 'events': {'Events': []}}
        with patch.object(lol, '_get_json', return_value=raw), \
             patch.object(lol, 'ddragon_version', return_value=None), \
             patch.object(lol, '_item_values', return_value={}), \
             patch.dict(lol._cache, {'at': 0, 'data': None}):
            result = lol.live_game(forzar=True)
        self.assertIsNone(result['teams']['blue']['players'][0]['health'])
        self.assertEqual(result['teams']['red']['players'][0]['health'], 800)
        raw['activePlayer']['summonerName'] = 'Unmatched'
        with patch.object(lol, '_get_json', return_value=raw), \
             patch.object(lol, 'ddragon_version', return_value=None), \
             patch.object(lol, '_item_values', return_value={}), \
             patch.dict(lol._cache, {'at': 0, 'data': None}):
            result = lol.live_game(forzar=True)
        self.assertIsNone(result['teams']['red']['players'][0]['health'])


if __name__ == "__main__":
    unittest.main()
