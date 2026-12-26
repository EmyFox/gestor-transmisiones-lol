import unittest
from unittest.mock import Mock, patch
from app import replay
from app.tracking import Tracking, resolve, unique_aliases


def game():
    return {'active': True, 'gameTime': 100, 'teams': {'blue': {'players': [
        {'name': 'Ana', 'tag': 'MX', 'champion': 'Diana', 'championKey': 'Diana', 'cameraAliases': ['OldAna']},
        {'name': 'Luis', 'champion': 'Ahri', 'championKey': 'Ahri'},
    ]}}, 'eventos': [{'id': 1, 'tipo': 'kill', 'tiempo': 90, 'asesino': {'nombre': 'Ana'}}]}


class TrackingTest(unittest.TestCase):
    def test_native_auto_never_rotates_or_overrides_new_kills(self):
        camera = Mock()
        tracking = Tracking(camera, native_auto=True)
        data = game()
        tracking.observe(data, now=0)
        data['gameTime'] = 102
        data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 102, 'asesino': {'nombre': 'Ana'}})
        tracking.observe(data, now=20)
        tracking.observe(data, now=40)
        camera.fijar_camara_jugador.assert_not_called()

    def test_native_auto_selection_calls_client_director(self):
        tracking = Tracking(self.camera, native_auto=True)
        self.camera.activar_camara_automatica.return_value = {'ok': True}
        self.assertTrue(tracking.select('', True, self.data)['ok'])
        self.camera.activar_camara_automatica.assert_called_once_with()
        self.camera.fijar_camara_jugador.assert_not_called()

    def setUp(self):
        self.data = game()
        self.camera = Mock()
        self.render = {'nombre': '', 'adjunta': False, 'confirmada': False, 'disponible': True}
        self.camera.jugador_en_camara.side_effect = lambda: dict(self.render)
        def set_camera(name, alternatives=(), **kwargs):
            self.render.update(nombre=name, adjunta=bool(name), confirmada=bool(name))
            return {'ok': True}
        self.camera.fijar_camara_jugador.side_effect = set_camera
        self.tracking = Tracking(self.camera)

    def test_aliases_map_client_champion_and_riot_id_to_player(self):
        for key in ['Diana', 'ana#mx', 'OldAna', 'Ana']:
            self.assertEqual(resolve(key, self.data)['name'], 'Ana')

    def test_duplicate_champions_never_identify_an_arbitrary_player(self):
        self.data['teams']['blue']['players'][1]['championKey'] = 'Diana'
        self.assertIsNone(resolve('Diana', self.data))
        self.assertNotIn('Diana', unique_aliases(resolve('Ana', self.data), self.data))

    def test_camera_prefers_unique_champion_key_over_transient_player_echo(self):
        self.assertEqual(unique_aliases(resolve('Ana', self.data), self.data)[0], 'Diana')

    def test_requested_name_does_not_claim_follow_without_client_confirmation(self):
        self.tracking.requested, self.tracking.auto = 'Ana', False
        result = self.tracking.decorate(self.data)
        self.assertEqual(result['seguidoSolicitado'], 'Ana')
        self.assertEqual(result['seguido'], '')
        self.assertFalse(result['camara']['confirmada'])

    def test_actual_other_player_wins_over_manual_intent(self):
        self.tracking.requested = 'Ana'
        self.render.update(nombre='Ahri', adjunta=True, confirmada=True)
        self.assertEqual(self.tracking.decorate(self.data)['seguido'], 'Luis')

    def test_decorate_does_not_wait_for_command_lock(self):
        import threading
        entered=threading.Event();release=threading.Event()
        def command():
            with self.tracking.lock:
                entered.set();release.wait(2)
        thread=threading.Thread(target=command);thread.start();entered.wait(1)
        self.render.update(nombre='Ahri',adjunta=True,confirmada=True)
        try:
            import time
            start=time.monotonic();result=self.tracking.decorate(self.data)
            self.assertLess(time.monotonic()-start,.2)
            self.assertEqual(result['seguido'],'Luis')
        finally:
            release.set();thread.join()

    def test_selected_unit_survives_detached_camera_without_claiming_follow(self):
        self.render.update(nombre='',seleccion='Diana',adjunta=False,confirmada=False)
        result=self.tracking.decorate(self.data)
        self.assertEqual(result['camara']['seleccion'],'Diana')
        self.assertEqual(result['seguido'],'')
        self.assertFalse(result['camara']['confirmada'])

    def test_unknown_unit_no_game_and_missing_confirmation_never_claim_follow(self):
        for raw, active in [({'nombre': 'Minion', 'adjunta': True, 'confirmada': True}, True),
                            ({'nombre': 'Diana', 'adjunta': False, 'confirmada': True}, True),
                            ({'nombre': 'Diana', 'adjunta': True}, True),
                            ({'nombre': 'Diana', 'adjunta': True, 'confirmada': True}, False)]:
            self.render.clear(); self.render.update(raw)
            self.data['active'] = active
            self.assertEqual(self.tracking.decorate(self.data)['seguido'], '')

    def test_failed_manual_follow_returns_false_without_committing_requested_mode(self):
        self.camera.fijar_camara_jugador.side_effect = lambda *a: {'ok': False, 'motivo': 'No adjunta'}
        result = self.tracking.select('Ana', None, self.data)
        self.assertFalse(result['ok'])
        self.assertTrue(self.tracking.auto)
        self.assertEqual(self.tracking.requested, '')

    def test_verified_manual_follow_and_release(self):
        result = self.tracking.select('Ana', None, self.data)
        self.assertTrue(result['ok'])
        self.assertEqual(result['camara']['nombre'], 'Ana')
        self.assertFalse(result['auto'])
        self.assertTrue(self.tracking.select('', True, self.data)['ok'])
        self.assertFalse(self.tracking.actual(self.data)['confirmada'])

    def test_manual_mode_without_target_does_not_move_camera(self):
        self.assertTrue(self.tracking.select('', False, self.data)['ok'])
        self.camera.fijar_camara_jugador.assert_not_called()

    def test_fixed_player_is_recovered_when_client_drops_selection(self):
        self.tracking.observe(self.data, 0)
        self.tracking.select('Ana', None, self.data)
        self.render.update(nombre='', adjunta=True, confirmada=False)
        self.tracking.observe(self.data, 1)
        self.assertEqual(self.tracking.actual(self.data)['nombre'], 'Ana')
        self.assertEqual(self.camera.fijar_camara_jugador.call_count, 2)
        self.tracking.observe(self.data, 2)
        self.assertEqual(self.camera.fijar_camara_jugador.call_count, 3)

    def test_fixed_player_waits_when_replay_owns_camera(self):
        self.tracking.observe(self.data, 0)
        self.tracking.select('Ana', None, self.data)
        self.render.update(nombre='', adjunta=False, confirmada=False)
        self.camera.fijar_camara_jugador.side_effect = lambda *a, **kw: {'ok': False, 'motivo': 'Repetición activa'}
        self.tracking.observe(self.data, 1)
        self.assertEqual(self.tracking.requested, 'Ana')
        self.assertEqual(self.tracking.decorate(self.data)['seguido'], '')
        self.assertEqual(self.tracking.reason, 'Repetición activa')

    def test_offline_auto_preference_never_claims_camera_attachment(self):
        self.tracking.auto, self.tracking.requested = False, 'Ana'
        self.data['active'] = False
        self.render['disponible'] = False
        result = self.tracking.select('', True, self.data)
        self.assertTrue(result['ok'])
        self.assertTrue(result['auto'])
        self.assertFalse(result['camara']['confirmada'])
        self.assertEqual(result['nombre'], '')
        self.camera.fijar_camara_jugador.assert_not_called()

    def test_auto_kill_ignores_history_and_restores_prior_follow_after_four_seconds(self):
        self.render.update(nombre='Ahri', adjunta=True, confirmada=True)
        self.tracking.observe(self.data, 0)
        self.camera.fijar_camara_jugador.assert_not_called()
        self.data['gameTime'] = 101
        self.data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 100.5, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 1)
        self.assertEqual(self.tracking.actual(self.data)['nombre'], 'Ana')
        self.tracking.observe(self.data, 5.1)
        self.assertEqual(self.tracking.actual(self.data)['nombre'], 'Luis')
        self.assertEqual(self.camera.fijar_camara_jugador.call_count, 2)

    def test_auto_kill_never_takes_manual_camera_or_old_events(self):
        self.tracking.observe(self.data, 0)
        self.tracking.auto = False
        self.data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 100, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 1)
        self.tracking.auto = True
        self.data['gameTime'] = 200
        self.data['eventos'].append({'id': 3, 'tipo': 'kill', 'tiempo': 110, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 2)
        self.camera.fijar_camara_jugador.assert_not_called()

    def test_operator_camera_change_is_not_undone_at_lease_expiry(self):
        self.tracking.observe(self.data, 0)
        self.data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 100, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 1)
        self.render.update(nombre='Ahri', adjunta=True, confirmada=True)
        self.tracking.observe(self.data, 6)
        self.assertEqual(self.camera.fijar_camara_jugador.call_count, 1)

    def test_auto_kill_returns_to_directed_camera_even_if_selection_cleared(self):
        self.tracking.observe(self.data, 0)
        self.data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 100, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 1)
        self.render.update(nombre='', confirmada=False)
        self.tracking.observe(self.data, 6)
        self.camera.fijar_camara_jugador.assert_called_with('', ())
        self.assertIsNone(self.tracking.lease)

    def test_dynamic_auto_cycles_alive_players_and_prioritizes_new_kill(self):
        self.tracking = Tracking(self.camera, dynamic=True)
        self.tracking.observe(self.data, 0)
        self.tracking.observe(self.data, .1)
        self.assertEqual(self.tracking.dynamic_target, 'Ana')
        self.tracking.observe(self.data, 8.2)
        self.assertEqual(self.tracking.dynamic_target, 'Luis')
        self.data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 100, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 9)
        self.assertEqual(self.tracking.dynamic_target, 'Ana')
        self.assertEqual(self.tracking.next_switch, 13)
        self.tracking.observe(self.data, 13.1)
        self.assertEqual(self.tracking.dynamic_target, 'Luis')

    def test_dynamic_auto_skips_dead_players_and_respects_camera_ownership(self):
        self.tracking = Tracking(self.camera, dynamic=True)
        self.data['teams']['blue']['players'][0]['dead'] = True
        self.tracking.observe(self.data, 0)
        self.tracking.observe(self.data, 1)
        self.assertEqual(self.tracking.dynamic_target, 'Luis')
        self.camera.fijar_camara_jugador.side_effect = lambda *a, **kw: {'ok': False, 'motivo': 'Repetición activa'}
        self.tracking.observe(self.data, 10)
        self.assertEqual(self.tracking.dynamic_target, 'Luis')
        self.assertEqual(self.tracking.reason, 'Repetición activa')

    def test_client_failure_does_not_report_auto_kill_as_followed(self):
        self.tracking.observe(self.data, 0)
        self.camera.fijar_camara_jugador.side_effect = lambda *a: {'ok': False, 'motivo': 'Repetición activa'}
        self.data['eventos'].append({'id': 2, 'tipo': 'kill', 'tiempo': 100, 'asesino': {'nombre': 'Ana'}})
        self.tracking.observe(self.data, 1)
        self.assertIsNone(self.tracking.lease)
        self.assertFalse(self.tracking.actual(self.data)['confirmada'])


