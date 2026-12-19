import type { FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";

const R = 6371.0088;
const rad = Math.PI / 180;

export function haversineKm(a: Position, b: Position): number {
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Each polygon is a list of rings: the outer one, then any holes. */
export function toPolygons(fc: FeatureCollection): Position[][][] {
  const polys = fc.features.flatMap((f) => {
    const g = f.geometry as Polygon | MultiPolygon | null;
    if (g?.type === "Polygon") return [g.coordinates];
    if (g?.type === "MultiPolygon") return g.coordinates;
    return [];
  });
  if (!polys.length) throw new Error("Area file contains no Polygon or MultiPolygon geometry");
  return polys;
}

function inRing([x, y]: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function isInside(p: Position, polys: Position[][][]): boolean {
  return polys.some(([outer, ...holes]) => inRing(p, outer) && !holes.some((h) => inRing(p, h)));
}

/**
 * Shortest distance to an outer boundary line, on a plane local to the point.
 * Holes are ignored: in an EEZ polygon they are island coastlines, not the boundary.
 */
export function distanceToBoundaryKm(p: Position, polys: Position[][][]): number {
  const kx = R * rad * Math.cos(p[1] * rad);
  const ky = R * rad;
  let best = Infinity;
  for (const [ring] of polys) {
    for (let i = 1; i < ring.length; i++) {
      const ax = (ring[i - 1][0] - p[0]) * kx;
      const ay = (ring[i - 1][1] - p[1]) * ky;
      const dx = (ring[i][0] - p[0]) * kx - ax;
      const dy = (ring[i][1] - p[1]) * ky - ay;
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best;
}

/** Douglas-Peucker on a closed ring, for display only. Tolerance is in degrees. */
export function simplifyRing(ring: Position[], tolerance: number): Position[] {
  // A closed ring has identical endpoints, so split it at the point furthest from the start.
  const fromStart = (q: Position) => Math.hypot(q[0] - ring[0][0], q[1] - ring[0][1]);
  let far = 0;
  ring.forEach((p, i) => {
    if (fromStart(p) > fromStart(ring[far])) far = i;
  });
  const keep = new Set([0, far, ring.length - 1]);
  const stack: [number, number][] = [[0, far], [far, ring.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = ring[s];
    const dx = ring[e][0] - ax;
    const dy = ring[e][1] - ay;
    const len = Math.hypot(dx, dy) || 1;
    let max = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs(dy * (ring[i][0] - ax) - dx * (ring[i][1] - ay)) / len;
      if (d > max) [max, idx] = [d, i];
    }
    if (max > tolerance) {
      keep.add(idx);
      stack.push([s, idx], [idx, e]);
    }
  }
  return [...keep].sort((a, b) => a - b).map((i) => ring[i]);
}
