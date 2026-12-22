# ADCT Church 3D Model Accuracy Audit

Generated from local GLBs and `parishes-adct.js` across **124** Archdiocese of Cape Town parishes.
This directory stores supplementary reference and review artifacts; raw Google Maps / Earth imagery is reference-only and never shipped as textures or baked meshes (see [docs/PARISH-INTAKE.md](../docs/PARISH-INTAKE.md)).

## 1. Fleet Summary

| Metric | Count |
| --- | ---: |
| Total parishes audited | 124 |
| High priority review | 19 |
| Medium priority review | 59 |
| Low priority review | 46 |
| OpenStreetMap footprints (`osm_building`) | 94 |
| Satellite-segmented footprints (`satellite_segmentation`) | 30 |
| Pre-seeded / saved overrides (`model-overrides.json`) | 18 |
| Parishes with external GIS reference merged | 115 |

### Flag Breakdown

| Flag | Severity | Count | Meaning |
| --- | --- | ---: | --- |
| `default-fallback-rect` | high | 14 | Uses generic ~9.96m x 22.02m rectangular fallback footprint instead of mapped building outline. |
| `skewed-axis` | high | 3 | Footprint edges are rotated >5 deg relative to local X/Z axes; axis-aligned roof generators slice diagonally. |
| `floating-cross` | high | 0 | Mat_Cross primitive (or a Mat_Gold bell with no belfry above it) sits >0.25m above or completely off supporting roof/tower geometry. |
| `other-denomination-building` | high | 0 | Parish pin falls inside a building OpenStreetMap tags as a non-Catholic church; the pin or footprint is probably wrong. |
| `bbox-center-outside` | high | 3 | Concave/U-shaped/L-shaped footprint whose bounding-box midpoint falls outside the building polygon. |
| `satellite-footprint` | medium | 30 | Footprint came from satellite segmentation rather than an OpenStreetMap building outline. |
| `complex-footprint-wings` | medium | 4 | Low rectangular fill ratio (<0.55); footprint may merge church nave with parish hall or presbytery. |
| `area-outlier` | medium | 8 | Unusually small chapel (<120 m2) or very large footprint (>1100 m2) worth verifying against aerial view. |
| `roof-height-delta` | medium | 26 | Measured GLB Exterior_Roof peak differs from specs.ridgeH by more than 2.5 m. |
| `lidar-height-delta` | medium | 12 | City of Cape Town 2023 LiDAR building height (at pin) differs from modeled eave/ridge midpoint by >3.0 m. |
| `lidar-area-mismatch` | medium | 31 | City of Cape Town 2023 LiDAR building area differs by >45% or <0.65x from modeled polygon area (missing wing or merged hall). |
| `pin-off-building` | medium | 17 | Parish lat/lon falls outside all returned CCT LiDAR, CCT Photogrammetry, and OSM building polygons. |
| `default-bearing-90` | low | 17 | Bearing is exactly 90.0 deg (common on unoriented fallback footprints; verify sanctuary/entrance direction). |
| `simple-rect-footprint` | low | 46 | Footprint has <=4 vertices; check whether real building has apses, transepts, or side wings. |
| `missing-interior-colors` | low | 51 | No interior wood/glass/floor/ceiling palette extracted in catalog colors object. |

## 2. High-Priority Geometric Defects

### 2a. Skewed-Axis Footprints (3)

Polygons whose dominant edges are rotated >5 deg off the local X/Z axes cause axis-aligned gable/stepped-monopitch roof extrusion to slice diagonally across the building:

| Parish | Slug | Skew (deg) | Coherence | Vertices | Roof Type |
| --- | --- | ---: | ---: | ---: | --- |
| Constantia: Our Lady of the Visitation | `constantia_our_lady_of_the_visitation` | 31 | 1 | 30 | stepped_monopitch |
| Cathedral: St Mary of the Flight into Egypt | `cathedral_st_mary_of_the_flight_into_egypt` | 22.6 | 0.72 | 28 | gable |
| Vredenburg: St Jude | `vredenburg_st_jude` | 9.4 | 0.62 | 7 | hip |

### 2b. Floating / Detached Crosses (0)

