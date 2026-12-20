import { flagName, formatDateTime, formatLatLon, formatNumber } from "@/lib/format";
import { eventMeaning } from "@/lib/meaning";
import type { GapFeature, GapProps, LoiteringFeature, LoiteringProps } from "@/lib/types";

const MISSING = "Not recorded";
const measure = (v: number | null, unit: string, digits = 1) =>
  v === null ? MISSING : `${formatNumber(v, digits)} ${unit}`;

type Row = [label: string, value: string];

const gapRows = (p: GapProps): Row[] => [
  ["Gap start", formatDateTime(p.start)],
  ["Gap end", p.end ? formatDateTime(p.end) : "No later signal recorded"],
  ["Duration", measure(p.durationHours, "hours")],
  ["Gap distance", measure(p.distanceKm, "km")],
  ["Last signal", formatLatLon(p.offPosition)],
  ["Next signal", p.onPosition ? formatLatLon(p.onPosition) : MISSING],
];

const loiteringRows = (p: LoiteringProps, at: [number, number]): Row[] => [
  ["Start", formatDateTime(p.start)],
  ["End", p.end ? formatDateTime(p.end) : MISSING],
  ["Duration", measure(p.durationHours, "hours")],
  ["Distance", measure(p.distanceKm, "km")],
  ["Average speed", measure(p.averageSpeedKnots, "knots", 2)],
  ["Location", formatLatLon(at)],
];

interface Props {
  event: GapFeature | LoiteringFeature;
  nearBoundaryKm: number;
}

export function EventDetails({ event, nearBoundaryKm }: Props) {
  const p = event.properties;
  const isGap = "offPosition" in p;
  const rows: Row[] = [
    ["MMSI", p.mmsi ?? MISSING],
    ["Flag state", p.flag ? `${flagName(p.flag)} (${p.flag})` : flagName(null)],
    ["Vessel type", p.vesselType?.toLowerCase().replaceAll("_", " ") ?? MISSING],
    ...(isGap ? gapRows(p) : loiteringRows(p, event.geometry.coordinates as [number, number])),
    ["Boundary", `${formatNumber(p.distanceToBoundaryKm)} km ${p.insideArea ? "inside" : "outside"}`],
  ];

  return (
    <div className="text-[13px] leading-snug">
      <p className={`font-semibold ${isGap ? "text-gap" : "text-loiter"}`}>{isGap ? "AIS gap" : "Loitering"}</p>
      <h3 className="mb-2 pr-5 font-serif text-lg lining-nums text-white">{p.vesselName ?? "Name not recorded"}</h3>
      <p className="mb-3 text-white">{eventMeaning(p, nearBoundaryKm)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
