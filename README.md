# Switzerland 3D

Walk, bike or fly through real places in Switzerland, in the browser. English and Vietnamese.

Live: https://travel-ten-phi-38.vercel.app — the address holds the scene, for example `/#spiez/fly/sun`.

- `thuy-si-3d/` the static site, no build step. Run it with any web server, e.g. `python3 -m http.server -d thuy-si-3d`.
- `src/` the Python and C scripts that baked `thuy-si-3d/data/` (their input data is not included).

Data: Copernicus WorldDEM-90 © DLR e.V. and Airbus Defence and Space GmbH, © OpenStreetMap contributors (ODbL), ambientCG (CC0), ez-tree (MIT). See `thuy-si-3d/data/*/SOURCES.txt`.
