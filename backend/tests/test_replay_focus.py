import unittest
from unittest.mock import patch

from app import replay


class ReplayFocusTest(unittest.TestCase):
    def test_rejects_post_echo_then_accepts_canonical_champion_selection(self):
        state = {'selectionName': '', 'cameraAttached': True}
        posted = []
        def request(path, data=None, timeout=3):
            if data:
                posted.append(data['selectionName'])
                state['selectionName'] = data['selectionName']
            return dict(state)
        def tick(seconds):
            if seconds == 1.1:
                state['selectionName'] = 'Ana' if posted[-1] == 'Diana' else ''
        with (patch.object(replay, '_peticion', side_effect=request),
              patch.object(replay.time, 'sleep', side_effect=tick)):
            self.assertEqual(replay._fijar_asesino(('Ana', 'Diana')), 'Ana')
        self.assertEqual(posted, ['Ana', 'Diana'])

    def test_usa_campeon_si_el_nombre_del_jugador_no_fija_la_camara(self):
        estado = {"selectionName": "", "cameraAttached": False}
        pedidos = []

        def pedir(ruta, datos=None, timeout=3):
            if datos is not None:
                pedidos.append(datos["selectionName"])
                if datos["selectionName"] == "Diana":
                    estado.update(selectionName="Diana", cameraAttached=True)
            return dict(estado)

        with patch.object(replay, "_peticion", side_effect=pedir):
            elegido = replay._fijar_asesino(("DinoZuko", "Diana", "Diana"))
        self.assertEqual(elegido, "Diana")
        self.assertEqual(pedidos, ["DinoZuko", "Diana"])

    def test_normal_vigila_al_asesino_durante_toda_la_jugada(self):
        camara_previa = {"cameraMode": "top", "cameraAttached": False, "fieldOfView": 40}
        replay._cancelar.clear()
        with (patch.object(replay, "_peticion", return_value={}),
              patch.object(replay, "estado_cliente", return_value={"time": 120, "seeking": False}),
              patch.object(replay, "_rampa_fov"),
              patch.object(replay, "_fijar_asesino", return_value="DinoZuko"),
              patch.object(replay, "_esperar_con_camara", return_value=True) as vigilar,
              patch.object(replay, "_esperar", return_value=True),
              patch.object(replay.time, "sleep"),
              patch.object(replay, "carga", return_value=0),
              patch.object(replay, "adelanto", return_value=0),
              patch.object(replay, "salida", return_value=0)):
            replay._secuencia(95, 5.5, 120, 40, nombres_asesino=("DinoZuko", "Diana"),
                             camara_previa=camara_previa)
        vigilar.assert_called_once_with(5.5, "DinoZuko", ("DinoZuko", "Diana"))

    def test_epica_desde_pausa_reserva_lento_breve_y_vuelve_al_mismo_tiempo(self):
        estado = {"activa": False, "orbitando": False}
        with (patch.object(replay, "_estado", estado),
              patch.object(replay, "disponible", return_value=True),
              patch.object(replay, "estado_cliente", return_value={
                  "time": 120, "length": 200, "paused": True, "speed": 1.0,
              }),
              patch.object(replay, "_peticion", return_value={"fieldOfView": 40}),
              patch.object(replay, "_interfaz_repeticion", return_value={}),
              patch.object(replay.threading, "Thread")):
            resultado = replay.repetir(100, "DinoZuko", "Diana", "Diana", epica=True)
        self.assertTrue(resultado["ok"])
        self.assertAlmostEqual(resultado["duracion"], 8.6, delta=0.1)
        self.assertEqual(estado["vuelta"], 120)
        self.assertEqual(resultado["camara_solicitada"], "DinoZuko")

    def test_epica_ralentiza_solo_alrededor_del_impacto_y_restaurar_camara(self):
        estado = {"time": 95.0, "speed": 1.0, "paused": False, "seeking": False}
        cambios = []
        render_cambios = []
        camara_previa = {
            "cameraMode": "top", "cameraAttached": False, "selectionName": "",
            "selectionOffset": {"x": 0, "y": 0, "z": 0}, "fieldOfView": 40,
        }

        def pedir(ruta, datos=None, timeout=3):
            if ruta == "/replay/playback" and datos is not None:
                if "speed" in datos:
                    cambios.append((round(estado["time"], 2), datos["speed"]))
                estado.update(datos)
            if ruta == "/replay/render" and datos is not None:
                render_cambios.append(datos)
            return {}

        def cliente():
            if not estado["paused"]:
                estado["time"] += estado["speed"] * 0.25
            return dict(estado)

        replay._cancelar.clear()
        with (patch.object(replay, "_peticion", side_effect=pedir),
              patch.object(replay, "estado_cliente", side_effect=cliente),
              patch.object(replay, "_rampa_fov"),
              patch.object(replay, "_fov"),
              patch.object(replay, "_programar_epica", return_value=False),
              patch.object(replay, "_fijar_asesino", return_value="Diana"),
              patch.object(replay, "_asegurar_asesino", return_value="Diana"),
              patch.object(replay, "_esperar", return_value=True),
              patch.object(replay.time, "sleep"),
              patch.object(replay, "carga", return_value=0),
              patch.object(replay, "adelanto", return_value=0),
              patch.object(replay, "salida", return_value=0)):
            replay._secuencia(
                95, 8.55, 120, 40, velocidad=0.5, zoom_epico=(33, 26),
                impacto=5 / 7.5, tiempo_evento=100, fin_juego=102.5,
                nombres_asesino=("DinoZuko", "Diana"), camara_previa=camara_previa,
                pausa_previa=True,
            )

        lentos = [(t, v) for t, v in cambios if v == 0.5]
        self.assertEqual(len(lentos), 1)
        self.assertGreaterEqual(lentos[0][0], 99.2)
        self.assertLess(lentos[0][0], 100)
        self.assertTrue(any(t >= 100.25 and v == 1.0 for t, v in cambios))
        self.assertAlmostEqual(estado["time"], 120, delta=0.3)
        self.assertTrue(estado["paused"])
        self.assertEqual(render_cambios[-1], camara_previa)

    def test_hud_replay_oculta_controles_y_restaura_valores_previos(self):
        render = {clave: True for clave in replay.INTERFAZ_CLAVES}
        render["interfaceQuests"] = None  # El cliente actual entrega null.
        cambios = []

        def pedir(ruta, datos=None, timeout=3):
            if datos is not None:
                cambios.append(dict(datos))
                render.update(datos)
            return dict(render)

        with patch.object(replay, "_peticion", side_effect=pedir):
            previo = replay._interfaz_repeticion(dict(render))
            self.assertFalse(render["interfaceTarget"])
            self.assertFalse(render["interfaceReplay"])
            self.assertFalse(render["interfaceTimeline"])
            self.assertFalse(render["interfaceMinimap"])
            self.assertTrue(render["interfaceAll"])
            replay._restaurar_interfaz_repeticion(previo)
        self.assertIsNone(render["interfaceQuests"])
        self.assertTrue(render["interfaceTarget"])
        self.assertNotIn("interfaceQuests", cambios[0])
        self.assertEqual(cambios[-1], previo)

    def test_epica_programa_velocidad_y_zoom_en_el_tiempo_de_la_kill(self):
        secuencia = {}
        pedidos = []

        def pedir(ruta, datos=None, timeout=3):
            self.assertEqual(ruta, "/replay/sequence")
            if datos is not None:
                secuencia.clear()
                secuencia.update(datos)
                pedidos.append(dict(datos))
            return dict(secuencia)

        with patch.object(replay, "_peticion", side_effect=pedir):
            self.assertTrue(replay._programar_epica(95, 100, 102.5, 0.5, (33, 26)))
            self.assertEqual([(x["time"], x["value"]) for x in secuencia["playbackSpeed"]],
                             [(95, 1.0), (99.15, 1.0), (99.2, 0.5),
                              (100.2, 0.5), (100.25, 1.0)])
            self.assertEqual(secuencia["fieldOfView"][2]["time"], 100)
            replay._limpiar_secuencia_replay()
        self.assertEqual(pedidos[-1], {})
        self.assertFalse(replay._estado["secuencia_replay"])


if __name__ == "__main__":
    unittest.main()
