import type { Feature, FeatureCollection, LineString, MultiPolygon, Point, Polygon } from "geojson";

export type BBox = [west: number, south: number, east: number, north: number];

export interface InvestigationConfig {
  title: string;
  bbox: BBox;
  /** Inclusive UTC date, YYYY-MM-DD */
  startDate: string;
  /** Exclusive UTC date, YYYY-MM-DD */
  endDate: string;
  areaGeoJsonPath: string;
  area: { name: string; longName: string; sourceName: string; sourceUrl: string };
  vesselTypes: string[];
  gapSearchPadDegrees: number;
  minLoiteringHours: number;
  nearBoundaryKm: number;
  maxLinkDays: number;
}

export interface EventProps {
  id: string;
  vesselId: string;
  vesselName: string | null;
  mmsi: string | null;
  /** ISO 3166-1 alpha-3 */
  flag: string | null;
  vesselType: string | null;
  /** ISO 8601, UTC */
  start: string;
  /** null when the event had not ended when the data was fetched */
  end: string | null;
  durationHours: number | null;
  insideArea: boolean;
  distanceToBoundaryKm: number;
}

export interface GapProps extends EventProps {
  /** Straight-line distance between the positions either side of the gap */
  distanceKm: number | null;
  offPosition: [lon: number, lat: number];
  onPosition: [lon: number, lat: number] | null;
  startDistanceFromShoreKm: number | null;
}

export interface LoiteringProps extends EventProps {
  averageSpeedKnots: number | null;
  distanceKm: number | null;
}

/**
 * GFW's public API has no vessel-track endpoint, so these are reconstructions:
 *  - "dark": last position before a gap to first position after it
 *  - "link": straight line between two consecutive known event positions
 */
export interface TrackProps {
  vesselId: string;
  kind: "dark" | "link";
  start: string;
  end: string;
}

export type GapFeature = Feature<Point, GapProps>;
export type LoiteringFeature = Feature<Point, LoiteringProps>;
export type TrackFeature = Feature<LineString, TrackProps>;
export type GapCollection = FeatureCollection<Point, GapProps>;
export type LoiteringCollection = FeatureCollection<Point, LoiteringProps>;
export type TrackCollection = FeatureCollection<LineString, TrackProps>;
export type AreaCollection = FeatureCollection<Polygon | MultiPolygon, { name: string }>;

export interface FlagBreakdown {
  flag: string;
  gapEvents: number;
  darkHours: number;
  vessels: number;
}

export interface Summary {
  title: string;
  /** true = synthetic demonstration data. The UI shows a permanent warning. */
  isSample: boolean;
  generatedAt: string;
  /** Exact dataset versions reported by the API */
  datasets: string[];
  bbox: BBox;
  startDate: string;
  endDate: string;
  area: InvestigationConfig["area"];
  vesselTypes: string[];
  nearBoundaryKm: number;
  maxLinkDays: number;
  minLoiteringHours: number;
  totalGapEvents: number;
  /** Full duration of every closed gap, including hours outside the window */
  totalDarkHours: number;
  medianGapHours: number | null;
  /** Only the hours that fall inside the window */
  darkHoursInWindow: number;
  /** Gaps with no recorded end; they add nothing to either hours figure */
  openGaps: number;
  /** Vessels with at least one gap event */
  distinctVessels: number;
  gapsStartingInsideArea: number;
  /** Within nearBoundaryKm, on either side */
  gapsStartingNearBoundary: number;
  /** Within nearBoundaryKm, outside only */
  gapsStartingJustOutside: number;
  /** Every loitering event found, by any vessel of the chosen types */
  totalLoiteringEvents: number;
  /** Those on the map: long enough, and by a vessel with a gap */
  shownLoiteringEvents: number;
  byFlag: FlagBreakdown[];
}