class ReplayConfirmationTest(unittest.TestCase):
    def test_detached_selection_does_not_confirm(self):
        with patch.object(replay, '_peticion', side_effect=[{'selectionName': 'Diana', 'cameraAttached': False}, {}]):
            self.assertFalse(replay.jugador_en_camara()['confirmada'])

    def test_camera_position_sequence_invalidates_attachment(self):
        with patch.object(replay, '_peticion', side_effect=[{'selectionName': 'Diana', 'cameraAttached': True}, {'cameraPosition': [{'time': 1}]}]):
            self.assertFalse(replay.jugador_en_camara()['confirmada'])

    def test_playback_speed_and_zoom_do_not_invalidate_actual_follow(self):
        with (patch.object(replay, '_estado', {}), patch.object(replay, '_peticion', side_effect=[{'selectionName': 'Diana', 'cameraAttached': True, 'cameraMode': 'fps'}, {'fieldOfView': [{'time': 1}]}])):
            self.assertTrue(replay.jugador_en_camara()['confirmada'])

    def test_top_mode_selection_is_not_proof_of_follow(self):
        with (patch.object(replay, '_estado', {}), patch.object(replay, '_peticion', side_effect=[{'selectionName': 'Diana', 'cameraAttached': True, 'cameraMode': 'top'}, {}])):
            self.assertFalse(replay.jugador_en_camara()['confirmada'])

    def test_follow_uses_fps_with_elevated_centered_view(self):
        payload = replay._camara_seguimiento('Diana')
        self.assertEqual(payload['cameraMode'], 'fps')
        self.assertGreater(payload['selectionOffset']['y'], 1000)
        self.assertLess(payload['selectionOffset']['z'], 0)
        self.assertFalse(payload['cameraLockX'])

    def test_unreachable_render_or_sequence_is_unconfirmed(self):
        with patch.object(replay, '_peticion', side_effect=ConnectionError):
            self.assertFalse(replay.jugador_en_camara()['confirmada'])

    def test_release_is_failure_if_client_remains_attached(self):
        with (patch.object(replay, 'disponible', return_value=True), patch.object(replay, '_estado', {}),
              patch.object(replay, '_peticion', side_effect=[{}, {}, {'selectionName': 'Diana', 'cameraAttached': True}])):
            self.assertFalse(replay.fijar_camara_jugador('')['ok'])

    def test_auto_release_returns_to_native_top_camera_without_claiming_follow(self):
        with (patch.object(replay, 'disponible', return_value=True), patch.object(replay, '_estado', {}),
              patch.object(replay, '_peticion', side_effect=[{}, {}, {'selectionName': '', 'cameraAttached': True, 'cameraMode': 'top'}]) as request):
            result = replay.fijar_camara_jugador('')
            self.assertTrue(result['ok'])
            self.assertFalse(result['confirmada'])
            self.assertEqual(request.call_args_list[1].args[1]['cameraMode'], 'top')

    def test_manual_uses_confirmed_champion_alias_when_player_name_is_rejected(self):
        render = {'selectionName': '', 'cameraAttached': False}
        def request(path, data=None, timeout=3):
            if path == '/replay/sequence': return {}
            if data and data.get('selectionName') == 'Diana': render.update(data)
            return dict(render)
        with (patch.object(replay, 'disponible', return_value=True), patch.object(replay, '_estado', {}),
              patch.object(replay, '_peticion', side_effect=request), patch.object(replay.time, 'sleep')):
            self.assertTrue(replay.fijar_camara_jugador('Ana', ('Ana', 'Diana'))['ok'])


if __name__ == '__main__':
    unittest.main()
