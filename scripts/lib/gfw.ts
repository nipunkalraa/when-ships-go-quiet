import type { BBox } from "../../lib/types";

/**
 * Minimal client for the Global Fishing Watch Events API, v3.
 * Docs: https://globalfishingwatch.org/our-apis/documentation/docs/v3/events/get-all-events
 */
const BASE = process.env.GFW_API_BASE ?? "https://gateway.api.globalfishingwatch.org/v3";
const PAGE_SIZE = 500;
const MAX_ATTEMPTS = 5;

export const DATASETS = {
  gaps: "public-global-gaps-events:latest",
  loitering: "public-global-loitering-events:latest",
  fishing: "public-global-fishing-events:latest",
  encounters: "public-global-encounters-events:latest",
  portVisits: "public-global-port-visits-events:latest",
} as const;

interface LatLon {
  lat: number;
  lon: number;
}

/** The parts of a GFW event we use. Some numbers arrive as strings. */
export interface GfwEvent {
  id: string;
  start: string;
  end?: string | null;
  position: LatLon;
  distances?: { startDistanceFromShoreKm?: number | string | null };
  vessel: {
    id: string;
    name?: string | null;
    ssvid?: string | null;
    flag?: string | null;
    type?: string | null;
  };
  gap?: {
    intentionalDisabling?: boolean | null;
    distanceKm?: number | string | null;
    durationHours?: number | string | null;
    offPosition?: LatLon | null;
    onPosition?: LatLon | null;
  };
  loitering?: {
    totalTimeHours?: number | string | null;
    totalDistanceKm?: number | string | null;
    averageSpeedKnots?: number | string | null;
  };
}

export interface EventQuery {
  dataset: string;
  startDate: string;
  endDate: string;
  bbox: BBox;
  vesselTypes?: string[];
  vessels?: string[];
}

interface Page {
  entries: GfwEvent[];
  nextOffset?: number | null;
}

class FatalError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function bboxPolygon([w, s, e, n]: BBox) {
  return { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}

async function postPage(token: string, body: object, offset: number) {
  const url = `${BASE}/events?offset=${offset}&limit=${PAGE_SIZE}`;
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      });
      if (res.ok) return { page: (await res.json()) as Page, version: res.headers.get("x-datasets") };

      const detail = (await res.text()).slice(0, 500);
      if (res.status === 401) throw new FatalError(`GFW rejected the token (401). Check GFW_TOKEN. ${detail}`);
      // A 429 means a daily or monthly quota is spent, so retrying cannot help.
      if (res.status === 429) throw new FatalError(`GFW request quota exceeded (429). ${detail}`);
      if (res.status < 500) throw new FatalError(`GFW returned ${res.status}. ${detail}`);
      failure = `HTTP ${res.status}`;
    } catch (err) {
      if (err instanceof FatalError) throw err;
      failure = err instanceof Error ? err.message : String(err);
    }
    if (attempt >= MAX_ATTEMPTS) throw new Error(`GFW request failed after ${attempt} attempts: ${failure}`);
    const wait = 1000 * 2 ** (attempt - 1);
    console.warn(`  ${failure}; retrying in ${wait / 1000}s`);
    await sleep(wait);
  }
}

/** Fetch every page of a query. `version` is the dataset version the API resolved "latest" to. */
export async function fetchEvents(token: string, q: EventQuery) {
  const body = {
    datasets: [q.dataset],
    startDate: q.startDate,
    endDate: q.endDate,
    geometry: bboxPolygon(q.bbox),
    ...(q.vesselTypes?.length ? { vesselTypes: q.vesselTypes } : {}),
    ...(q.vessels?.length ? { vessels: q.vessels } : {}),
  };
  const events = new Map<string, GfwEvent>();
  let version = q.dataset;
  let offset: number | null = 0;
  while (offset !== null) {
    const result = await postPage(token, body, offset);
    version = result.version ?? version;
    for (const e of result.page.entries) events.set(e.id, e);
    const next: number | null = result.page.nextOffset ?? null;
    if (next !== null && next <= offset) throw new Error(`GFW pagination did not advance past ${offset}`);
    offset = next;
  }
  return { events: [...events.values()], version };
}
