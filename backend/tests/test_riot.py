import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import riot


class RiotTest(unittest.TestCase):
    def setUp(self):
        self._env_original = os.environ.pop("FOX_RIOT_API_KEY", None)
        self._region_original = os.environ.pop("FOX_RIOT_REGION", None)

    def tearDown(self):
        if self._env_original is not None:
            os.environ["FOX_RIOT_API_KEY"] = self._env_original
        if self._region_original is not None:
            os.environ["FOX_RIOT_REGION"] = self._region_original

    def test_detecta_clave_de_prueba_y_produccion(self):
        self.assertEqual(riot._tipo("RGAPI-1234-5678"), "prueba")
        self.assertEqual(riot._tipo("abc123def456"), "produccion")
        self.assertEqual(riot._tipo(""), "")

    def test_region_valida_con_respaldo(self):
        os.environ["FOX_RIOT_REGION"] = "kr"
        self.assertEqual(riot._region(), "kr")
        os.environ["FOX_RIOT_REGION"] = "region-inventada"
        self.assertEqual(riot._region(), riot.REGION_POR_DEFECTO)
        os.environ.pop("FOX_RIOT_REGION", None)
        self.assertEqual(riot._region(), riot.REGION_POR_DEFECTO)

    def test_cuenta_debe_traer_etiqueta(self):
        self.assertIsNone(riot._partir_cuenta("Faker"))
        self.assertIsNone(riot._partir_cuenta("#KR1"))
        self.assertEqual(riot._partir_cuenta("  Faker # KR1 "), ("Faker", "KR1"))

    def test_env_conserva_las_demas_lineas(self):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / ".env"
            ruta.write_text("FOX_OBS_PASSWORD='secreto'\nFOX_RIOT_API_KEY=vieja\n", encoding="utf-8")
            with patch.object(riot, "ENV_PATH", ruta):
                riot._escribir_env({"FOX_RIOT_API_KEY": "nueva", "FOX_RIOT_REGION": "la1"})
                contenido = ruta.read_text(encoding="utf-8")
                self.assertIn("FOX_OBS_PASSWORD='secreto'", contenido)
                self.assertIn("FOX_RIOT_API_KEY=nueva", contenido)
                self.assertIn("FOX_RIOT_REGION=la1", contenido)
                self.assertNotIn("vieja", contenido)
                riot._escribir_env({"FOX_RIOT_API_KEY": None})
                contenido = ruta.read_text(encoding="utf-8")
                self.assertNotIn("FOX_RIOT_API_KEY", contenido)
                self.assertIn("FOX_OBS_PASSWORD='secreto'", contenido)

    def test_guardar_region_desconocida_y_sin_clave(self):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / ".env"
            with patch.object(riot, "ENV_PATH", ruta):
                self.assertFalse(riot.guardar(None, "marte")["ok"])
                os.environ.pop("FOX_RIOT_API_KEY", None)
                self.assertFalse(riot.verificar("Faker#KR1")["ok"])
                self.assertFalse(riot.probar()["ok"])

    def test_verificar_exige_formato_antes_de_llamar(self):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / ".env"
            with patch.object(riot, "ENV_PATH", ruta):
                os.environ["FOX_RIOT_API_KEY"] = "RGAPI-falsa"
                try:
                    resultado = riot.verificar("SinTag")
                finally:
                    os.environ.pop("FOX_RIOT_API_KEY", None)
        self.assertFalse(resultado["ok"])
        self.assertIn("Nick#TAG", resultado["motivo"])


if __name__ == "__main__":
    unittest.main()
