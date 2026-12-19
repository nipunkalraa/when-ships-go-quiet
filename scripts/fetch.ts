/**
 * Pulls AIS gap and loitering events from Global Fishing Watch and writes the static
 * files the site reads. Run with `npm run fetch`. Settings live in investigation.config.ts.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { FeatureCollection } from "geojson";
import { config } from "../investigation.config";
import type { BBox } from "../lib/types";
import { build, writeOutputs } from "./lib/build";
import { DATASETS, fetchEvents, type GfwEvent } from "./lib/gfw";

const VESSELS_PER_REQUEST = 50;

function padded([w, s, e, n]: BBox, by: number): BBox {
  return [Math.max(-180, w - by), Math.max(-90, s - by), Math.min(180, e + by), Math.min(90, n + by)];
}

function beganInside([w, s, e, n]: BBox, event: GfwEvent): boolean {
  const { lon, lat } = event.gap?.offPosition ?? event.position;
  return lon >= w && lon <= e && lat >= s && lat <= n;
}

async function main() {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
  const token = process.env.GFW_TOKEN?.trim();
  if (!token) {
    throw new Error("GFW_TOKEN is not set. Copy .env.example to .env.local and add your token (see README).");
  }

  const { bbox, startDate, endDate, vesselTypes } = config;
  if (!(Date.parse(startDate) < Date.parse(endDate))) throw new Error("startDate must be before endDate");
  if (!(bbox[0] < bbox[2] && bbox[1] < bbox[3])) throw new Error("bbox must be [west, south, east, north]");
  const area = JSON.parse(await readFile(config.areaGeoJsonPath, "utf8")) as FeatureCollection;
  const window = { startDate, endDate, bbox };

  console.log(`${config.area.name}, ${startDate} to ${endDate}`);
  const gapSearch = padded(bbox, config.gapSearchPadDegrees);
  const found = await fetchEvents(token, { ...window, bbox: gapSearch, vesselTypes, dataset: DATASETS.gaps });
  const gaps = { ...found, events: found.events.filter((e) => beganInside(bbox, e)) };
  console.log(`  ${gaps.events.length} gap events began in the search area (${found.events.length} in the wider search)`);
  const loitering = await fetchEvents(token, { ...window, vesselTypes, dataset: DATASETS.loitering });
  console.log(`  ${loitering.events.length} loitering events`);

  // There is no public track endpoint. Other events for the vessels that went dark give us
  // more timestamped positions to draw their movements from.
  const vesselIds = [...new Set(gaps.events.map((e) => e.vessel.id))];
  const context: GfwEvent[] = [];
  const versions = new Set([gaps.version, loitering.version]);
  for (const dataset of [DATASETS.fishing, DATASETS.encounters, DATASETS.portVisits]) {
    for (let i = 0; i < vesselIds.length; i += VESSELS_PER_REQUEST) {
      const vessels = vesselIds.slice(i, i + VESSELS_PER_REQUEST);
      const result = await fetchEvents(token, { ...window, vessels, dataset });
      context.push(...result.events);
      versions.add(result.version);
    }
  }
  console.log(`  ${context.length} other known positions for ${vesselIds.length} vessels`);

  const out = build({
    config,
    area,
    gaps: gaps.events,
    loitering: loitering.events,
    context,
    datasets: [...versions],
    isSample: false,
    generatedAt: new Date().toISOString(),
  });
  if (!out.summary.totalGapEvents) console.warn("  No gap events matched. Check the bbox, dates and vessel types.");
  await writeOutputs(out);
}

main().catch((err) => {
  console.error(`\nFetch failed: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
});
