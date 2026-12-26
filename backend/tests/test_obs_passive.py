"""CP-02: consultar el estado de OBS no debe escribir en OBS.

El reencuadre de cámaras era un efecto secundario de ``GET /api/obs/state``:
abrir el panel podía mover fuentes. Ahora solo ocurre en la acción explícita
``revisar_camaras``.
"""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app import obs as obs_mod

MUTADORES = ("set_", "trigger_", "create_", "remove_", "duplicate_", "open_", "reorder_")


class ClienteFalso:
    """Cliente OBS mínimo: registra cada método llamado."""

    def __init__(self) -> None:
        self.llamadas: list[str] = []

    def _record(self, nombre: str):
        self.llamadas.append(nombre)

    def get_version(self):
        self._record("get_version")
        return SimpleNamespace(obs_version="31.0.0")

    def get_scene_list(self):
        self._record("get_scene_list")
        return SimpleNamespace(
            scenes=[{"sceneName": "OBS FOX | Gameplay"}],
            current_program_scene_name="OBS FOX | Gameplay",
        )

    def get_stream_status(self):
        self._record("get_stream_status")
        return SimpleNamespace(output_active=False)

    def get_record_status(self):
        self._record("get_record_status")
        return SimpleNamespace(output_active=False)

    def get_studio_mode_enabled(self):
        self._record("get_studio_mode_enabled")
        return SimpleNamespace(studio_mode_enabled=True)

    def get_current_preview_scene(self):
        self._record("get_current_preview_scene")
        return SimpleNamespace(current_preview_scene_name="OBS FOX | Previa")

    def get_scene_item_list(self, scene):
        self._record("get_scene_item_list")
        return SimpleNamespace(scene_items=[])

    def get_scene_item_transform(self, scene, item_id):
        self._record("get_scene_item_transform")
        return SimpleNamespace(scene_item_transform={})

    def set_current_program_scene(self, name):
        self._record("set_current_program_scene")

    def set_studio_mode_enabled(self, enabled):
        self._record("set_studio_mode_enabled")

    def set_current_preview_scene(self, name):
        self._record("set_current_preview_scene")

    def trigger_studio_mode_transition(self):
        self._record("trigger_studio_mode_transition")

    def __getattr__(self, nombre):
        def prohibido(*_args, **_kwargs):
            self.llamadas.append(nombre)
            raise AssertionError(f"get_state no debe llamar a {nombre}")

        return prohibido

    @property
    def mutaciones(self) -> list[str]:
        return [n for n in self.llamadas if n.startswith(MUTADORES)]


class LecturaPasivaTest(unittest.TestCase):
    def setUp(self) -> None:
        self.cliente = ClienteFalso()
        self.salida = patch.object(obs_mod, "with_client", lambda op: op(self.cliente))
        self.salida.start()
        self.addCleanup(self.salida.stop)

    def test_get_state_no_muta_obs(self):
        estado = obs_mod.get_state()

        self.assertTrue(estado["connected"])
        self.assertEqual(estado["program_scene"], "OBS FOX | Gameplay")
        self.assertEqual(self.cliente.mutaciones, [])

    def test_get_state_no_reencuadra_camaras(self):
        with patch.object(obs_mod, "_revisar_camaras") as revisar:
            obs_mod.get_state()

        revisar.assert_not_called()

    def test_get_state_publica_marca_de_lectura(self):
        estado = obs_mod.get_state()

        self.assertTrue(estado["read_at"])
        self.assertEqual(estado["camera_review"]["colocadas"], 0)
        # Contrato previo intacto.
        for clave in ("connected", "scenes", "program_scene", "preview_scene", "studio_mode", "streaming", "recording"):
            self.assertIn(clave, estado)


class EstadoDesconectadoCacheTest(unittest.TestCase):
    """Con OBS caído, dos paneles no deben encolar dos esperas de conexión."""

    def setUp(self) -> None:
        self._previo = (obs_mod._estado_fallo_hasta, obs_mod._estado_fallo)
        obs_mod._estado_fallo_hasta = 0.0
        obs_mod._estado_fallo = None
        self.addCleanup(self._restaurar)

    def _restaurar(self) -> None:
        obs_mod._estado_fallo_hasta, obs_mod._estado_fallo = self._previo

    def test_lecturas_repetidas_usan_el_mismo_fallo(self):
        with patch.object(obs_mod, "with_client", side_effect=RuntimeError("sin conexión")) as cliente:
            primero = obs_mod.get_state()
            segundo = obs_mod.get_state()

        self.assertFalse(primero["connected"])
        self.assertFalse(segundo["connected"])
        self.assertTrue(segundo["read_at"])
        self.assertEqual(cliente.call_count, 1)


