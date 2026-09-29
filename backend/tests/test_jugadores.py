import base64
import unittest

from app import jugadores

# PNG de 1x1 para comprobar la subida sin depender de archivos externos.
PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
)


class JugadoresTest(unittest.TestCase):
    def tearDown(self):
        for ficha in jugadores.listar('__fox_test'):
            jugadores.borrar(ficha['id'])

    def test_alta_busqueda_upsert_y_borrado(self):
        alta = jugadores.guardar({'nick': '__fox_test Uno', 'nombre': 'Nombre Uno', 'alias': 'Alias'})
        self.assertTrue(alta['ok'])
        self.assertEqual(alta['jugador']['nombre'], 'Nombre Uno')
        self.assertEqual(len(jugadores.listar('__fox_test')), 1)
        # El upsert no distingue mayúsculas ni espacios de más.
        repetido = jugadores.guardar({'nick': '  __FOX_TEST   uno ', 'nombre': 'Nombre Dos'})
        self.assertTrue(repetido['ok'])
        self.assertEqual(repetido['jugador']['id'], alta['jugador']['id'])
        self.assertEqual(repetido['jugador']['nombre'], 'Nombre Dos')
        self.assertEqual(len(jugadores.listar('__fox_test')), 1)
        self.assertTrue(jugadores.borrar(alta['jugador']['id'])['ok'])
        self.assertEqual(jugadores.listar('__fox_test'), [])

    def test_nick_vacio_se_rechaza(self):
        self.assertFalse(jugadores.guardar({'nick': '   '})['ok'])

    def test_foto_valida_y_rechazos(self):
        subida = jugadores.guardar_foto('__fox_test dos', 'data:image/png;base64,' + base64.b64encode(PNG).decode())
        self.assertTrue(subida['ok'])
        self.assertTrue(subida['foto'].startswith('/jugadores-fotos/'))
        archivo = jugadores.FOTOS_DIR / subida['foto'].split('/')[-1]
        self.assertTrue(archivo.is_file())
        archivo.unlink()
        self.assertFalse(jugadores.guardar_foto('x', 'data:application/pdf;base64,QUJD')['ok'])
        self.assertFalse(jugadores.guardar_foto('x', 'no-es-base64')['ok'])


if __name__ == '__main__':
    unittest.main()
