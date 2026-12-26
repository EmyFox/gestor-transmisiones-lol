# Gameplay Worlds reference — version 64

The HUD uses a 1920x1080 broadcast canvas. The 890x98 top scoreboard follows the supplied reference with outside vertical series pips, team logo/siglas plus full name, towers, economy icons, centered configured competition logo, central kills, lower match clock and objective counters. Objective timers remain at upper left.

The lower table occupies x=464..1456 and y=820..1080: five 52px lanes, six main inventory slots plus a separate trinket, mirrored champion/spells/name/health/resource/CS/KDA, plus a 56px central item-value difference column. No player cameras or camera placeholders. The native minimap area is transparent. The left 260px information card is detached from the table by 192px and contains configured competition identity, a highlighted player, series and next objective. Sponsor cycling remains available from existing HUD settings.

Identity reads `competenciaLogo` and `competencia` from `/api/hud`. Logo absence falls back to competition initials, never a trophy. Team names/colors/logos/series preserve existing configuration. Styles are in `backend/app/scenes/gameplay-worlds.css`, loaded after the existing broadcast sheet. `GAMEPLAY_OVERLAY_VERSION` is 64. Refresh the Gameplay Browser Source to pick up the new HTML/CSS; this task did not switch or mutate any OBS scene.

## Telemetry boundaries

Economy figures and center differences are item values, not actual gold. Health/resource fields are optional additions to normalized player data: absent values stay null. Player `championStats` are retained if present. `activePlayer.championStats` attach only to the matching player identity. This does not provide health for all ten players when the client's `allPlayers` omits it. Unknown bars show neutral hatched tracks with continuous borders; known death empties health. API loss clears filled bars and confirmed follow labels. No ten-player stats, health values or mana values are fabricated for a live match.

The highlighted player uses confirmed client camera identity when available and otherwise the player with most kills, breaking ties by CS. Only confirmation may produce `En cámara`.

## Border review

The table now has a complete inset frame, including the bottom edge at y=1080. Inhibitor notices sit above the table instead of overflowing below the last red row. CS and KDA have separate line boxes. Unknown health/resource tracks retain solid outlines; their unavailable labels remain accessible without clipped inline markers. Level-up feedback uses an inset highlight rather than scaling the row beyond the canvas. The detached stats card and sponsor frame use the same visible border color.

Pre-fix geometry is recorded in `docs/qa/worlds-border-audit/report.json`: the red panel overflowed from 260 to 282px and CS/KDA overlapped by 1px. Final checks report 260px content height and zero overlap.

## Verification

Run `.venv/Scripts/python.exe docs/qa/worlds_hud_browser.py`. Latest artifacts: `docs/qa/worlds-v64/`.

- Isolated static server and intercepted API fixtures; saved local identity used read-only.
- 1920x1080, 1280x720, 390x844: ten rows, no clipped player names, no horizontal overflow, all rows inside viewport.
- Complete panel frames, all four exposed stats-card edges, inhibitor notices inside the viewport, zero CS/KDA overlap, and no level-up row scaling.
- Configured logo loads; lower identity header is visible above native-HUD coverage.
- Twenty summoner spell image nodes, ten health/resource pairs, five center comparisons, seventy inventory slots including ten trinkets.
- Inventory payload order retains real slots; slot changes repaint without false purchases; stack quantities update.
- BO7 vertical series pips stay inside the scoreboard.
- Center item differences use exact values; economy lead badge sits below the winning total and hides on ties.
- Valid health updates to 25%; unknown stats remain neutral; death is empty; API failure removes filled bars and confirmed tracking.
- Replay and presentation hide the live HUD; zero page errors.
- Portrait scales the entire broadcast canvas; it does not reflow the on-air composition.
- Six LoL unit tests passed, including absent/zero telemetry and identity-safe active-player mapping.
- Frontend build and lint passed, with existing lint warnings in frontend files.

## Active-match review (v64)