class RevisionExplicitaTest(unittest.TestCase):
    def setUp(self) -> None:
        self.cliente = ClienteFalso()
        self.salida = patch.object(obs_mod, "with_client", lambda op: op(self.cliente))
        self.salida.start()
        self.addCleanup(self.salida.stop)
        self.config = patch.object(obs_mod.bd_mesa, "leer", return_value={})
        self.layout = patch.object(obs_mod.bd_mesa, "layout_camaras", return_value={"tiles": []})
        self.casters = patch.object(obs_mod.bd_mesa, "layout_casters", return_value={"tiles": []})
        for p in (self.config, self.layout, self.casters):
            p.start()
            self.addCleanup(p.stop)

    def test_revisar_camaras_es_la_via_explicita(self):
        resultado = obs_mod.revisar_camaras()

        self.assertTrue(resultado["ok"])
        self.assertEqual(resultado["colocadas"], 0)
        self.assertIn("avisos", resultado)
        self.assertEqual(self.cliente.mutaciones, [])

    def test_sin_tiles_no_toca_ninguna_fuente(self):
        obs_mod.revisar_camaras()

        self.assertNotIn("set_scene_item_transform", self.cliente.llamadas)

    def test_escena_no_visible_no_se_reencuadra(self):
        self.layout.stop()
        self.layout = patch.object(
            obs_mod.bd_mesa,
            "layout_camaras",
            return_value={"tiles": [{"camara": "Cam 1", "x": 0, "y": 0, "w": 100, "h": 100}]},
        )
        self.layout.start()
        self.addCleanup(self.layout.stop)

        resultado = obs_mod.revisar_camaras()

        self.assertEqual(resultado["colocadas"], 0)
        self.assertTrue(any("no está en programa ni previa" in aviso for aviso in resultado["avisos"]))
        self.assertEqual(self.cliente.mutaciones, [])


class EscenasDeShowTest(unittest.TestCase):
    def test_paneles_es_escena_interna(self):
        self.assertTrue(obs_mod.is_internal_scene("OBS FOX | Paneles"))
        self.assertTrue(obs_mod.is_internal_scene("OBS FOX | Panel de eventos"))
        self.assertFalse(obs_mod.is_internal_scene("OBS FOX | Gameplay"))

    def test_escena_interna_no_llega_a_previa_ni_programa(self):
        cliente = ClienteFalso()
        with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
            for accion in (
                lambda: obs_mod.activate_scene("OBS FOX | Paneles"),
                lambda: obs_mod.set_preview_scene("OBS FOX | Paneles"),
                lambda: obs_mod.switch_to_scene("OBS FOX | Paneles"),
                lambda: obs_mod.transicionar_a("OBS FOX | Paneles"),
            ):
                with self.subTest(accion=accion):
                    with self.assertRaises(ValueError):
                        accion()

        self.assertEqual(cliente.mutaciones, [])

    def test_escena_de_show_si_pasa(self):
        cliente = ClienteFalso()
        with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
            obs_mod.activate_scene("OBS FOX | Gameplay")

        self.assertEqual(cliente.llamadas, ["set_current_program_scene"])


class TransicionTest(unittest.TestCase):
    def test_previa_distinta_dispara_la_transicion(self):
        cliente = ClienteFalso()
        with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
            obs_mod.trigger_transition()

        self.assertEqual(cliente.llamadas.count("trigger_studio_mode_transition"), 1)

    def test_misma_escena_en_previa_y_programa_se_rechaza(self):
        cliente = ClienteFalso()
        with patch.object(cliente, "get_current_preview_scene", lambda: SimpleNamespace(current_preview_scene_name="OBS FOX | Gameplay")):
            with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
                with self.assertRaises(ValueError):
                    obs_mod.trigger_transition()

        self.assertNotIn("trigger_studio_mode_transition", cliente.llamadas)

    def test_sin_previa_se_rechaza(self):
        cliente = ClienteFalso()
        with patch.object(cliente, "get_current_preview_scene", lambda: SimpleNamespace(current_preview_scene_name="")):
            with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
                with self.assertRaises(ValueError):
                    obs_mod.trigger_transition()

        self.assertNotIn("trigger_studio_mode_transition", cliente.llamadas)

    def test_previa_interna_se_rechaza(self):
        cliente = ClienteFalso()
        with patch.object(cliente, "get_current_preview_scene", lambda: SimpleNamespace(current_preview_scene_name="OBS FOX | Paneles")):
            with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
                with self.assertRaises(ValueError):
                    obs_mod.trigger_transition()

        self.assertNotIn("trigger_studio_mode_transition", cliente.llamadas)


class SaludTest(unittest.TestCase):
    def test_salud_es_solo_lectura_y_no_inventa_metricas(self):
        cliente = ClienteFalso()
        with patch.object(obs_mod, "with_client", lambda op: op(cliente)):
            datos = obs_mod.salud()

        self.assertTrue(datos["connected"])
        self.assertTrue(datos["read_at"])
        self.assertEqual(cliente.mutaciones, [])
        # ClienteFalso no implementa get_stats: debe quedar None, no cero.
        self.assertIsNone(datos["stats"])
        self.assertEqual(datos["stream"]["activo"], False)
        self.assertIsNone(datos["stream"]["reconectando"])

    def test_salud_sin_obs_no_finge_conexion(self):
        with patch.object(obs_mod, "with_client", side_effect=RuntimeError("sin conexion")):
            datos = obs_mod.salud()

        self.assertFalse(datos["connected"])
        self.assertIsNone(datos["stream"])
        self.assertIsNone(datos["stats"])


if __name__ == "__main__":
    unittest.main()
