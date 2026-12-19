// MapLibre loads its worker from a URL, which the bundler does not emit. Serve a copy from public/.
import { copyFileSync } from "node:fs";

copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre-gl-worker.mjs");
