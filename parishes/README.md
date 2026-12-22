# Parish source data

One folder per parish, prepared with `node parish-intake.cjs` following
[docs/PARISH-INTAKE.md](../docs/PARISH-INTAKE.md).

```
parishes/
  review-index.js          generated; read by parish-review.html
  MODEL-AUDIT.md           generated model accuracy audit report across all 124 ADCT GLBs
  model-audit.json         generated geometric/metadata audit JSON (audit-parish-models.cjs)
  model-audit-data.js      generated classic-script audit bundle read by parish-audit.html
  model-overrides.json     visual/geometric correction overrides for adct_archive regeneration
  shared-buildings.json    parishes that use another church's building or have none known
  gis-reference.json       optional PC-fetched City of Cape Town 2023 LiDAR & OSM 3D reference
  <parish-id>/
    spec.json              measurements and descriptions (parish spec v1)
    manifest.json          every source file with status and reasons
    profile.draft.json     generated ChurchProfiles v1 draft
    profile-report.json    clamps, gaps and limitations of the draft
    README.md              parish summary written at the end
    source/                unchanged copies of the originals
    derived/               resized, metadata-free JPEGs for review
    review/queue.json      open review items (generated)
    review/decisions.json  every human decision applied so far
```

This data is reference material for building parish layouts. It is not loaded
by the simulator, and Street View or satellite images must not be used as
textures.

For side-by-side 3D model accuracy checks against Google Earth / Google 3D /
open GIS measurements, run `node audit-parish-models.cjs` (and optionally
`node fetch-parish-gis-reference.cjs --resume` on a machine with internet access),
then open `parish-audit.html` over a local HTTP server.

