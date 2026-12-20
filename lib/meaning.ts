import { formatNumber, plural } from "./format";
import type { GapProps, LoiteringProps } from "./types";

const DAY = 24;
const LONG_SILENCE_HOURS = 30 * DAY;

function howLong(hours: number | null): string {
  if (hours === null) return "an unknown time";
  return hours < 2 * DAY ? plural(Math.round(hours), "hour") : plural(Math.round(hours / DAY), "day");
}

/** One plain sentence or two telling a decision maker what an event suggests and what to check next. */
export function eventMeaning(p: GapProps | LoiteringProps, nearBoundaryKm: number): string {
  const time = howLong(p.durationHours);
  const away = `${formatNumber(p.distanceToBoundaryKm)} km outside the boundary`;

  if (!("offPosition" in p)) {
    return p.insideArea
      ? `Drifted inside the boundary for ${time}. Check whether it had permission to fish here.`
      : `Drifted ${away} for ${time}. Often normal fishing, but check whether another vessel was close by.`;
  }
  if (p.durationHours !== null && p.durationHours >= LONG_SILENCE_HOURS) {
    return `Silent for ${time}. A gap this long can include time in port, so check port records first.`;
  }
  const silence = p.durationHours === null ? "has not been heard from since" : `stayed silent for ${time}`;
  if (p.insideArea) {
    return `Went quiet inside the boundary and ${silence}. A priority: ask its flag state for official position records.`;
  }
  return p.distanceToBoundaryKm <= nearBoundaryKm
    ? `Went quiet ${away} and ${silence}. Check whether it crossed the line unseen.`
    : `Went quiet ${away} and ${silence}. A lower priority for this area.`;
}
