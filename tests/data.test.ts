import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeatureCollection } from "geojson";
import { config as base } from "../investigation.config";
import { distanceToBoundaryKm, haversineKm, isInside, simplifyRing, toPolygons } from "../lib/geo";
import { eventMeaning } from "../lib/meaning";
import { build } from "../scripts/lib/build";
import type { GfwEvent } from "../scripts/lib/gfw";

const square = (a: number, b: number) => [[a, a], [b, a], [b, b], [a, b], [a, a]];
const area: FeatureCollection = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [square(0, 2), square(0.5, 1)] } },
  ],
};
const config = { ...base, startDate: "2025-01-01", endDate: "2025-01-11" };

function gap(id: string, vessel: string, flag: string, start: string, end: string | null, hours: string | null): GfwEvent {
  return {
    id,
    start: `${start}T00:00:00Z`,
    end: end && `${end}T00:00:00Z`,
    position: { lat: 1.5, lon: 1.5 },
    vessel: { id: vessel, name: vessel, ssvid: "1", flag, type: "FISHING" },
    gap: {
      durationHours: hours,
      offPosition: { lat: 1.5, lon: 1.5 },
      onPosition: end ? { lat: 1.5, lon: 2.5 } : null,
    },
  };
}
const run = (gaps: GfwEvent[], context: GfwEvent[] = []) =>
  build({ config, area, gaps, loitering: [], context, datasets: [], isSample: false, generatedAt: "" });

test("geometry: containment, holes and distances", () => {
  const polys = toPolygons(area);
  assert.equal(isInside([1.5, 1.5], polys), true);
  assert.equal(isInside([0.75, 0.75], polys), false, "inside a hole");
  assert.equal(isInside([3, 1], polys), false);
  assert.ok(Math.abs(haversineKm([0, 0], [1, 0]) - 111.195) < 0.01);
  assert.ok(Math.abs(distanceToBoundaryKm([3, 1], polys) - haversineKm([3, 1], [2, 1])) < 0.1);
  const toOuter = haversineKm([1.1, 0.75], [1.1, 0]);
  assert.ok(Math.abs(distanceToBoundaryKm([1.1, 0.75], polys) - toOuter) < 0.1, "measured to the outer ring, not the hole");
});

test("simplifyRing drops collinear points and keeps the ring closed", () => {
  const out = simplifyRing([[0, 0], [1, 0], [2, 0], [2, 2], [0, 2], [0, 0]], 0.01);
  assert.deepEqual(out, [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]);
});

test("summary: totals, window clipping, open gaps and flags", () => {
  const { summary } = run([
    gap("a", "v1", "AAA", "2025-01-02", "2025-01-03", "24"),
    gap("b", "v1", "AAA", "2025-01-10", "2025-01-13", "72"),
    gap("c", "v2", "", "2025-01-05", null, null),
  ]);
  assert.equal(summary.totalGapEvents, 3);
  assert.equal(summary.totalDarkHours, 96);
  assert.equal(summary.darkHoursInWindow, 48, "48 of gap b's 72 hours fall after the window");
  assert.equal(summary.openGaps, 1);
  assert.equal(summary.distinctVessels, 2);
  assert.equal(summary.gapsStartingInsideArea, 3);
  assert.deepEqual(summary.byFlag, [
    { flag: "AAA", gapEvents: 2, darkHours: 96, vessels: 1 },
    { flag: "UNKNOWN", gapEvents: 1, darkHours: 0, vessels: 1 },
  ]);
});

test("each event gets the meaning that fits where and how long it was", () => {
  const { gaps } = run([gap("a", "v1", "AAA", "2025-01-02", "2025-01-03", "24")]);
  const p = gaps.features[0].properties;
  const outside = { ...p, insideArea: false };
  assert.match(eventMeaning(p, 100), /^Went quiet inside the boundary and stayed silent for 24 hours/);
  assert.match(eventMeaning({ ...outside, distanceToBoundaryKm: 40 }, 100), /40 km outside.*crossed the line/);
  assert.match(eventMeaning({ ...outside, distanceToBoundaryKm: 400 }, 100), /lower priority/);
  assert.match(eventMeaning({ ...p, durationHours: 800 }, 100), /^Silent for 33 days.*port records/);
  assert.match(eventMeaning({ ...p, end: null, durationHours: null }, 100), /not been heard from since/);
});

test("gaps GFW marks as not intentional are dropped", () => {
  const e = gap("a", "v1", "AAA", "2025-01-02", "2025-01-03", "24");
  e.gap!.intentionalDisabling = false;
  assert.equal(run([e]).summary.totalGapEvents, 0);
});

test("loitering: only long events by vessels that went dark are shown, but all are counted", () => {
  const dark = gap("a", "v1", "AAA", "2025-01-02", "2025-01-03", "24");
  const loiter = (id: string, vessel: string, totalTimeHours: number): GfwEvent => ({
    ...gap(id, vessel, "AAA", "2025-01-05", "2025-01-06", null),
    gap: undefined,
    loitering: { totalTimeHours },
  });
  const loitering = [loiter("long", "v1", 24), loiter("short", "v1", 2), loiter("other", "v2", 24)];
  const out = build({ config, area, gaps: [dark], loitering, context: [], datasets: [], isSample: false, generatedAt: "" });
  assert.deepEqual(out.loitering.features.map((f) => f.properties.id), ["long"]);
  assert.equal(out.summary.totalLoiteringEvents, 3);
  assert.equal(out.summary.shownLoiteringEvents, 1);
  assert.equal(out.summary.medianGapHours, 24);
});

test("tracks: dark legs, links, and no link across a long silence", () => {
  const e = gap("a", "v1", "AAA", "2025-01-02", "2025-01-03", "24");
  const kinds = (when: string) => {
    const seen: GfwEvent = { id: "x", start: when, end: when, position: { lat: 0, lon: 3 }, vessel: e.vessel };
    return run([e], [seen]).tracks.features.map((f) => f.properties.kind);
  };
  assert.deepEqual(kinds("2025-01-04T00:00:00Z"), ["dark", "link"]);
  assert.deepEqual(kinds("2025-01-30T00:00:00Z"), ["dark"]);
});
