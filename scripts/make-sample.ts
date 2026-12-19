/**
 * Writes SYNTHETIC demonstration data so the site renders without a token.
 * No record describes a real vessel: names say "SAMPLE", MMSIs are placeholders starting
 * 0000000, and flags use XAA-XAD, codes ISO 3166 reserves for private use.
 * Events go through the same build step as real data. The boundary polygon is real.
 */
import { readFile } from "node:fs/promises";
import type { FeatureCollection } from "geojson";
import { config } from "../investigation.config";
import { haversineKm, toPolygons } from "../lib/geo";
import { build, writeOutputs } from "./lib/build";
import type { GfwEvent } from "./lib/gfw";

// Small seeded generator (mulberry32), so the sample is identical on every run.
let seed = 20250601;
function rand() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: number, b: number) => a + rand() * (b - a);
const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];

const HOUR = 3_600_000;
const FLAGS = ["XAA", "XAA", "XAA", "XAA", "XAB", "XAB", "XAC", "XAD"];
const TYPES = ["FISHING", "FISHING", "FISHING", "FISHING", "CARRIER", "CARGO"];

async function main() {
  const area = JSON.parse(await readFile(config.areaGeoJsonPath, "utf8")) as FeatureCollection;
  const ring = toPolygons(area)[0][0];
  const [west, south, east, north] = config.bbox;
  const centre = { lon: (west + east) / 2, lat: (south + north) / 2 };
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo + 0.2, Math.min(hi - 0.2, v));
  const move = (p: { lon: number; lat: number }, d: number) => ({
    lon: clamp(p.lon + between(-d, d), west, east),
    lat: clamp(p.lat + between(-d, d), south, north),
  });

  const gaps: GfwEvent[] = [];
  const loitering: GfwEvent[] = [];
  const start = Date.parse(config.startDate);
  const end = Date.parse(config.endDate);

  for (let v = 1; v <= 24; v++) {
    const n = String(v).padStart(2, "0");
    const vessel = {
      id: `sample-vessel-${n}`,
      name: `SAMPLE VESSEL ${n}`,
      ssvid: `0000000${n}`,
      flag: pick(FLAGS),
      type: pick(TYPES),
    };
    // Start each vessel near a boundary vertex, a little inside or outside the line.
    const [bx, by] = pick(ring);
    const push = between(0.94, 1.2);
    let at = move({ lon: centre.lon + (bx - centre.lon) * push, lat: centre.lat + (by - centre.lat) * push }, 0.2);
    let t = start + between(0, 60) * 24 * HOUR;

    for (let k = 0; k < 6 && t < end - 5 * 24 * HOUR; k++) {
      const isGap = k === 0 || rand() < 0.4;
      const hours = isGap ? between(13, 90) : between(5, 30);
      const base = {
        id: `sample-${isGap ? "gap" : "loitering"}-${n}-${k}`,
        start: new Date(t).toISOString(),
        end: new Date(t + hours * HOUR).toISOString(),
        position: at,
        vessel,
      };
      if (isGap) {
        const on = move(at, 0.9);
        gaps.push({
          ...base,
          gap: {
            intentionalDisabling: true,
            durationHours: hours,
            distanceKm: haversineKm([at.lon, at.lat], [on.lon, on.lat]),
            offPosition: at,
            onPosition: on,
          },
        });
        at = on;
      } else {
        const speed = between(0.4, 1.9);
        loitering.push({
          ...base,
          loitering: { totalTimeHours: hours, averageSpeedKnots: speed, totalDistanceKm: hours * speed * 1.852 },
        });
      }
      t += (hours + between(12, 400)) * HOUR;
      at = move(at, 0.7);
    }
  }

  await writeOutputs(
    build({
      config,
      area,
      gaps,
      loitering,
      context: [],
      datasets: ["synthetic sample"],
      isSample: true,
      generatedAt: `${config.endDate}T00:00:00.000Z`,
    }),
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
