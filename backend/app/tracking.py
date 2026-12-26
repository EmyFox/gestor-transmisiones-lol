"""Camera intent is never evidence: only a fresh client read can confirm follow."""
from __future__ import annotations

import threading
import time
from typing import Any


def players(data: dict) -> list[dict]:
    return [p for team in (data.get('teams') or {}).values() for p in team.get('players', [])]


def aliases(player: dict) -> tuple[str, ...]:
    name, tag = str(player.get('name') or ''), str(player.get('tag') or '')
    return tuple(dict.fromkeys(s.strip() for s in (
        f'{name}#{tag}' if tag else '', name, *player.get('cameraAliases', []),
        str(player.get('championKey') or ''), str(player.get('champion') or ''),
    ) if s and s.strip()))


def resolve(selection: str, data: dict) -> dict | None:
    key = selection.strip().casefold()
    found = [p for p in players(data) if key and key in {s.casefold() for s in aliases(p)}]
    return found[0] if len(found) == 1 else None


def unique_aliases(player: dict, data: dict) -> tuple[str, ...]:
    # The replay client resolves champion keys to the actual summoner name.
    # Posting that summoner name can merely echo it, then clear next frame.
    candidates = (str(player.get('championKey') or ''), *aliases(player))
    return tuple(dict.fromkeys(s for s in candidates if s and resolve(s, data) is player))


