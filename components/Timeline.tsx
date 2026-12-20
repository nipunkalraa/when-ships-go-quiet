import { formatDate, plural } from "@/lib/format";
import type { GapFeature } from "@/lib/types";

const HOUR = 3_600_000;

interface Props {
  min: number;
  max: number;
  time: number;
  playing: boolean;
  disabled: boolean;
  gaps: GapFeature[];
  onScrub: (t: number) => void;
  onTogglePlay: () => void;
}

export function Timeline({ min, max, time, playing, disabled, gaps, onScrub, onTogglePlay }: Props) {
  let started = 0;
  let dark = 0;
  for (const { properties: p } of gaps) {
    if (Date.parse(p.start) > time) continue;
    started++;
    if (!p.end || Date.parse(p.end) > time) dark++;
  }
  // The window's end is exclusive, so the far right of the slider is still its last day.
  const date = formatDate(Math.min(time, max - 1));

  return (
    <div className="flex items-center gap-4 border-t border-line bg-panel px-4 py-3">
      <button
        type="button"
        onClick={onTogglePlay}
        disabled={disabled}
        aria-label={playing ? "Pause" : "Play"}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-muted text-white hover:border-white disabled:opacity-40"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d={playing ? "M3 2h4v12H3zM9 2h4v12H9z" : "M4 2l10 6-10 6z"} />
        </svg>
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm tabular-nums">
          <span className="font-semibold text-white">{date}</span>
          <span className="text-muted">
            {plural(started, "gap")} so far, {dark} silent now
          </span>
        </div>
        <input
          type="range"
          aria-label="Date"
          aria-valuetext={date}
          min={min}
          max={max}
          step={HOUR}
          value={time}
          disabled={disabled}
          onChange={(e) => onScrub(Number(e.target.value))}
          className="mt-1 h-6 w-full cursor-pointer accent-gap"
        />
      </div>
    </div>
  );
}
