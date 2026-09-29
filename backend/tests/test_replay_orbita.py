import math
import unittest
from unittest.mock import patch

from app.replay import _limpiar_orbita, _trazo_orbita, _trazo_presentacion


class OrbitaTest(unittest.TestCase):
    def test_presentacion_se_acerca_sin_salir_de_las_fuentes(self):
        for lado, centro in (('azul', (400, 400)), ('rojo', (13000, 13100))):
            secuencia = _trazo_presentacion(lado, 10, 4.7)
            posiciones = secuencia['cameraPosition']
            self.assertEqual(len(posiciones), 25)
            distancias = [math.hypot(p['value']['x'] - centro[0],
                                     p['value']['z'] - centro[1]) for p in posiciones]
            self.assertTrue(all(800 < d < 1200 for d in distancias))
            self.assertTrue(all(a >= b for a, b in zip(distancias, distancias[1:])))
            self.assertLess(posiciones[-1]['value']['y'], posiciones[0]['value']['y'])
            self.assertEqual(secuencia['fieldOfView'][-1]['value'], 43)

    def test_arco_rojo_permanece_dentro_del_mapa_y_mira_al_centro(self):
        centro = (13000, 13100)
        radio = 1050
        secuencia = _trazo_orbita('rojo', centro, radio, 0.014, 5, 1600, 10, 50, 1.5, 0, False)
        posiciones = secuencia['cameraPosition']
        rotaciones = secuencia['cameraRotation']
        self.assertEqual(len(posiciones), 17)
        self.assertTrue(all(p['blend'] == 'linear' for p in posiciones))
        for pos, rot in zip(posiciones, rotaciones):
            x, z = pos['value']['x'], pos['value']['z']
            self.assertLess(x, centro[0])
            self.assertLess(z, centro[1])
            self.assertAlmostEqual(math.hypot(x - centro[0], z - centro[1]), radio, delta=0.02)
            hacia_centro = math.degrees(math.atan2(centro[0] - x, centro[1] - z))
            self.assertAlmostEqual(rot['value']['y'], hacia_centro, delta=0.02)
            self.assertGreater(rot['value']['x'], 0)
        # La posición del medio no cae sobre la cuerda entre los extremos.
        a, medio, b = (posiciones[i]['value'] for i in (0, 8, 16))
        self.assertGreater(math.hypot(medio['x'] - (a['x'] + b['x']) / 2,
                                      medio['z'] - (a['z'] + b['z']) / 2), 1)
        self.assertAlmostEqual(secuencia['cameraRotation'][8]['value']['x'], 45, delta=0.2)
        self.assertAlmostEqual(secuencia['fieldOfView'][1]['value'], 48.5)

    def test_arco_azul_y_angulo_continuo(self):
        centro = (400, 400)
        secuencia = _trazo_orbita('azul', centro, 1000, 0.028, 5, 1550, 10, 53, 1.5, 0, False)
        for pos in secuencia['cameraPosition']:
            self.assertLess(pos['value']['x'], centro[0])
            self.assertLess(pos['value']['z'], centro[1])
        yaw = [p['value']['y'] for p in secuencia['cameraRotation']]
        self.assertTrue(all(abs(b - a) < 8 for a, b in zip(yaw, yaw[1:])))
        self.assertTrue(all(40 <= angle <= 60 for angle in yaw))
        self.assertAlmostEqual(secuencia['cameraRotation'][0]['value']['x'], 43, delta=1)
        self.assertGreater(secuencia['cameraPosition'][0]['value']['x'], -550)
        self.assertLess(secuencia['cameraPosition'][-1]['value']['x'], -200)

    def test_al_terminar_borra_keyframes_antes_de_restaurar_camara(self):
        with patch('app.replay._peticion') as pedir:
            _limpiar_orbita(40, False)
        self.assertEqual(pedir.call_args_list[0].args, ('/replay/sequence', {}))
        self.assertEqual(pedir.call_args_list[1].args,
                         ('/replay/render', {'cameraMode': 'top', 'cameraAttached': False, 'fieldOfView': 40}))


if __name__ == '__main__':
    unittest.main()
