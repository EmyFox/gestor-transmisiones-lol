import unittest

from app.main import InicioAutomatico


class InicioAutomaticoTest(unittest.TestCase):
    def test_una_vez_por_partida_aunque_rebobinen(self):
        control = InicioAutomatico()
        datos = {'active': True, 'mapNumber': 11, 'gameMode': 'CLASSIC', 'gameTime': 0}
        self.assertFalse(control.observar(datos, 0))
        datos['gameTime'] = 2
        self.assertFalse(control.observar(datos, 2))
        datos['gameTime'] = 10
        self.assertTrue(control.observar(datos, 10, identidad=123))
        control.consumido = True  # la presentación se aceptó
        datos['gameTime'] = 90
        self.assertFalse(control.observar(datos, 90, identidad=123))
        datos['gameTime'] = 10  # se buscó el inicio de la misma repetición
        self.assertFalse(control.observar(datos, 91, identidad=123))
        self.assertFalse(control.observar({'active': False}, 100))
        self.assertFalse(control.observar(datos, 107, identidad=123))  # fallo temporal del cliente
        self.assertFalse(control.observar({'active': False}, 120))
        self.assertFalse(control.observar({'active': False}, 136))
        self.assertTrue(control.observar(datos, 137, identidad=456))  # siguiente partida

    def test_nuevo_proceso_distingue_otro_juego_de_un_rebobinado(self):
        control = InicioAutomatico()
        datos = {'active': True, 'mapNumber': 11, 'gameMode': 'CLASSIC', 'gameTime': 11}
        self.assertTrue(control.observar(datos, 1, identidad=123))
        control.consumido = True
        self.assertFalse(control.observar(datos, 2, identidad=123))
        self.assertTrue(control.observar(datos, 3, identidad=456))

    def test_no_se_dispara_en_mapa_erroneo_ni_al_arrancar_tarde(self):
        control = InicioAutomatico()
        datos = {'active': True, 'mapNumber': 12, 'gameMode': 'CLASSIC', 'gameTime': 10}
        self.assertFalse(control.observar(datos, 3))
        datos['mapNumber'] = 11
        self.assertTrue(control.observar(datos, 4))
        otro = InicioAutomatico()
        datos['gameTime'] = 120
        self.assertFalse(otro.observar(datos, 120))
        datos['gameTime'] = 10
        self.assertFalse(otro.observar(datos, 121))


if __name__ == '__main__':
    unittest.main()