`Mat_Cross` primitives whose XZ center has >0.25 m vertical clearance above (or misses) supporting `Exterior_*` geometry. The exporter reseats these; run `python export-adct-parishes.py --reseat-crosses` if any appear.

| Parish | Slug | Cross minY (m) | Support Y (m) | Gap (m) | Roof Type |
| --- | --- | ---: | ---: | ---: | --- |

### 2c. Generic ~9.96 x 22.02 m Fallback Rectangles (14)

These parishes received an unoriented placeholder rectangle (`bearing = 90.0` or generic dimensions) and need real footprints + bearings from OpenStreetMap, Cape Town aerials, or Google Earth:

| Parish | Slug | Deanery | Bearing (deg) | Google Earth 3D |
| --- | --- | --- | ---: | --- |
| Bredasdorp | `bredasdorp` | Overberg / Rural | 90 | [Open Earth](https://earth.google.com/web/@-34.535028,20.039857,40a,110d,35y,90h,55t,0r) |
| Caledon | `caledon` | Overberg / Rural | 90 | [Open Earth](https://earth.google.com/web/@-34.231277,19.428715,40a,110d,35y,90h,55t,0r) |
| Clanwilliam | `clanwilliam` | West Coast | 90 | [Open Earth](https://earth.google.com/web/@-32.181677,18.892231,40a,110d,35y,90h,55t,0r) |
| Crossroads (Lower): Our Lady Queen of Africa | `crossroads_lower_our_lady_queen_of_africa` | Cape Town Metro | 90 | [Open Earth](https://earth.google.com/web/@-34.009546,18.619151,40a,110d,35y,90h,55t,0r) |
| Graafwater: St Augustine | `graafwater_st_augustine` | West Coast | 90 | [Open Earth](https://earth.google.com/web/@-32.15478,18.603215,40a,110d,35y,90h,55t,0r) |
| Greyton | `greyton` | Overberg / Rural | 90 | [Open Earth](https://earth.google.com/web/@-34.048316,19.610591,40a,110d,35y,90h,55t,0r) |
| Koelenhof: Holy Spirit | `koelenhof_holy_spirit` | Cape Town Metro | 90 | [Open Earth](https://earth.google.com/web/@-33.870276,18.830789,40a,110d,35y,90h,55t,0r) |
| Laingville: St Peter the Fisherman | `laingville_st_peter_the_fisherman` | Cape Town Metro | 90 | [Open Earth](https://earth.google.com/web/@-32.789071,18.061915,40a,110d,35y,90h,55t,0r) |
| Lavistown: St Martin de Porres | `lavistown_st_martin_de_porres` | Central | 90 | [Open Earth](https://earth.google.com/web/@-33.952092,18.579307,40a,110d,35y,90h,55t,0r) |
| Lingalethu | `lingalethu` | Cape Town Metro | 90 | [Open Earth](https://earth.google.com/web/@-33.4682,18.7291,40a,110d,35y,90h,55t,0r) |
| Masiphumelele: Bl. Isidore Bakanja | `masiphumelele_bl_isidore_bakanja` | Cape Town Metro | 90 | [Open Earth](https://earth.google.com/web/@-34.127068,18.378353,40a,110d,35y,90h,55t,0r) |
| Ottery: Chapel of Ease | `ottery_chapel_of_ease` | Constantiaberg | 90 | [Open Earth](https://earth.google.com/web/@-34.009562,18.503625,40a,110d,35y,90h,55t,0r) |
| Paarl: St Augustine | `paarl_st_augustine` | Northern | 90 | [Open Earth](https://earth.google.com/web/@-33.733244,18.964667,40a,110d,35y,90h,55t,0r) |
| Wallacedene: St Elizabeth | `wallacedene_st_elizabeth` | Cape Town Metro | 90 | [Open Earth](https://earth.google.com/web/@-33.853356,18.745939,40a,110d,35y,90h,55t,0r) |

### 2d. Concave / Multi-Wing Footprints (6)

| Parish | Slug | Area (m2) | Fill Ratio | BBox Center Inside | Notes |
| --- | --- | ---: | ---: | --- | --- |
| Delft: Jubilee Church of St Lawrence | `delft_jubilee_church_of_st_lawrence` | 652.6 | 0.78 | no | bbox-center-outside, missing-interior-colors |
| Montana: St Joseph's Home | `montana_st_joseph_s_home` | 504.6 | 0.54 | yes | complex-footprint-wings, roof-height-delta, lidar-height-delta, lidar-area-mismatch, missing-interior-colors |
| Sea Point: Our Lady of Good Hope | `sea_point_our_lady_of_good_hope` | 1319 | 0.47 | yes | complex-footprint-wings, area-outlier, roof-height-delta, lidar-height-delta, lidar-area-mismatch |
| Stellenbosch: St Nicholas | `stellenbosch_st_nicholas` | 342.9 | 0.9 | no | bbox-center-outside, pin-off-building |
| Vredenburg: St Jude | `vredenburg_st_jude` | 591.1 | 0.5 | yes | skewed-axis, complex-footprint-wings |
| Westridge: St John Bosco | `westridge_st_john_bosco` | 782.5 | 0.49 | no | bbox-center-outside, complex-footprint-wings, lidar-height-delta, lidar-area-mismatch, missing-interior-colors |

### 2e. Pins on Another Denomination's Church (0)

Someone who knows the parish should confirm where it actually worships before the model is rebuilt:

| Parish | Slug | OSM Building | Denomination | Model Area (m2) | OSM Area (m2) | Google Maps |
| --- | --- | --- | --- | ---: | ---: | --- |

### 2f. Parishes Without Their Own Church (3)

Recorded in `shared-buildings.json`. These are not flagged for standing on another church, and a stand-in for an unknown building stays low priority:

| Parish | Slug | Status | Note |
| --- | --- | --- | --- |
| Caledon | `caledon` | unknown | No church of its own. This model is a stand-in; the building used is not known. |
| Franschhoek | `franschhoek` | shared | No church of its own. Probably uses the Methodist church building. |
| Sir Lowry's Pass Village | `sir_lowry_s_pass_village` | shared | Uses the Anglican chapel's building. |

## 3. Open GIS Cross-Check (City of Cape Town 2023 LiDAR & OSM)

Cross-checked against City of Cape Town Layer 11 (2023 LiDAR nDSM), Layer 2 (Photogrammetry footprints), and OpenStreetMap API v0.6 (`parishes/gis-reference.json`):

| Open GIS Metric | Count |
| --- | ---: |
| Parishes with GIS data merged | 115 |
| Pin inside CCT 2023 LiDAR building (Layer 11) | 87 |
| Pin inside CCT Photogrammetry building (Layer 2) | 50 |
| Matched OpenStreetMap building | 109 |
| Satellite / fallback parishes with a nearby GIS outline | 21 |
| ...confirmed as the Catholic church by OSM | 7 |

### 3a. Largest 2023 LiDAR Height Discrepancies (Top 20)

| Parish | Slug | Modeled Eave / Ridge (m) | 2023 LiDAR H (m) | Delta vs Mid (m) |
| --- | --- | --- | ---: | ---: |
| Sea Point: Our Lady of Good Hope | `sea_point_our_lady_of_good_hope` | 6.5 / 11.5 | 25.1 | 16.1 |
| Tamboerskloof: Villa Maria | `tamboerskloof_villa_maria` | 4.5 / 7.2 | 11.5 | 5.65 |
| Vredehoek: Most Sacred Heart of Jesus (Nazareth House) | `vredehoek_most_sacred_heart_of_jesus_nazareth_house` | 6.5 / 10.5 | 12.7 | 4.2 |
| Goodwood: St Joseph | `goodwood_st_joseph` | 6.2 / 11.5 | 5.1 | -3.75 |
| Montana: St Joseph's Home | `montana_st_joseph_s_home` | 5.8 / 9.2 | 3.8 | -3.7 |
| Mowbray: St Patrick | `mowbray_st_patrick` | 6.8 / 11.2 | 5.3 | -3.7 |
| Somerset West: St Paul | `somerset_west_st_paul` | 6.5 / 11 | 5.1 | -3.65 |
| Kommetjie: St Norbert | `kommetjie_st_norbert` | 5.8 / 9.2 | 11 | 3.5 |
| Matroosfontein: Holy Trinity | `matroosfontein_holy_trinity` | 6.5 / 11.5 | 5.5 | -3.5 |
| Westridge: St John Bosco | `westridge_st_john_bosco` | 5.2 / 8.5 | 3.4 | -3.45 |
| Wynberg: Corpus Christi | `wynberg_corpus_christi` | 7.5 / 14 | 7.4 | -3.35 |
| Brackenfell: All Saints | `brackenfell_all_saints` | 5.2 / 9.8 | 4.3 | -3.2 |
| Hanover Park: Our Lady of the Rosary | `hanover_park_our_lady_of_the_rosary` | 5.2 / 9.8 | 4.5 | -3 |
| Constantia: Our Lady of the Visitation | `constantia_our_lady_of_the_visitation` | 5.5 / 11 | 5.3 | -2.95 |
| Retreat: Our Lady of Perpetual Help | `retreat_our_lady_of_perpetual_help` | 6.5 / 11 | 5.8 | -2.95 |
| Plumstead: St Pius X | `plumstead_st_pius_x` | 5.8 / 11.2 | 5.6 | -2.9 |
| Tableview: Church of the Resurrection | `tableview_church_of_the_resurrection` | 5.8 / 9.2 | 4.6 | -2.9 |
| Cathedral: St Mary of the Flight into Egypt | `cathedral_st_mary_of_the_flight_into_egypt` | 9.5 / 16 | 15.6 | 2.85 |
| Belgravia: Regina Caeli | `belgravia_regina_caeli` | 5.5 / 9 | 4.5 | -2.75 |
| Maitland: St John's | `maitland_st_john_s` | 5.5 / 9 | 4.5 | -2.75 |

### 3b. Footprint Area Discrepancies vs 2023 LiDAR (31)

| Parish | Slug | Modeled Area (m2) | LiDAR Area (m2) | Ratio (LiDAR / Model) |
| --- | --- | ---: | ---: | ---: |
| Montana: St Joseph's Home | `montana_st_joseph_s_home` | 504.6 | 11147.4 | 22.09 |
| Tamboerskloof: Villa Maria | `tamboerskloof_villa_maria` | 90.9 | 1297.6 | 14.28 |
| Wynberg: St Dominic | `wynberg_st_dominic` | 287.5 | 3011.6 | 10.48 |
| Claremont: St Ignatius | `claremont_st_ignatius` | 378.3 | 3480 | 9.2 |
| Vredehoek: Most Sacred Heart of Jesus (Nazareth House) | `vredehoek_most_sacred_heart_of_jesus_nazareth_house` | 597.2 | 4433.1 | 7.42 |
| Sea Point: Our Lady of Good Hope | `sea_point_our_lady_of_good_hope` | 1319 | 6891.7 | 5.22 |
| Maitland: St John's | `maitland_st_john_s` | 245.7 | 1209.8 | 4.92 |
| Goodwood: St Joseph | `goodwood_st_joseph` | 426.7 | 1356.2 | 3.18 |
| Bergvliet: Holy Redeemer | `bergvliet_holy_redeemer` | 731.9 | 2196.5 | 3 |
| Kommetjie: St Norbert | `kommetjie_st_norbert` | 490.4 | 1385.6 | 2.83 |
| Lavistown: St Martin de Porres | `lavistown_st_martin_de_porres` | 219.4 | 613.1 | 2.79 |
| Strandfontein: St Philip | `strandfontein_st_philip` | 280.1 | 766.4 | 2.74 |
| Simon's Town: Ss Simon & Jude | `simon_s_town_ss_simon_jude` | 165.2 | 437.3 | 2.65 |
| Durbanville: Our Lady of Perpetual Help | `durbanville_our_lady_of_perpetual_help` | 548 | 1220.4 | 2.23 |
| Retreat: Our Lady of Perpetual Help | `retreat_our_lady_of_perpetual_help` | 389.9 | 800.6 | 2.05 |
| Plumstead: St Pius X | `plumstead_st_pius_x` | 510.9 | 1031.4 | 2.02 |
| Wynberg: Corpus Christi | `wynberg_corpus_christi` | 725.2 | 1449.1 | 2 |
| Green Point: Sacred Heart | `green_point_sacred_heart` | 857.9 | 1612.7 | 1.88 |
| Westridge: St John Bosco | `westridge_st_john_bosco` | 782.5 | 141.9 | 0.18 |
| Matroosfontein: Holy Trinity | `matroosfontein_holy_trinity` | 637.2 | 1144.8 | 1.8 |
| Langa: St Anthony | `langa_st_anthony` | 540.5 | 967.1 | 1.79 |
| Belhar: Ss John & Paul | `belhar_ss_john_paul` | 1140.5 | 321 | 0.28 |
| Athlone: St Mary of the Angels | `athlone_st_mary_of_the_angels` | 511.5 | 822 | 1.61 |
| Masiphumelele: Bl. Isidore Bakanja | `masiphumelele_bl_isidore_bakanja` | 219.5 | 347.2 | 1.58 |
| Mfuleni: St Matthias | `mfuleni_st_matthias` | 428.3 | 195.1 | 0.46 |
| Kuils River: St Ninian | `kuils_river_st_ninian` | 548.3 | 837.9 | 1.53 |
| Scottsdene: St Owen | `scottsdene_st_owen` | 572.6 | 267.8 | 0.47 |
| Elsie's River: St Clare | `elsie_s_river_st_clare` | 549.1 | 268.2 | 0.49 |
| Kleinvlei: St Catherine of Siena | `kleinvlei_st_catherine_of_siena` | 662.4 | 341 | 0.51 |
| St James: St James | `st_james_st_james` | 244.9 | 364.7 | 1.49 |
| Parkwood Estate: St Gerard | `parkwood_estate_st_gerard` | 893.2 | 538.7 | 0.6 |

### 3c. GIS Outlines for Satellite / Fallback Parishes (21)

Only the **7 confirmed** outlines are safe to use as they are. The **7 unconfirmed** ones need a look at aerial or street imagery first. The **7 rejected** ones are a different building.

| Parish | Slug | Grade | Why | Current Area (m2) | LiDAR Area (m2) | OSM Area (m2) |
| --- | --- | --- | --- | ---: | ---: | ---: |
| Betty's Bay: Our Lady of Montserrat | `betty_s_bay_our_lady_of_montserrat` | confirmed | OSM names it Catholic Church - Our Lady of Montserrat | 229 | — | 223.1 |
| Lambert's Bay: St Bartholomew | `lambert_s_bay_st_bartholomew` | confirmed | OSM names it St Bartholomew Cath. Church | 451.8 | — | 334.7 |
| Langebaan: Star of the Sea | `langebaan_star_of_the_sea` | confirmed | OSM names it Star of the Sea Cath. Church | 186.4 | — | 298.6 |
| Mbekweni: St Charles Lwanga | `mbekweni_st_charles_lwanga` | confirmed | OSM names it St Charles Lwanga Cath. Church | 339.9 | — | 351.7 |
| Paarl East (Huguenot): Our Lady of Divine Love | `paarl_east_huguenot_our_lady_of_divine_love` | confirmed | OSM names it Our Lady of Divine Love Catholic Church | 133.2 | — | 430.1 |
| Paarl: St Augustine | `paarl_st_augustine` | confirmed | OSM names it St. Augustine's Catholic Church | 219.4 | — | 390.3 |
| Zwelihle: Martyrs of Africa | `zwelihle_martyrs_of_africa` | confirmed | OSM names it Martyrs of Africa Catholic Church | 244.5 | — | 312.1 |
| Crossroads (Old): St Josephine Bakhita | `crossroads_old_st_josephine_bakhita` | unconfirmed | Pin is on it, but nothing identifies it as the church | 167.7 | 132.5 | — |
| Lavistown: St Martin de Porres | `lavistown_st_martin_de_porres` | unconfirmed | Pin is on it, but nothing identifies it as the church | 219.4 | 613.1 | 571.6 |
| Makhaza: All Saints | `makhaza_all_saints` | unconfirmed | Pin is on it, but nothing identifies it as the church | 202.6 | 183.6 | 176.1 |
| Malmesbury: St Francis de Sales | `malmesbury_st_francis_de_sales` | unconfirmed | Pin is on it, but nothing identifies it as the church; OSM tags it building=house | 178.3 | — | 200.3 |
| Masiphumelele: Bl. Isidore Bakanja | `masiphumelele_bl_isidore_bakanja` | unconfirmed | Pin is on it, but nothing identifies it as the church | 219.5 | 347.2 | 389.5 |
| Parkwood Estate: St Gerard | `parkwood_estate_st_gerard` | unconfirmed | Pin is on it, but nothing identifies it as the church | 893.2 | 538.7 | — |
| Sir Lowry's Pass Village | `sir_lowry_s_pass_village` | unconfirmed | Pin is on it, but nothing identifies it as the church | 124.7 | 118.5 | — |
| Bredasdorp | `bredasdorp` | rejected | OSM building is All Saints Anglican Church (anglican) | 219.5 | — | 239.4 |
| Caledon | `caledon` | rejected | OSM building is NG Caledon Moedergemeente (dutch_reformed) | 219.5 | — | 901.1 |
| Clanwilliam | `clanwilliam` | rejected | Pin is not on it (10.9 m away, 163.1 m2) | 219.4 | — | 163.1 |
| Cloetesville: All Saints | `cloetesville_all_saints` | rejected | OSM building is All Saints Anglican Church (anglican) | 292.4 | — | 492.7 |
| Crossroads (Lower): Our Lady Queen of Africa | `crossroads_lower_our_lady_queen_of_africa` | rejected | Pin is not on it (14.6 m away, 24.4 m2) | 219.4 | 24.4 | — |
| Ottery: Chapel of Ease | `ottery_chapel_of_ease` | rejected | Pin is not on it (42.9 m away, 261.5 m2) | 219.4 | 261.5 | — |
| Wallacedene: St Elizabeth | `wallacedene_st_elizabeth` | rejected | Pin is not on it (4.6 m away, 6.5 m2) | 219.4 | 6.5 | — |

### 3d. Off-Building Pins (17)

| Parish | Slug | Nearest CCT Dist (m) | Nearest OSM Dist (m) | Google Maps |
| --- | --- | ---: | ---: | --- |
| Betty's Bay: Our Lady of Montserrat | `betty_s_bay_our_lady_of_montserrat` | — | near | [Check Pin](https://www.google.com/maps/@-34.352027,18.930552,95m/data=!3m1!1e3) |
| Bredasdorp | `bredasdorp` | — | near | [Check Pin](https://www.google.com/maps/@-34.535028,20.039857,95m/data=!3m1!1e3) |
| Clanwilliam | `clanwilliam` | — | near | [Check Pin](https://www.google.com/maps/@-32.181677,18.892231,95m/data=!3m1!1e3) |
| Cloetesville: All Saints | `cloetesville_all_saints` | — | near | [Check Pin](https://www.google.com/maps/@-33.904751,18.848912,95m/data=!3m1!1e3) |
| Crossroads (Lower): Our Lady Queen of Africa | `crossroads_lower_our_lady_queen_of_africa` | 14.6 | none | [Check Pin](https://www.google.com/maps/@-34.009546,18.619151,95m/data=!3m1!1e3) |
| Graafwater: St Augustine | `graafwater_st_augustine` | — | none | [Check Pin](https://www.google.com/maps/@-32.15478,18.603215,95m/data=!3m1!1e3) |
| Greyton | `greyton` | — | none | [Check Pin](https://www.google.com/maps/@-34.048316,19.610591,95m/data=!3m1!1e3) |
| Koelenhof: Holy Spirit | `koelenhof_holy_spirit` | — | none | [Check Pin](https://www.google.com/maps/@-33.870276,18.830789,95m/data=!3m1!1e3) |
| Laaiplek: St Helena | `laaiplek_st_helena` | — | none | [Check Pin](https://www.google.com/maps/@-32.774272,18.153897,95m/data=!3m1!1e3) |
| Laingville: St Peter the Fisherman | `laingville_st_peter_the_fisherman` | — | none | [Check Pin](https://www.google.com/maps/@-32.789071,18.061915,95m/data=!3m1!1e3) |
| Lingalethu | `lingalethu` | — | none | [Check Pin](https://www.google.com/maps/@-33.4682,18.7291,95m/data=!3m1!1e3) |
| Ottery: Chapel of Ease | `ottery_chapel_of_ease` | 42.9 | none | [Check Pin](https://www.google.com/maps/@-34.009562,18.503625,95m/data=!3m1!1e3) |
| Piketberg | `piketberg` | — | none | [Check Pin](https://www.google.com/maps/@-32.898185,18.759347,95m/data=!3m1!1e3) |
| Saldanha: Mother of Mercy | `saldanha_mother_of_mercy` | — | none | [Check Pin](https://www.google.com/maps/@-33.006474,17.945447,95m/data=!3m1!1e3) |
| Stellenbosch: St Nicholas | `stellenbosch_st_nicholas` | — | near | [Check Pin](https://www.google.com/maps/@-33.929832,18.856089,95m/data=!3m1!1e3) |
| Villiersdorp: St Barnabas | `villiersdorp_st_barnabas` | — | none | [Check Pin](https://www.google.com/maps/@-33.990196,19.285732,95m/data=!3m1!1e3) |
| Wallacedene: St Elizabeth | `wallacedene_st_elizabeth` | 4.6 | none | [Check Pin](https://www.google.com/maps/@-33.853356,18.745939,95m/data=!3m1!1e3) |

## 4. Visual Thumbnail Spot-Check Notes

Defects seen in renders of the exported GLBs that need the source generator (`adct_archive/v2_archive`) to fix:
- **Cathedral (`cathedral_st_mary_of_the_flight_into_egypt`)**: 22.6 deg rotated polygon makes the roof and crenellated parapet slice diagonally; the rose window hangs 1.8 m off the wall.
- **Constantia (`constantia_our_lady_of_the_visitation`)**: 31.0 deg rotated polygon makes the stepped monopitch bands run diagonally across the wings.
- **Vredenburg (`vredenburg_st_jude`)**: L-shaped polygon (`fillRatio` 0.50, 9.4 deg skew).
- **Delft (`delft_jubilee_church_of_st_lawrence`)**: one wing has a floor but no walls or roof; 13 of its 70 windows hang in the air.
- **Woodstock (`woodstock_st_agnes`)** and **Wynberg (`wynberg_corpus_christi`)**: rose window hangs 2.9 m and 1.4 m off the wall; Woodstock's roof also has an open slot between the nave and side wing.
- **Bonteheuwel (`bonteheuwel_st_matthew`)**: front porch stands apart from the building.
- **Sea Point (`sea_point_our_lady_of_good_hope`)**: 1319.0 m2 multi-wing complex (`fillRatio` 0.47); check whether adjoining wings are parish hall / school buildings.

## 5. PC Workflow: Enriching & Reviewing Against Google 3D / Open GIS

1. **Fetch measured Cape Town 2023 LiDAR building heights + Photogrammetry footprints + OpenStreetMap tags:**
   ```bash
   node fetch-parish-gis-reference.cjs --resume
   ```
   This writes `parishes/gis-reference.json` and automatically re-runs `node audit-parish-models.cjs` to update `model-audit.json`, `model-audit-data.js`, and this report.
2. **Inspect models side-by-side against Google Earth / Google 3D / Street View:**
   ```bash
   python3 -m http.server 8000
   ```
   Open `http://localhost:8000/parish-audit.html`.
   - Use **Open Google Earth 3D** / **Street View** links (zero API key required, synced to camera heading), or paste a Google Maps JS API key locally in the **Google 3D Live** tab to orbit the photorealistic 3D building beside the `.glb`.
   - Record height, roof type, tower, bearing, color, or footprint fixes and click **Export model-overrides.json** to save `parishes/model-overrides.json`.
3. **Feed overrides back into `adct_archive/v2_archive` and re-export:**
   Apply `parishes/model-overrides.json` in the source generator on your PC, then run `python export-adct-parishes.py`, `node generate-parish-thumbs.mjs`, and `node audit-parish-models.cjs`.
