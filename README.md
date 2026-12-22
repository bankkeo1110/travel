# World 3D

Walk, bike or fly through 35 real places, in the browser: 7 in Switzerland with real paths, forests and buildings, and 28 mountains, fjords and coasts in Europe, Africa, Asia, the Americas and Oceania. English and Vietnamese.

Live: https://travel-ten-phi-38.vercel.app — the address holds the scene, for example `/#spiez/fly/sun`.

- `thuy-si-3d/` the static site, no build step. Run it with any web server, e.g. `python3 -m http.server -d thuy-si-3d`.
- `src/` the Python and C scripts that baked `thuy-si-3d/data/` (their input data is not included).

Outside the 7 Swiss places only the heights are real (about 90 m apart). Forest, rock, shorelines and routes are modelled, and there are no towns or roads.

Data: Copernicus WorldDEM-90 © DLR e.V. and Airbus Defence and Space GmbH, © OpenStreetMap contributors (ODbL), ambientCG (CC0), ez-tree (MIT). See `thuy-si-3d/data/*/SOURCES.txt`.
