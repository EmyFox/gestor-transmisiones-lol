# OBS FOX — Cabina

Skill: project-local `.agents/skills/ui-ux-pro-max/SKILL.md`.
Search reviewed: `broadcast operations dashboard dark --design-system --density 7`
and `conditional controls state --stack react`.

The operations pattern matched the product: scannable state, explicit telemetry,
keyboard control and progressive disclosure. The landing-page sections, glass
effects, green CTA and proposed web fonts did not fit a broadcast console; retain
FOX orange, neutral surfaces and the already installed Geist family instead.
This document records that deliberate adaptation rather than an unverified copy
of the generated recommendations.

## Structure

1. Program and preview state, take and cut; labels distinguish program from
   active streaming. There are no duplicate video previews (operate video in OBS).
2. Compact scene rundown, sorted in show order; selection prepares preview only.
3. Quick operations: event/kill replay, player camera and series score.
4. Scene context: explicit preview/program choice, default preview. Only controls
   for that actual OBS scene mount. The rapid operation tools remain independent.
5. Setup: OBS connection, scene creation, cameras and analysts, analysis/manual
   picks, branding/cinta/sponsors, BO and series reset.
6. Escaleta: ordered cues with notes and estimated duration, persisted in the
   browser. Cue states are annotations; they never change PGM or take a scene.
7. Comprobación previa: automatic read-only checks separated from human review.
   Dry-run mode blocks every API mutation and says so; reads stay real.

## Interaction

- Shared scene configuration can affect both program and preview. Explain this
  especially when both point to the same scene; this is not isolated staging.
- Reading state is passive: `GET /api/obs/state` never moves scenes, sources or
  cameras. Camera reframing is the explicit action
  `POST /api/obs/camaras/revisar` and reports its result in the state.
- A persistent recovery strip lives in the shell, not inside Cabina: camera
  restore and return from an active replay/presentation survive navigation,
  tool changes and a disconnected OBS. It reports the age of the last read.
- Stale data never enables an action. If the match read fails or ages out,
  replay launches are disabled while normal cut/return controls stay available.
- Replay rows select a target; launching is a separate explicit action that shows
  time and participants. Selection is by event id, survives new events and is
  cleared by a match restart.
- Camera distinguishes the requested target from the camera confirmed by the
  client. Automatic mode never claims a fixed camera, and confirmation expires.
- Escaleta cues are notes for the operator. Reordering or marking a cue does not
  touch scene hotkeys, preview or program.
- Dry-run mode blocks all API mutations with an explicit message and a persistent
  banner; it is not a fixture transport and must never be presented as a
  rehearsal with OBS or LoL.
- Missing telemetry is shown as «No disponible», never as zero or a fake meter.
- `OBS FOX | Paneles` is internal infrastructure: it is excluded from the
  rundown, numeric shortcuts and every preview/program endpoint. Foreign scenes
  are reported for classification instead of being silently offered.
- Commands report a phase: sending, accepted, confirmed, failed or unknown. A
  lost readback after an accepted order is `unknown`, never success.
- At the same preview/program scene, take and cut are disabled; the backend also
  rejects taking the scene that is already in program.
- Numeric keys prepare preview; Enter transitions and C cuts. Do not intercept
  typing, interactive controls, modifier combinations or repeated keystrokes.
- Keep previous confirmation for starting/stopping actual transmission/recording.
- Only an explicit user interaction changes scene/output/transition configuration;
  mounting the console performs read-only queries.

## Visual contract

Use `--ui-*` semantic tokens; dark by default, stored light-mode preference.
Orange identifies operation/selection, red program/recording, green preview;
always pair color with text. Dark orange buttons use dark text for contrast.
Use existing Lucide icons, visible focus, adequate targets, reduced motion.
Avoid repeated setup descriptions, technical diagnostics and credential status
in the operational desk. Put optional startup/presentation controls in disclosure.

Desktop: stable scene column and two operation/context columns when space permits;
stack the last two at medium widths. Mobile: scrollable navigation, bounded scene
list and stacked cards; no document horizontal overflow.

## Verification

`npm run build` and `npm run lint` inside `frontend`.
Run `.venv/Scripts/python.exe docs/qa/cabina_visual.py` for read-only connected
rendered checks and `docs/qa/cabina_behavior.py` for intercepted interaction checks.
Safety and design evidence:

- `docs/qa/control_panel_safety.py` — passive reading, stale data, global
  recovery, internal scenes, history and 1366/375 layout, all intercepted.
- `docs/qa/sistema_estados.py` — states catalog, keyboard focus, dialog focus and
  Escape, two themes.
- `docs/qa/contrast_check.py` — WCAG ratios per token pair and theme.
- `docs/qa/paneles_behavior.py` — existing panel contracts without mutations.

Referencia visual: `/sistema/estados` (lazy, outside the operational navigation).

These do not certify a physical LoL camera, on-air output or complete live
broadcast rehearsal.
