import type { InvestigationConfig } from "./lib/types";

/**
 * The one file to edit when pointing this investigation at somewhere else.
 * After changing it, run `npm run fetch` to rebuild public/data.
 */
export const config: InvestigationConfig = {
  title: "When Ships Go Quiet",

  // [west, south, east, north] in degrees. Galápagos EEZ plus roughly 2 degrees on each side,
  // so that activity just outside the line is captured too.
  bbox: [-98, -7.5, -84, 7.5],

  // UTC calendar dates. startDate is inclusive, endDate is exclusive.
  startDate: "2025-06-01",
  endDate: "2025-10-01",

  // Boundary polygon (Polygon or MultiPolygon, WGS84). Swap in your own file here.
  areaGeoJsonPath: "data-src/galapagos-eez.geojson",

  area: {
    name: "Galápagos EEZ",
    longName: "Ecuadorian Exclusive Economic Zone (Galápagos)",
    sourceName: "Flanders Marine Institute (VLIZ), Marine Regions, MRGID 8403, CC BY 4.0",
    sourceUrl: "https://www.marineregions.org/eezdetails.php?mrgid=8403",
  },

  // GFW vessel types. CARRIER is refrigerated cargo, the type used for transshipment at sea.
  vesselTypes: ["FISHING", "CARGO", "CARRIER"],

  // GFW matches a gap on the average of its two end positions, which can be far from where it began.
  // So gaps are searched for this many degrees beyond the bbox, then kept only if they began inside it.
  gapSearchPadDegrees: 15,

  // The map shows loitering of at least this length, by vessels that also went dark.
  minLoiteringHours: 12,

  // "Near the boundary" in the summary means within this distance, on either side.
  nearBoundaryKm: 100,

  // Consecutive known positions further apart in time than this are not joined by a line.
  maxLinkDays: 7,
};
