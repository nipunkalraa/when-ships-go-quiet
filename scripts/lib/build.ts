import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FeatureCollection, Position } from "geojson";
import { distanceToBoundaryKm, haversineKm, isInside, simplifyRing, toPolygons } from "../../lib/geo";
import type {
  AreaCollection,
  FlagBreakdown,
  GapCollection,
  GapFeature,
  InvestigationConfig,
  LoiteringCollection,
  LoiteringFeature,
  Summary,
  TrackCollection,
  TrackFeature,
} from "../../lib/types";
import type { GfwEvent } from "./gfw";

const HOUR = 3_600_000;
const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;
const iso = (t: string | number) => new Date(t).toISOString();
const point = (p: { lat: number; lon: number }): [number, number] => [
  round(Number(p.lon), 4),
  round(Number(p.lat), 4),
];

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const roundOrNull = (v: number | null, dp = 1) => (v === null ? null : round(v, dp));

function hoursBetween(start: string, end?: string | null): number | null {
  return end ? (Date.parse(end) - Date.parse(start)) / HOUR : null;
}

export interface BuildInput {
  config: InvestigationConfig;
  area: FeatureCollection;
  gaps: GfwEvent[];
  loitering: GfwEvent[];
  /** Other events for the same vessels, used only as extra known positions for the lines */
  context: GfwEvent[];
  datasets: string[];
  isSample: boolean;
  generatedAt: string;
}

export interface Outputs {
  area: AreaCollection;
  gaps: GapCollection;
  loitering: LoiteringCollection;
  tracks: TrackCollection;
  summary: Summary;
}

export function build(input: BuildInput): Outputs {
  const { config } = input;
  const polys = toPolygons(input.area);

  const common = (e: GfwEvent, at: Position, duration: number | null) => ({
    id: e.id,
    vesselId: e.vessel.id,
    vesselName: e.vessel.name || null,
    mmsi: e.vessel.ssvid || null,
    flag: e.vessel.flag || null,
    vesselType: e.vessel.type || null,
    start: iso(e.start),
    end: e.end ? iso(e.end) : null,
    durationHours: roundOrNull(duration),
    insideArea: isInside(at, polys),
    distanceToBoundaryKm: round(distanceToBoundaryKm(at, polys)),
  });

  const gaps = input.gaps
    // GFW says this dataset holds only likely-intentional gaps. Enforce it if a record says otherwise.
    .filter((e) => e.gap?.intentionalDisabling !== false)
    .map((e): GapFeature => {
      const off = point(e.gap?.offPosition ?? e.position);
      const on = e.end && e.gap?.onPosition ? point(e.gap.onPosition) : null;
      const duration = e.end ? (num(e.gap?.durationHours) ?? hoursBetween(e.start, e.end)) : null;
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: off },
        properties: {
          ...common(e, off, duration),
          distanceKm: roundOrNull(num(e.gap?.distanceKm) ?? (on ? haversineKm(off, on) : null)),
          offPosition: off,
          onPosition: on,
          startDistanceFromShoreKm: roundOrNull(num(e.distances?.startDistanceFromShoreKm)),
        },
      };
    })
    .sort((a, b) => a.properties.start.localeCompare(b.properties.start));

  const loitering = input.loitering
    .map((e): LoiteringFeature => {
      const at = point(e.position);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: at },
        properties: {
          ...common(e, at, num(e.loitering?.totalTimeHours) ?? hoursBetween(e.start, e.end)),
          averageSpeedKnots: roundOrNull(num(e.loitering?.averageSpeedKnots), 2),
          distanceKm: roundOrNull(num(e.loitering?.totalDistanceKm)),
        },
      };
    })
    .sort((a, b) => a.properties.start.localeCompare(b.properties.start));

  const darkVessels = new Set(gaps.map((g) => g.properties.vesselId));
  const loiteringByDark = loitering.filter((f) => darkVessels.has(f.properties.vesselId));
  const shownLoitering = loiteringByDark.filter((f) => (f.properties.durationHours ?? 0) >= config.minLoiteringHours);

  // Outer rings only, so island coastlines are not drawn as if they were the boundary.
  const simplified = polys.map(([outer]) => [
    simplifyRing(outer, 0.005).map(([x, y]) => [round(x, 4), round(y, 4)]),
  ]);

  return {
    area: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { name: config.area.longName },
          geometry: { type: "MultiPolygon", coordinates: simplified },
        },
      ],
    },
    gaps: { type: "FeatureCollection", features: gaps },
    loitering: { type: "FeatureCollection", features: shownLoitering },
    tracks: {
      type: "FeatureCollection",
      features: buildTracks(gaps, loiteringByDark, input.context, config.maxLinkDays),
    },
    summary: summarise(input, gaps, loitering.length, shownLoitering.length),
  };
}

interface Leg {
  start: string;
  end: string;
  from: Position;
  to: Position;
  dark: boolean;
}