class Tracking:
    def __init__(self, camera: Any, *, dynamic: bool = False, native_auto: bool = False):
        self.camera = camera
        self.lock = threading.RLock()
        self.requested = ''
        self.auto = True
        self.reason = ''
        self.baseline: float | None = None
        self.seen: set[Any] = set()
        self.lease: dict | None = None
        self.dynamic = dynamic
        self.native_auto = native_auto
        self.dynamic_target = ''
        self.next_switch = 0.0
        self.cursor = 0

    def actual(self, data: dict) -> dict:
        raw = self.camera.jugador_en_camara()
        player = resolve(str(raw.get('nombre') or ''), data) if data.get('active') and raw.get('adjunta') is True else None
        confirmed = bool(player and raw.get('confirmada') is True)
        return {**raw, 'seleccion': raw.get('seleccion', raw.get('nombre', '')), 'nombre': player['name'] if confirmed else '', 'confirmada': confirmed}

    def decorate(self, data: dict) -> dict:
        actual = self.actual(data) if data.get('active') else {'nombre':'','seleccion':'','adjunta':False,'confirmada':False,'disponible':False}
        # Intent fields are advisory. Never wait on the command lock here:
        # a camera command may take seconds, while actual is a fresh read.
        return {**data, 'seguido': actual['nombre'], 'seguidoSolicitado': self.requested,
                'seguidoAuto': self.auto, 'seguimientoMotivo': self.reason, 'camara': actual}

    def select(self, name: str, auto: bool | None, data: dict) -> dict:
        with self.lock:
            name = name.strip()
            next_auto = auto if auto is not None else self.auto
            if name:
                next_auto = False
            if next_auto:
                name = ''
            if auto is True and not data.get('active'):
                actual = self.actual(data)
                if not actual.get('disponible'):
                    # An offline preference is explicit; it is not camera proof.
                    self.auto, self.requested, self.lease, self.reason = True, '', None, ''
                    return {'ok': True, 'nombre': '', 'auto': True, 'camara': actual,
                            'motivo': 'Modo automático preparado; no hay cámara activa.'}
            # Changing to manual without a target changes mode only, not camera.
            if auto is False and not name:
                self.auto, self.requested, self.lease, self.reason = False, '', None, ''
                return {'ok': True, 'nombre': '', 'auto': False, 'camara': self.actual(data)}
            player = resolve(name, data) if name else None
            if name and not player:
                return {'ok': False, 'motivo': 'El jugador no está en la partida o su identidad es ambigua.',
                        'nombre': self.requested, 'auto': self.auto, 'camara': self.actual(data)}
            result = (self.camera.activar_camara_automatica() if next_auto and self.native_auto
                      else self.camera.fijar_camara_jugador(name, unique_aliases(player, data) if player else ()))
            if not result.get('ok'):
                self.reason = result.get('motivo', 'No se confirmó la cámara.')
                return {'ok': False, 'motivo': self.reason, 'nombre': self.requested,
                        'auto': self.auto, 'camara': self.actual(data)}
            self.auto, self.requested, self.lease, self.reason = bool(next_auto), player['name'] if player else '', None, ''
            if next_auto:
                self.dynamic_target, self.next_switch = '', 0.0
            actual = self.actual(data)
            if name and (not actual['confirmada'] or actual['nombre'] != self.requested):
                self.reason = 'La lectura del cliente no confirma el seguimiento solicitado.'
                return {'ok': False, 'motivo': self.reason, 'nombre': self.requested, 'auto': self.auto, 'camara': actual}
            return {'ok': True, 'nombre': self.requested, 'auto': self.auto, 'camara': actual}

    def observe(self, data: dict, now: float | None = None) -> None:
        """Brief live kill focus, no historical kills or takeover of manual/replay."""
        now = time.monotonic() if now is None else now
        with self.lock:
            game_time = float(data.get('gameTime') or 0)
            events = data.get('eventos') or []
            ids = {e.get('id') for e in events}
            if not data.get('active'):
                self.baseline, self.seen, self.lease = None, set(), None
                self.dynamic_target, self.next_switch, self.cursor = '', 0.0, 0
                return
            if self.baseline is None or game_time < self.baseline - 2:
                self.baseline, self.seen = game_time, ids
                self.dynamic_target, self.next_switch, self.cursor, self.lease = '', 0.0, 0, None
                return
            new = [e for e in events if e.get('id') not in self.seen and e.get('tipo') in ('kill', 'multikill', 'primera_sangre') and 0 <= game_time - float(e.get('tiempo') or 0) <= 3]
            self.baseline, self.seen = game_time, ids
            if not self.auto:
                # A fixed player is a persistent command, not a one-shot click.
                # The client can drop selection on death or camera changes.
                # Replays/sequences keep ownership via the camera command guard.
                player = resolve(self.requested, data) if self.requested else None
                if player:
                    result = self.camera.fijar_camara_jugador(player['name'], unique_aliases(player, data), confirmar=False)
                    self.reason = '' if result.get('ok') else result.get('motivo', 'No se confirmó la cámara fijada.')
                return
            if self.native_auto:
                # LoL owns automatic camera movement, including kill decisions.
                return
            if self.dynamic:
                self._direct(data, new, now)
                return
            current = self.actual(data)
            if self.lease and now >= self.lease['until']:
                if not current['confirmada'] or current['nombre'] == self.lease['target']:
                    prior = self.lease['prior']
                    player = resolve(prior, data) if prior else None
                    result = self.camera.fijar_camara_jugador(prior, unique_aliases(player, data) if player else ())
                    if not result.get('ok'):
                        return  # A replay can own the camera; retry after it returns.
                self.lease = None
            if not new:
                return
            event = max(new, key=lambda e: float(e.get('tiempo') or 0))
            name = str((event.get('asesino') or {}).get('nombre') or '')
            player = resolve(name, data)
            if not player:
                return
            result = self.camera.fijar_camara_jugador(name, unique_aliases(player, data))
            if result.get('ok'):
                prior = self.lease['prior'] if self.lease else current['nombre']
                self.lease = {'target': player['name'], 'prior': prior, 'until': now + 4}
                self.reason = ''
            else:
                self.reason = result.get('motivo', 'No se confirmó la cámara de la kill.')

    def _direct(self, data: dict, events: list[dict], now: float) -> None:
        """Alternate living players, keep their native widget, prioritize kills."""
        teams = data.get('teams') or {}
        blue, red = teams.get('blue', {}).get('players', []), teams.get('red', {}).get('players', [])
        ordered = [team[i] for i in range(max(len(blue), len(red))) for team in (blue, red) if i < len(team)]
        alive = [p for p in ordered if not p.get('dead') and not p.get('respawn')]
        if not alive:
            return
        target = resolve(self.dynamic_target, data)
        killers = [resolve(str((e.get('asesino') or {}).get('nombre') or ''), data)
                   for e in sorted(events, key=lambda e: float(e.get('tiempo') or 0), reverse=True)]
        killer = next((p for p in killers if p in alive), None)
        if killer:
            target = killer
            duration = 4.0
        elif target not in alive or now >= self.next_switch:
            candidates = [p for p in alive if p is not target] or alive
            target = candidates[self.cursor % len(candidates)]
            duration = 8.0
        else:
            duration = 0.0
        result = self.camera.fijar_camara_jugador(target['name'], unique_aliases(target, data), confirmar=False)
        if result.get('ok'):
            self.dynamic_target = target['name']
            if duration:
                self.next_switch = now + duration
                self.cursor += 1
            self.reason = ''
        else:
            self.reason = result.get('motivo', 'La cámara automática está esperando al cliente.')
