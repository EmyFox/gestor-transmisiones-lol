# OBS FOX — frontend and broadcast controls

For interface changes, use the local UI/UX skill if present at
`.agents/skills/ui-ux-pro-max/SKILL.md` (not versioned). Read
`design-system/obs-fox-cabina/MASTER.md` before changing Cabina, and keep
`docs/funciones.md` / `docs/desarrollo.md` up to date when behavior changes.

- Cabina operates the show. Preparation belongs in Configuración.
- Use actual OBS program/preview state to select contextual controls. Selecting a
  control context must not activate, cut, or transition a scene.
- Keep scene selection, event/kill replay, camera and series controls accessible.
- Always retain a route back to the live feed during a replay or presentation.
- Protect form typing, native button activation and system shortcuts from global
  scene hotkeys. Disable take/cut without studio mode or a different preview.
- Preserve existing API contracts and changes already present in the checkout.
- Verify the rendered UI at desktop and mobile sizes. Mock/intercept mutations
  for automated interaction QA. Label read-only connected OBS checks separately
  from actual broadcast/game verification.
- Build and lint from `frontend`. Browser QA scripts live in `docs/qa`.