/** Join each vessel's known positions in time order. See TrackProps for what the kinds mean. */
function buildTracks(
  gaps: GapFeature[],
  loitering: LoiteringFeature[],
  context: GfwEvent[],
  maxLinkDays: number,
): TrackFeature[] {
  const byVessel = new Map<string, Leg[]>();
  const add = (vesselId: string, leg: Leg) => {
    const legs = byVessel.get(vesselId);
    if (legs) legs.push(leg);
    else byVessel.set(vesselId, [leg]);
  };

  for (const { properties: p } of gaps) {
    const dark = p.end !== null && p.onPosition !== null;
    add(p.vesselId, {
      start: p.start,
      end: dark ? p.end! : p.start,
      from: p.offPosition,
      to: dark ? p.onPosition! : p.offPosition,
      dark,
    });
  }

  // Only a mean position is published for these, so date it to the middle of the event.
  const addPoint = (vesselId: string, at: Position, start: string, end?: string | null) => {
    const mid = iso((Date.parse(start) + Date.parse(end ?? start)) / 2);
    add(vesselId, { start: mid, end: mid, from: at, to: at, dark: false });
  };
  for (const { geometry, properties: p } of loitering) {
    addPoint(p.vesselId, geometry.coordinates, p.start, p.end);
  }
  for (const e of context) addPoint(e.vessel.id, point(e.position), e.start, e.end);

  const out: TrackFeature[] = [];
  const line = (vesselId: string, kind: "dark" | "link", a: Position, b: Position, start: string, end: string) =>
    out.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: [a, b] },
      properties: { vesselId, kind, start, end },
    });

  for (const [vesselId, legs] of byVessel) {
    legs.sort((a, b) => a.start.localeCompare(b.start));
    let prev: Leg | null = null;
    for (const leg of legs) {
      if (prev) {
        const wait = Date.parse(leg.start) - Date.parse(prev.end);
        // A negative wait means overlapping events with conflicting positions, so draw nothing.
        if (wait >= 0 && wait <= maxLinkDays * 24 * HOUR) {
          line(vesselId, "link", prev.to, leg.from, prev.end, leg.start);
        }
      }
      if (leg.dark) line(vesselId, "dark", leg.from, leg.to, leg.start, leg.end);
      if (!prev || leg.end >= prev.end) prev = leg;
    }
  }
  return out;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

function summarise(input: BuildInput, gaps: GapFeature[], loiteringFound: number, loiteringShown: number): Summary {
  const { config } = input;
  const from = Date.parse(config.startDate);
  const to = Date.parse(config.endDate);
  const flags = new Map<string, { gapEvents: number; darkHours: number; vessels: Set<string> }>();
  let total = 0;
  let inWindow = 0;

  for (const { properties: p } of gaps) {
    const hours = p.durationHours ?? 0;
    total += hours;
    if (p.end) {
      const overlap = Math.min(to, Date.parse(p.end)) - Math.max(from, Date.parse(p.start));
      inWindow += Math.max(0, overlap) / HOUR;
    }
    const flag = p.flag ?? "UNKNOWN";
    const row = flags.get(flag) ?? { gapEvents: 0, darkHours: 0, vessels: new Set<string>() };
    row.gapEvents++;
    row.darkHours += hours;
    row.vessels.add(p.vesselId);
    flags.set(flag, row);
  }

  const byFlag: FlagBreakdown[] = [...flags]
    .map(([flag, r]) => ({
      flag,
      gapEvents: r.gapEvents,
      darkHours: round(r.darkHours),
      vessels: r.vessels.size,
    }))
    .sort((a, b) => b.gapEvents - a.gapEvents || b.darkHours - a.darkHours || a.flag.localeCompare(b.flag));

  const near = gaps.filter((g) => g.properties.distanceToBoundaryKm <= config.nearBoundaryKm);

  return {
    title: config.title,
    isSample: input.isSample,
    generatedAt: input.generatedAt,
    datasets: input.datasets,
    bbox: config.bbox,
    startDate: config.startDate,
    endDate: config.endDate,
    area: config.area,
    vesselTypes: config.vesselTypes,
    nearBoundaryKm: config.nearBoundaryKm,
    maxLinkDays: config.maxLinkDays,
    minLoiteringHours: config.minLoiteringHours,
    totalGapEvents: gaps.length,
    totalDarkHours: round(total),
    medianGapHours: roundOrNull(median(gaps.flatMap((g) => g.properties.durationHours ?? []))),
    darkHoursInWindow: round(inWindow),
    openGaps: gaps.filter((g) => g.properties.end === null).length,
    distinctVessels: new Set(gaps.map((g) => g.properties.vesselId)).size,
    gapsStartingInsideArea: gaps.filter((g) => g.properties.insideArea).length,
    gapsStartingNearBoundary: near.length,
    gapsStartingJustOutside: near.filter((g) => !g.properties.insideArea).length,
    totalLoiteringEvents: loiteringFound,
    shownLoiteringEvents: loiteringShown,
    byFlag,
  };
}

export async function writeOutputs(out: Outputs, dir = process.env.OUT_DIR ?? "public/data") {
  await mkdir(dir, { recursive: true });
  const files: [name: string, data: unknown, indent?: number][] = [
    ["area.geojson", out.area],
    ["gaps.geojson", out.gaps],
    ["loitering.geojson", out.loitering],
    ["tracks.geojson", out.tracks],
    ["summary.json", out.summary, 2],
  ];
  for (const [name, data, indent] of files) {
    await writeFile(path.join(dir, name), JSON.stringify(data, null, indent) + "\n");
    console.log(`  wrote ${dir}/${name}`);
  }
}
