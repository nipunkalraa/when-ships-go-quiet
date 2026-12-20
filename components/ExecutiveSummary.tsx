import { formatDate, formatNumber, lastDay, plural } from "@/lib/format";
import type { Summary } from "@/lib/types";

export function ExecutiveSummary({ summary: s }: { summary: Summary }) {
  const events: [name: string, count: number, meaning: string, colour: string][] = [
    [
      "AIS gap",
      s.totalGapEvents,
      "A vessel probably switched off its tracking. Ask its flag state for official position records.",
      "border-gap",
    ],
    [
      "Gap inside the boundary",
      s.gapsStartingInsideArea,
      "It went quiet where the coastal state sets the fishing rules. Follow these up first.",
      "border-gap",
    ],
    [
      `Gap just outside, within ${s.nearBoundaryKm} km`,
      s.gapsStartingJustOutside,
      "It could have crossed the line unseen. Check where it reappeared.",
      "border-gap",
    ],
    [
      "Loitering",
      s.shownLoiteringEvents,
      "A vessel drifted far from shore. It may be fishing, waiting or meeting another ship, so look for company nearby.",
      "border-loiter",
    ],
  ];

  return (
    <>
      <p>
        Ships broadcast a signal called AIS that says who and where they are. From {formatDate(s.startDate)} to{" "}
        {lastDay(s.endDate)}, <strong className="text-white">{plural(s.distinctVessels, "vessel")}</strong> in the waters
        in and around the {s.area.name} went quiet{" "}
        <strong className="text-white">{plural(s.totalGapEvents, "time")}</strong>, most likely by choice.
      </p>
      <h3 className="font-semibold text-white">What each event means</h3>
      <ul className="space-y-3">
        {events.map(([name, count, meaning, colour]) => (
          <li key={name} className={`border-l-2 pl-3 ${colour}`}>
            <span className="flex justify-between gap-3 text-white">
              {name} <span className="tabular-nums">{formatNumber(count)}</span>
            </span>
            {meaning}
          </li>
        ))}
      </ul>
      <p>
        <strong className="text-white">The bottom line:</strong> this is a list of where to look first, not a list of
        offenders. Select any event on the map to see what it suggests.
      </p>
    </>
  );
}
