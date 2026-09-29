import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pydantic import ValidationError

from app import main


class HudPanelModoTest(unittest.TestCase):
    def test_modo_persiste_y_guardado_general_no_lo_revierte(self):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / "hud.json"
            with patch.object(main, "HUD_PATH", ruta):
                config = main.HudConfig(azul=main.HudTeam(nombre="Azules"), bo=5)
                main._guardar_hud_config(config)

                resultado = main.guardar_panel_modo(main.PanelModoAccion(modo="detalle"))
                self.assertEqual(resultado, {"ok": True, "modo": "detalle"})
                guardado = main.leer_hud()
                self.assertEqual(guardado["panelModo"], "detalle")
                self.assertEqual(guardado["azul"]["nombre"], "Azules")
                self.assertEqual(guardado["bo"], 5)

                main.guardar_hud(main.HudConfig(azul=main.HudTeam(nombre="Actualizados")))
                self.assertEqual(main.leer_hud()["panelModo"], "detalle")

                main.guardar_panel_modo(main.PanelModoAccion(modo="compacto"))
                self.assertEqual(main.leer_hud()["panelModo"], "compacto")

    def test_config_antigua_recibe_compacto_y_rechaza_modo_desconocido(self):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / "hud.json"
            ruta.write_text(json.dumps({"azul": {"nombre": "Azules"}}), encoding="utf-8")
            with patch.object(main, "HUD_PATH", ruta):
                self.assertEqual(main.leer_hud()["panelModo"], "compacto")

        with self.assertRaises(ValidationError):
            main.PanelModoAccion(modo="otro")


if __name__ == "__main__":
    unittest.main()
