/* Optional read-only League Broadcast feed. Protocol reference:
 * github.com/BlueBottleGG/leaguebroadcast-js-client (types/ingame/tab).
 * Native Riot values take precedence; no synthetic health/resource/XP values.
 */
(function () {
  'use strict';
  var snapshot = null, receivedAt = 0, socket, timer, stopped = false;
  var resourceTypes = ['mana','energy','none','shield','battlefury','dragonfury','rage','heat','gnarfury','ferocity','bloodwell','wind','ammo','moonlight','other'];
  function numeric(n) { return typeof n === 'number' && Number.isFinite(n); }
  function identity(s) { return String(s || '').trim().toLowerCase(); }
  function clear() { snapshot = null; receivedAt = 0; }
  function receive(message) {
    if (!message || message.type !== 'ingame-state-update') return;
    var state = message.state;
    if (!state || state.isTestingEnvironment || ![2,3].includes(state.gameStatus) || !numeric(state.gameTime)) { clear(); return; }
    snapshot = state;
    receivedAt = Date.now();
  }
  function enrich(data) {
    if (!data.active || !snapshot || Date.now() - receivedAt > 2500 || Math.abs(snapshot.gameTime - data.gameTime) > 2) return data;
    var tabs = Object.values(snapshot.tabs || {}).flatMap(function (t) { return Array.isArray(t.players) ? t.players : []; });
    var output = Object.assign({}, data, {teams: Object.assign({}, data.teams)});
    ['blue','red'].forEach(function (side) {
      output.teams[side] = Object.assign({}, data.teams[side], {players: data.teams[side].players.map(function (player) {
        var aliases = [player.name].concat(player.cameraAliases || []).map(identity);
        var matches = tabs.filter(function (p) {
          var full = p.playerName + (p.playerHashtag ? '#' + p.playerHashtag.replace(/^#/, '') : '');
          return (aliases.includes(identity(p.playerName)) || aliases.includes(identity(full))) &&
            identity((p.championAssets || {}).alias) === identity(player.championKey) && p.level === player.level &&
            (!player.tag || !p.playerHashtag || identity(player.tag) === identity(p.playerHashtag.replace(/^#/, '')));
        });
        if (matches.length !== 1) return player;
        var p = matches[0], next = Object.assign({}, player);
        var health = p.health || {}, resource = p.resource || {}, xp = p.experience || {};
        if (!numeric(player.health) && numeric(health.current) && numeric(health.max) && health.max > 0) {
          next.health = health.current; next.maxHealth = health.max;
        }
        if (!numeric(player.resource) && numeric(resource.current) && numeric(resource.max) && resource.max > 0) {
          next.resource = resource.current; next.maxResource = resource.max;
          next.resourceType = resourceTypes[resource.type] || 'unknown';
        }
        if (!numeric(player.experience) && numeric(xp.current) && numeric(xp.previousLevel) && numeric(xp.nextLevel) && xp.nextLevel > xp.previousLevel) {
          next.experience = Math.max(0, xp.current - xp.previousLevel);
          next.maxExperience = xp.nextLevel - xp.previousLevel;
        }
        next.telemetrySource = 'League Broadcast';
        return next;
      })});
    });
    return output;
  }
  function connect() {
    if (stopped) return;
    try {
      socket = new WebSocket('ws://127.0.0.1:58869/ws/in');
      socket.onmessage = function (event) {
        if (event.data === 'KeepAlive') return;
        try { receive(JSON.parse(event.data)); } catch (_) { /* Ignore malformed input. */ }
      };
      socket.onerror = clear;
      socket.onclose = function () { clear(); if (!stopped) timer = setTimeout(connect, 5000); };
    } catch (_) { clear(); timer = setTimeout(connect, 5000); }
  }
  window.FoxSpectatorTelemetry = {enrich: enrich};
  window.addEventListener('beforeunload', function () { stopped = true; clearTimeout(timer); if (socket) socket.close(); });
  if (new URLSearchParams(location.search).get('telemetria') !== '0') connect();
})();
