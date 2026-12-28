# World 3D

Walk, bike or fly through 39 real places, in the browser: 7 in Switzerland and 4 in Vietnam (Đà Nẵng, Huế, Phong Nha, Phú Yên) with real roads, water and buildings, and 28 mountains, fjords and coasts in Europe, Africa, Asia, the Americas and Oceania. English and Vietnamese.

Live: https://travel-ten-phi-38.vercel.app — the address holds the scene, for example `/#spiez/fly/sun`.

- `thuy-si-3d/` the static site, no build step. Run it with any web server, e.g. `python3 -m http.server -d thuy-si-3d`.
- `src/` the Python and C scripts that baked `thuy-si-3d/data/` (their input data is not included).
- `src/blender/` the models of the Niederhorn and the plants for every place, made in Blender: `pip install bpy`, then `python bough.py`, `ground.py`, `nature.py`, `layers.py`, `summit.py`.

While it runs, the page streams real aerial or satellite photographs and finer heights (`thuy-si-3d/js/photo.js`). Without those servers it falls back to the data in this repository.

- Heights: [Mapterhorn](https://mapterhorn.com/attribution).
- Photographs: © swisstopo, © IGN, © basemap.at, © GSI Japan, USGS, and [EOxCloudless 2024](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), which is CC BY-NC-SA 4.0: **non-commercial use only**.

Outside the Swiss and Vietnamese places there are no 3D buildings, and trees and routes are modelled. Vietnamese building heights are estimates, and only the largest and nearest footprints are drawn.

Data: Copernicus WorldDEM-90 © DLR e.V. and Airbus Defence and Space GmbH, © OpenStreetMap contributors (ODbL), ambientCG (CC0). See `thuy-si-3d/data/*/SOURCES.txt`.
