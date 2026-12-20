import { memo, useMemo, type ReactNode } from "react";
import { flagName, formatDate, formatNumber, lastDay, plural } from "@/lib/format";
import type { GapCollection, Summary } from "@/lib/types";
import { ExecutiveSummary } from "./ExecutiveSummary";

const TOP_FLAGS = 5;
const LISTED_GAPS = 50;

const link = "text-loiter underline underline-offset-2 hover:text-white";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b border-line px-5 py-6 text-[15px] leading-relaxed">
      <h2 className="font-serif text-xl text-white">{title}</h2>
      {children}
    </section>
  );
}

function Term({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-white">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

interface Props {
  summary: Summary;
  gaps: GapCollection | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export const Sidebar = memo(function Sidebar({ summary: s, gaps, selectedId, onSelect }: Props) {
  const longest = useMemo(
    () =>
      [...(gaps?.features ?? [])]
        .sort((a, b) => (b.properties.durationHours ?? 0) - (a.properties.durationHours ?? 0))
        .slice(0, LISTED_GAPS),
    [gaps],
  );
  const [west, south, east, north] = s.bbox;
  const lat = (v: number) => `${Math.abs(v)}°${v < 0 ? "S" : "N"}`;
  const lon = (v: number) => `${Math.abs(v)}°${v < 0 ? "W" : "E"}`;
  const topFlags = s.byFlag
    .slice(0, 3)
    .map((f) => `${flagName(f.flag)} (${formatNumber(f.gapEvents)})`)
    .join(", ");

  return (
    <aside className="border-line lg:w-[400px] lg:shrink-0 lg:overflow-y-auto lg:border-r">
      <Block title="Executive summary">
        <ExecutiveSummary summary={s} />
      </Block>

      <Block title="The numbers">
        <p className="font-serif text-[22px] lining-nums leading-snug text-white">
          <span className="text-gap">{plural(s.totalGapEvents, "AIS gap event")}</span>,{" "}
          {plural(Math.round(s.totalDarkHours), "dark hour")}, {plural(s.distinctVessels, "vessel")}.
        </p>
        {topFlags && <p>Most gaps by flag: {topFlags}.</p>}
        <p>
          {formatNumber(s.gapsStartingNearBoundary)} of the gaps began within {s.nearBoundaryKm} km of the boundary, on
          either side.
          {s.medianGapHours !== null &&
            ` Half of all gaps lasted longer than ${formatNumber(s.medianGapHours)} hours.`}
        </p>
        {s.byFlag.length > 0 && (
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">AIS gaps by flag state</caption>
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="py-1 text-left font-normal">Flag state</th>
                <th scope="col" className="py-1 text-right font-normal">Gaps</th>
                <th scope="col" className="py-1 text-right font-normal">Hours</th>
                <th scope="col" className="py-1 text-right font-normal">Vessels</th>
              </tr>
            </thead>
            <tbody>
              {s.byFlag.slice(0, TOP_FLAGS).map((f) => (
                <tr key={f.flag} className="border-b border-line">
                  <th scope="row" className="py-1 text-left font-normal">{flagName(f.flag)}</th>
                  <td className="text-right">{formatNumber(f.gapEvents)}</td>
                  <td className="text-right">{formatNumber(f.darkHours)}</td>
                  <td className="text-right">{formatNumber(f.vessels)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {longest.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer py-1 text-loiter">
              Browse {longest.length < s.totalGapEvents ? `the ${longest.length} longest gaps` : "every gap, longest first"}
            </summary>
            <ul className="mt-1 max-h-72 overflow-y-auto">
              {longest.map(({ properties: p }) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    aria-pressed={p.id === selectedId}
                    className="flex w-full cursor-pointer justify-between gap-3 border-b border-line px-1 py-2 text-left hover:bg-panel aria-pressed:bg-panel aria-pressed:text-gap"
                  >
                    <span className="truncate">{p.vesselName ?? p.mmsi ?? "Name not recorded"}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {p.durationHours === null ? "open" : `${formatNumber(p.durationHours)} h`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Block>

      <Block title="Methodology">
        <dl className="space-y-3">
          <Term name="Data source">
            {s.isSample ? (
              <>
                This demonstration uses synthetic events. The method below is the one applied to real data from the{" "}
                <a className={link} href="https://globalfishingwatch.org/our-apis/">Global Fishing Watch</a> Events API.
              </>
            ) : (
              <>
                <a className={link} href="https://globalfishingwatch.org">Powered by Global Fishing Watch.</a> Events
                API, accessed {formatDate(s.generatedAt)}. Datasets: {s.datasets.join(", ")}.
              </>
            )}
          </Term>
          <Term name="What counts as a gap">
            Global Fishing Watch (GFW) models which silences are likely to be deliberate. A gap must last at least 12
            hours, begin at least 50 nautical miles from shore, begin where satellites normally receive more than 10
            positions a day, and follow at least 14 satellite positions in the previous 12 hours. See{" "}
            <a
              className={link}
              href="https://globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats"
            >
              GFW&rsquo;s definition
            </a>
            .
          </Term>
          <Term name="Dark hours">
            The full length of every gap that has ended, added together. Of the total,{" "}
            {formatNumber(s.darkHoursInWindow)} hours fall inside the time window.
            {s.openGaps > 0 && ` Gaps with no recorded end (${formatNumber(s.openGaps)}) add nothing to the total.`}
          </Term>
          <Term name="Loitering">
            A single vessel averaging under 2 knots, at least 20 nautical miles from shore on average. It can indicate a
            meeting at sea with a vessel that is not broadcasting. The search found{" "}
            {plural(s.totalLoiteringEvents, "event")}. The map shows the {formatNumber(s.shownLoiteringEvents)} that
            lasted at least {s.minLoiteringHours} hours and involved a vessel that also went dark.
          </Term>
          <Term name="Time window">
            {formatDate(s.startDate)} to {lastDay(s.endDate)}, inclusive, UTC. Gaps already under way on the first day
            are included.
          </Term>
          <Term name="Search area">
            Gaps that began, and loitering centred, inside the bounding box {lat(south)} to {lat(north)}, {lon(west)} to {lon(east)}. Vessel types:{" "}
            {s.vesselTypes.map((t) => t.toLowerCase()).join(", ")}.
          </Term>
          <Term name="Boundary">
            {s.area.longName}. Source:{" "}
            <a className={link} href={s.area.sourceUrl}>{s.area.sourceName}</a>. Distances use the full-detail boundary;
            the line drawn on the map is slightly simplified.
          </Term>
          <Term name="Lines on the map">
            GFW does not publish full vessel tracks through its API. The lines here join the known positions of each
            vessel&rsquo;s events, up to {s.maxLinkDays} days apart. They are not the routes vessels sailed.
          </Term>
        </dl>
      </Block>

      <Block title="Limitations">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-white">This shows apparent behaviour, not proof of illegal activity.</strong> There
            can be lawful reasons to stop broadcasting, such as a threat of piracy.
          </li>
          <li>
            A gap is not always intentional. Satellites must be overhead to hear a signal, crowded waters cause
            interference, and land-based receivers rarely reach beyond 50 nautical miles. GFW&rsquo;s filters reduce
            these false positives but cannot remove them.
          </li>
          <li>
            Gaps that begin within 50 nautical miles of shore are left out of the source data. A quiet map close to the
            coast does not mean nothing happened there.
          </li>
          <li>
            GFW&rsquo;s satellite reception estimates are based on data from 2017 to 2019, and it describes its gap
            dataset as a prototype.
          </li>
          <li>
            Names, MMSIs and flags are broadcast by the vessels themselves and can be wrong, shared or spoofed. A vessel
            that changes identity may be counted more than once.
          </li>
          <li>
            Loitering can be ordinary fishing. Squid boats, for example, drift while they work, and large squid fleets
            operate in this part of the Pacific.
          </li>
          <li>Vessels that never broadcast AIS do not appear at all.</li>
          <li>Any vessel named here should be checked against independent evidence and given a chance to respond.</li>
        </ul>
      </Block>
    </aside>
  );
});