`worlds_live_readonly.py` also captured the actual local CLASSIC match through `/api/lol/live`. Ten real players, vision values, 10px horizontal row padding, no clipped names, no timer overflow, and zero page errors were confirmed at desktop and portrait sizes. See `worlds-v64/live-report.json`, `live-desktop.png`, and `live-anahuac.png`. The final capture observed a stationary game clock at 13:02; it does not claim an objective capture occurred during this check. Earlier polling observed the clock advancing.

The API exposes `wardScore`: the eye icon displays floored vision score, not wards placed. Inventory now sits below this value. Long player names fit the available name column while retaining a complete title.

The next-objective card now prioritizes an available objective over a later spawn. Isolated polling QA verifies ready, soon (60s), reset after kill, Baron availability, vision updates, and invalidation on API failure. Backend regressions cover out-of-order events, soul-to-Elder transition and Elder respawns. Rules checked against Riot [26.1 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/) and [9.23 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-9-23-notes/).

Local API on 8000 was started with `--lifespan off` for this read-only preview, excluding automatic camera/HUD/presentation watchers; Vite serves the control web on 5173. No OBS scene or game control mutations were performed. Fixture screenshots use illustrative stats; `live-*` captures use the actual match. Earlier v60/v61 captures remain historical artifacts.


## v65: spectator bar limitation confirmed

Live `/liveclientdata/allgamedata` returns `activePlayer.error = "Spectator mode doesn't currently support this feature"`. The actual `allPlayers` entries have no `championStats`. Consequently the overlay cannot receive real current/max health or resource values for these players through this integration. This is an unresolved data-source limitation, not a CSS fill bug. No experience telemetry was present either; an extra experience bar has not been claimed or implemented.

Unknown player bars now have an adjacent `Vida / recurso S/D` status (or the individual unavailable field). The label disappears when valid telemetry arrives and returns on API loss. Valid 25% fill, zero/death handling, missing-data labels and disconnect behavior passed fixture QA. Live desktop/portrait checks confirmed ten unavailable-data labels, no overlaps with names or bars, and zero page errors. Latest captures and reports: `worlds-v65/`. Real ten-player health/resource filling remains unverified and unavailable with the observed spectator payload.


## v66: optional spectator telemetry connector and third track

The orange track now represents progress from the current level to the next level. The green track is health; the blue track is the champion resource (with separate energy/fury colors). Missing XP is included in the S/D label. Labels and all three tracks fit without overlapping player names in live desktop/portrait QA.

`gameplay-telemetry.js` reads only `ws://127.0.0.1:58869/ws/in`, following the current League Broadcast public `ingame-state-update` protocol. It reads `state.tabs[*].players` health.current/max, resource.current/max/type, and experience.previousLevel/current/nextLevel. The XP fill uses (current - previousLevel)/(nextLevel - previousLevel). The native Riot values take precedence. Matching requires an unambiguous Riot name/alias, champion alias, level, matching tags when both are supplied, an active non-mock provider, a clock difference of at most two seconds, and a feed received within 2.5 seconds. Stale, disconnected, wrong-match, and testing feeds never fill these bars. The connector sends no commands or game data to the provider. `?telemetria=0` disables the optional connection.

