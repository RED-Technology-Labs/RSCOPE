# 3D engine

React Three Fiber hosts Three.js and Drei camera controls. Geographic coordinates map to positions on a sphere. Natural Earth geometry comes from the bundled world-atlas package. GeoIP points indicate approximate public-IP locations and arcs illustrate relationships. Camera controls support orbit, pan, zoom and reset. Keep rendering offline, limit DPR and use frame callbacks for scene animation. Isometric views should show logical evidence without implying physical topology.

Detailed land and country boundaries use the 1:50m Natural Earth topology distributed by world-atlas. City points come from the Natural Earth 5.1.2 populated places simple dataset, reduced to label, country, coordinates, capital flag and scale rank. Natural Earth data is public domain. [Dataset](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-populated-places/) [Terms](https://www.naturalearthdata.com/about/terms-of-use/)

The globe uses a 4K land mask, mipmaps, anisotropic filtering, antialiasing and metallic shading with shallow coastal relief. The vector border layer appears at medium range. Country labels use capital positions as anchors. Close zoom shows cities. Screen-space collision checks, hemisphere culling and a visible label cap keep the viewport legible.

The isometric scene uses a stable orthographic camera, projected labels and contact shadows. It presents observed domain, resolver, address and HTTP nodes. A dashed edge marks indicative header-only proxy evidence. A graph limits visible addresses to 18 to keep the scene legible. The header retains the complete observed address list.


The dedicated 3D Timeline uses orthographic orbit controls and an event-time axis. Collector branches use separate lanes. Platforms grow into view as the playhead reaches their start events, and particles trace active intervals. Stage selection exposes original timestamps, evidence and measured duration. Scrub and replay operate on recorded time. Reduced-motion mode suppresses appearance and particle animations.
