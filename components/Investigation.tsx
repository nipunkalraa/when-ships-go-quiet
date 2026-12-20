"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AreaCollection, GapCollection, LoiteringCollection, Summary, TrackCollection } from "@/lib/types";
import { Legend } from "./Legend";
import { Sidebar } from "./Sidebar";
import { Timeline } from "./Timeline";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

const PLAY_SECONDS = 40;

export interface MapData {
  area: AreaCollection;
  gaps: GapCollection;
  loitering: LoiteringCollection;
  tracks: TrackCollection;
}

async function load<T>(name: string): Promise<T> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/${name}.geojson`);
  if (!res.ok) throw new Error(`${name}.geojson: HTTP ${res.status}`);
  return res.json();
}

export function Investigation({ summary }: { summary: Summary }) {
  const min = Date.parse(summary.startDate);
  const max = Date.parse(summary.endDate);
  const [data, setData] = useState<MapData | null>(null);
  const [failed, setFailed] = useState(false);
  // Open on the full picture; pressing play rewinds to the start.
  const [time, setTime] = useState(max);
  const [playing, setPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      load<AreaCollection>("area"),
      load<GapCollection>("gaps"),
      load<LoiteringCollection>("loitering"),
      load<TrackCollection>("tracks"),
    ])
      .then(([area, gaps, loitering, tracks]) => setData({ area, gaps, loitering, tracks }))
      .catch((err) => {
        console.error(err);
        setFailed(true);
      });
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const step = (Math.max(0, now - last) / (PLAY_SECONDS * 1000)) * (max - min);
      last = now;
      setTime((t) => Math.min(max, t + step));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, min, max]);

  useEffect(() => {
    if (playing && time >= max) setPlaying(false);
  }, [playing, time, max]);

  const events = useMemo(
    () => new Map(data ? [...data.gaps.features, ...data.loitering.features].map((f) => [f.properties.id, f]) : []),
    [data],
  );
  const selected = (selectedId && events.get(selectedId)) || null;
  // An event that has not happened yet at the slider time is not on the map, so neither is its popup.
  const visibleSelection = selected && Date.parse(selected.properties.start) <= time ? selected : null;

  const togglePlay = () => {
    if (!playing && time >= max) {
      setTime(min);
      setSelectedId(null);
    }
    setPlaying(!playing);
  };

  const scrub = (t: number) => {
    setPlaying(false);
    setTime(t);
  };

  const selectFromList = useCallback(
    (id: string) => {
      const event = events.get(id);
      if (!event) return;
      setPlaying(false);
      setTime((t) => Math.max(t, Date.parse(event.properties.start)));
      setSelectedId(id);
      document.getElementById("map")?.scrollIntoView({ block: "nearest" });
    },
    [events],
  );

  return (
    <div className="flex min-h-svh flex-col lg:h-svh">
      {summary.isSample && (
        <p role="note" className="bg-gap px-4 py-2 text-center text-sm font-semibold text-black">
          Demonstration only. The vessels, events and figures on this page are synthetic, not real findings.
        </p>
      )}
      <header className="border-b border-line px-5 py-4">
        <h1 className="font-serif text-2xl leading-tight text-white lg:text-3xl">
          {summary.title}
        </h1>
        <p className="mt-1 text-muted">
          Fishing and cargo vessels that stop broadcasting their position near the {summary.area.name}
        </p>
      </header>

      <main className="flex flex-1 flex-col lg:min-h-0 lg:flex-row-reverse">
        <section
          id="map"
          aria-label="Map and timeline"
          className="flex h-[78svh] flex-col lg:h-auto lg:min-w-0 lg:flex-1"
        >
          <div className="relative min-h-0 flex-1">
            {data ? (
              <MapView
                data={data}
                bbox={summary.bbox}
                isSample={summary.isSample}
                nearBoundaryKm={summary.nearBoundaryKm}
                time={time}
                selected={visibleSelection}
                onSelect={setSelectedId}
              />
            ) : (
              <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-muted">
                {failed ? "The event data could not be loaded. Reload the page to try again." : "Loading events…"}
              </p>
            )}
            <Legend />
          </div>
          <Timeline
            min={min}
            max={max}
            time={time}
            playing={playing}
            disabled={!data}
            gaps={data?.gaps.features ?? []}
            onScrub={scrub}
            onTogglePlay={togglePlay}
          />
        </section>
        <Sidebar summary={summary} gaps={data?.gaps ?? null} selectedId={selectedId} onSelect={selectFromList} />
      </main>
    </div>
  );
}