References: [client protocol](https://github.com/BlueBottleGG/leaguebroadcast-js-client), [health/resource/experience types](https://github.com/BlueBottleGG/leaguebroadcast-js-client/tree/main/types/ingame/tab), [vendor setup](https://leaguebroadcast.gg/download), [vendor pricing and integration eligibility](https://leaguebroadcast.gg/pricing). Field/protocol sources were read directly from the publisher repository. This is a read-only adapter, not a bundled League Broadcast installation or an assertion of vendor certification.

The user confirmed League Broadcast is not installed. Nothing listens on its documented local port. The legacy open-source LeagueBroadcast release is deprecated, so it was not installed. The maintained vendor application requires a BlueBottle sign-in; any plan or integration entitlement must be checked with the provider. No software, account, license, or paid subscription was installed or created by this task. Consequently real ten-player health/resource/XP operation remains pending the external provider; the current native spectator payload still supplies none of these values.

Latest evidence: `worlds-v66/`. The existing native-data browser suite plus optional WebSocket protocol fixtures exercise all three fills, live updates, clock mismatch rejection, test-mode rejection, champion mismatch rejection and expiry. `three-bars-protocol-fixture.png` is explicitly an isolated test capture, not the user's live match. `live-*` captures remain real data with S/D labels.


## v67: no telemetry bars, compact identity, and native victim death

All player and featured-player health/resource/XP tracks and missing-data labels are removed from the DOM. The optional external telemetry script is no longer loaded. The free row space shows player name and champion name, retaining inventory, vision score, level, respawn, CS and KDA. All ten names, CS/KDA line boxes and complete panel frames pass isolated 1920x1080, 1280x720 and 390x844 browser QA.

The economy label now belongs under each team's item value, away from the competition logo and kill scores. Fixed bounded slots for team badges/names, item values, kills and logo have no pairwise intersections in all three viewports. Item values are still item values, not actual gold. Dragon/Baron timers have visible names; small inhibitor respawn chips now say INHIB.

CS renders the integer supplied by Riot directly, with a 400ms overlay poll and 250ms backend cache. Fixture transitions 137 -> 138 -> 104 verify units and replay rewinds without interpolation. The real spectator API observed in this session delivered CS in multiples of ten; the per-player `playerscores?riotId=...` endpoint returned the same value. Faster polling cannot recover units not delivered by this source. No OCR, screen capture or game-memory reader is used.

Victims in killfeed use a real skinned GLB with the native base-skin death clip, converted read-only from local WAD assets. Playback occurs once and holds the final pose, with all sampled poses included in framing. The killer remains a portrait. Reduced motion shows the final pose. Missing clip, conversion failure or WebGL loss retains the victim portrait. Models prepare on demand through additive GET /api/champions3d/{id}/death and POST /api/champions3d/{id}/death/prepare routes; the existing idle API/cache is preserved. Only current-match champions preload. Animation resources are disposed when the feed clears, an entry expires or the page closes. Rewinding more than one second clears deduplication so future kills can appear again.

The converter supports --animation death in its own champions-death cache. Conversion output is captured to prevent verbose native logging blocking the pipe. Batch catalog conversion is optional, resumable and was stopped; not all 173 death clips have been validated. The current match's ten base champions were prepared, including a successful retry of Pantheon and Sett. This does not reproduce alternative skins or Riot particle shaders.

Evidence: worlds-v67/report.json, desktop.png, laptop.png, mobile.png, stats-detail.png, death-clip.png. Native Ashe death was rendered in Chromium/D3D11 using an isolated kill event and held its final pose; no real live kill or OBS output is certified. Read-only live QA could not complete because the game API on port 2999 stopped accepting connections during this task. Frontend build passed; lint has 12 existing warnings and no errors. Backend: 6 LoL and 8 champion-cache tests pass.


## v68: splash victim, larger inhibitor timers, independent camera read

Gameplay no longer imports gameplay-deaths.js, preloads models or starts death conversions. The killfeed victim is a static DDragon base-skin splash image. Previously prepared assets and the optional model API are preserved but are not used by this HUD.

Inhibitor chips now have 38px minimum height, 24px time text, an 18px icon and an explicit INHIB label. The current respawn remains event time + 300 seconds and disappears after respawn. Browser QA verifies chips stay above the player rows at desktop, laptop and portrait sizes.

The featured card no longer guesses the camera target from kills/CS. It resolves fresh confirmed camera names against unique player names, Riot IDs, aliases and champion keys. An unattached selected champion is labelled Seleccionado / camara libre; an unknown unit clears the player; no camera evidence means Sin jugador fijado. A confirmed row highlight uses that same resolved identity.

GET /api/lol/seguimiento reads only Replay API render/sequence, independently of Live Client stats and camera commands. The overlay polls it every 250ms without overlapping requests, aborts after 900ms and expires data after 1200ms. Late responses from a previous match/rewind are discarded. It stops polling when stats become stale. Camera read timeouts are 350ms per native request. Tracking.decorate no longer waits for the command lock, which can be held for seconds while setting or restoring a target; requested mode remains advisory, fresh client state confirms follow.

Verification: 21 tracking tests pass, including decorate returning immediately during a held command lock and retaining detached selection without claiming follow. Browser fixture QA passes all three sizes, splash with no model script/canvas, camera change while stats retain an old target, selection release, unknown unit and camera connection loss. Observed fixture update: 281ms (not a real-game latency claim). Artifacts: worlds-v68/. No active LoL process is currently available, so actual camera synchronization and OBS output remain unverified.

### Production correction, 2026-10-09

The actual OBS Gameplay browser source was still on v59. Updated only that existing source to v68, preserving its host/path and dimensions, refreshed its cache and read back the settings (`worlds-v68/production-source-update.json`). Replaced this session's verified preview server (`--lifespan off`) with `start-production.ps1 -SkipBuild`; normal startup now starts the camera watcher and serves the compiled frontend on port 8000.

Real-game testing exposed a false positive: `cameraAttached=true` with a selected unit in `top` mode did not move the gameplay camera. Follow now uses `fps`, with a 1900-unit elevation, 56-degree pitch and matching backward offset to retain an elevated gameplay view. Top-mode selection no longer qualifies as confirmed follow. Unique champion keys are preferred, canonical player names returned by the client are accepted, and confirmation waits for game ticks instead of accepting a POST echo. Manual fixation is maintained periodically, with existing replay/presentation/sequence guards; maintenance acknowledgement is never used as camera evidence.

33 tracking/replay tests pass. Actual OBS program frames verify champion centering for Trundle and a switch to Kayn. Those samples include dead champions and cannot alone establish movement. The Warwick samples do: `production-warwick-follow-1.png` shows Kxrmax recalling by Baron; `production-warwick-follow-2.png` shows the same champion centered at the red fountain after recall. Native camera position changes from approximately (4658,1832,7945) to (14340,2072,13108), and the featured card shows Kxrmax in both frames. Evidence is in `production-warwick-follow.json`. Left manual fixation on Kxrmax/Warwick for user review. OBS scene/program, streaming and recording controls were not changed. Automatic kill focus remains unverified in an actual new-kill test.

### v70: restored featured player and automatic follow, 2026-10-09

Superseded later that day: the user requested LoL's normal automatic camera. Production now uses `Tracking(replay, native_auto=True)`: automatic mode activates the native `focus` mode and never rotates players or overrides new kills. Manual fixation remains available. The panel help text reflects native ownership. Actual client readback across 12 seconds confirms `focus`, no selected player, no attachment, automatic enabled and empty requested target (`worlds-v70/native-auto.json`). The replay was left paused, so native movement during playback was not tested. Build passes; lint has no errors and 12 existing warnings; 39 tracking/replay-focus tests pass. The following rotation description records the earlier implementation, not current behavior.

The user canceled the native HUD crop prototype. Removed its OBS scene item, editor, API and implementation; restored the featured player card with encounter/series and next objective. The Gameplay scene retains its original capture and browser overlay. Prototype v69 artifacts are not the final design.

Automatic follow rotates living players every 8 seconds and prioritizes new kill authors for 4 seconds. Manual selection and replay/presentation guards remain. The featured card and highlighted row use confirmed native camera readings, never command acknowledgements. Signal loss now blocks fast camera refreshes until stats reconnect, preventing stale follow highlights from returning.

Verification: frontend build passes; lint has zero errors and 12 existing warnings. All 37 tracking/replay tests pass. Browser fixture QA passes desktop, laptop and mobile, including visible featured card, borders, objectives, inventory, CS, splash art and camera signal loss. No OBS mutations occur in fixture QA. Actual OBS source uses v70; `worlds-v70/production-tracking.json` records automatic changes from FENIXANDR3S to 4chan LH with confirmed attachment, while the replay stays paused at 564.5 seconds. `production-gameplay.png` shows 4chan LH centered and matching the featured card. Actual new-kill priority remains unverified; its behavior is covered by backend tests. Playback, streaming and recording were not changed.
