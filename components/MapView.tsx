"use client";

import { PathStyleExtension, type PathStyleExtensionProps } from "@deck.gl/extensions";
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { AttributionControl, Map as MapLibre, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BBox, GapFeature, LoiteringFeature, TrackFeature } from "@/lib/types";
import { EventDetails } from "./EventDetails";
import type { MapData } from "./Investigation";

const BASEMAP = "https://tiles.openfreemap.org/styles/dark";

// Keep in step with the palette in globals.css.
const GAP: [number, number, number] = [230, 159, 0];
const LOITER: [number, number, number] = [86, 180, 233];
const LINK: [number, number, number] = [154, 167, 180];
const INK: [number, number, number] = [12, 17, 22];
const WHITE: [number, number, number] = [255, 255, 255];

setWorkerUrl(new URL(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/maplibre-gl-worker.mjs`, window.location.href).href);

const dash = new PathStyleExtension({ dash: true });
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type AnyEvent = GapFeature | LoiteringFeature;
const position = (f: AnyEvent) => f.geometry.coordinates as [number, number];
const path = (f: TrackFeature) => f.geometry.coordinates as [number, number][];

interface Props {
  data: MapData;
  bbox: BBox;
  isSample: boolean;
  nearBoundaryKm: number;
  time: number;
  selected: AnyEvent | null;
  onSelect: (id: string | null) => void;
}

export default function MapView({ data, bbox, isSample, nearBoundaryKm, time, selected, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ map: MapLibre; overlay: MapboxOverlay } | null>(null);
  const [popupNode] = useState(() => document.createElement("div"));

  useEffect(() => {
    const map = new MapLibre({
      container: container.current!,
      style: BASEMAP,
      bounds: bbox,
      fitBoundsOptions: { padding: 12 },
      attributionControl: false,
      dragRotate: false,
      // On phones one finger scrolls the page and two move the map.
      cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: [
          ...(isSample ? [] : ['<a href="https://globalfishingwatch.org">Powered by Global Fishing Watch.</a>']),
          '<a href="https://www.marineregions.org">Marine Regions</a>',
        ],
      }),
    );
    // The credits open expanded and cover much of a phone screen; leave the button to reopen them.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      const credits = container.current!.querySelector(".maplibregl-ctrl-attrib");
      map.once("idle", () => {
        credits?.classList.remove("maplibregl-compact-show");
        credits?.removeAttribute("open");
      });
    }
    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
      pickingRadius: 8,
      getCursor: ({ isHovering, isDragging }) => (isDragging ? "grabbing" : isHovering ? "pointer" : "grab"),
    });
    map.addControl(overlay);
    setView({ map, overlay });
    return () => {
      setView(null);
      map.remove();
    };
  }, [bbox, isSample]);

  const selectedVessel = selected?.properties.vesselId;

  const shown = useMemo(() => {
    const started = (f: AnyEvent) => Date.parse(f.properties.start) <= time;
    const gaps = data.gaps.features.filter(started);
    // A line appears only once the later of its two positions is known.
    // With an event open, only that vessel's lines are drawn.
    const tracks = data.tracks.features.filter(
      (f) =>
        Date.parse(f.properties.end) <= time && (!selectedVessel || f.properties.vesselId === selectedVessel),
    );
    return {
      gaps,
      stillDark: gaps.filter((f) => !f.properties.end || Date.parse(f.properties.end) > time),
      loitering: data.loitering.features.filter(started),
      links: tracks.filter((f) => f.properties.kind === "link"),
      darkLegs: tracks.filter((f) => f.properties.kind === "dark"),
    };
  }, [data, time, selectedVessel]);

  useEffect(() => {
    if (!view) return;
    const onClick = ({ object }: { object?: AnyEvent }) => {
      if (object) onSelect(object.properties.id);
    };

    const layers = [
      new GeoJsonLayer({
        id: "area",
        data: data.area,
        filled: false,
        stroked: true,
        getLineColor: WHITE,
        lineWidthUnits: "pixels",
        getLineWidth: 1.5,
      }),
      new PathLayer<TrackFeature>({
        id: "links",
        data: shown.links,
        getPath: path,
        getColor: [...LINK, selected ? 200 : 35],
        widthUnits: "pixels",
        getWidth: 1,
      }),
      new PathLayer<TrackFeature, PathStyleExtensionProps<TrackFeature>>({
        id: "dark-legs",
        data: shown.darkLegs,
        getPath: path,
        getColor: [...GAP, selected ? 255 : 65],
        widthUnits: "pixels",
        getWidth: 1.5,
        getDashArray: [4, 3],
        extensions: [dash],
      }),
      new ScatterplotLayer<LoiteringFeature>({
        id: "loitering",
        data: shown.loitering,
        getPosition: position,
        radiusUnits: "pixels",
        getRadius: 5,
        // Nearly invisible fill, so the middle of the ring can be clicked too.
        getFillColor: [...LOITER, 25],
        stroked: true,
        getLineColor: LOITER,
        lineWidthUnits: "pixels",
        getLineWidth: 2,
        pickable: true,
        onClick,
      }),
      new ScatterplotLayer<GapFeature>({
        id: "gaps",
        data: shown.gaps,
        getPosition: position,
        radiusUnits: "pixels",
        getRadius: 6,
        getFillColor: GAP,
        stroked: true,
        getLineColor: INK,
        lineWidthUnits: "pixels",
        getLineWidth: 1,
        pickable: true,
        onClick,
      }),
      new ScatterplotLayer<AnyEvent>({
        id: "selected",
        data: selected ? [selected] : [],
        getPosition: position,
        radiusUnits: "pixels",
        getRadius: 11,
        filled: false,
        stroked: true,
        getLineColor: WHITE,
        lineWidthUnits: "pixels",
        getLineWidth: 2,
      }),
    ];
    // phase runs 0 to 1 as the ring grows and fades.
    const pulse = (phase: number) =>
      new ScatterplotLayer<GapFeature>({
        id: "pulse",
        data: shown.stillDark,
        getPosition: position,
        radiusUnits: "pixels",
        getRadius: 1,
        radiusScale: 7 + phase * 15,
        filled: false,
        stroked: true,
        getLineColor: GAP,
        lineWidthUnits: "pixels",
        getLineWidth: 2,
        opacity: 1 - phase,
      });

    if (!shown.stillDark.length || reducedMotion()) {
      view.overlay.setProps({ layers: [...layers, pulse(0.3)] });
      return;
    }
    let frame = requestAnimationFrame(function draw(now) {
      view.overlay.setProps({ layers: [...layers, pulse((now % 1600) / 1600)] });
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [view, data, shown, selected, onSelect]);

  useEffect(() => {
    if (!view || !selected) return;
    const popup = new Popup({ maxWidth: "320px", anchor: "bottom", offset: 14, closeOnClick: false })
      .setLngLat(position(selected))
      .setDOMContent(popupNode)
      .addTo(view.map);
    const closed = () => onSelect(null);
    popup.on("close", closed);
    // The popup sits above its event, so push the event down to centre the pair.
    const shift = popup.getElement().offsetHeight / 2;
    view.map.easeTo({ center: position(selected), offset: [0, shift], duration: reducedMotion() ? 0 : 500 });
    return () => {
      popup.off("close", closed);
      popup.remove();
    };
  }, [view, selected, popupNode, onSelect]);

  return (
    <>
      <div ref={container} role="region" aria-label="Map of events" className="absolute! inset-0" />
      {selected && createPortal(<EventDetails event={selected} nearBoundaryKm={nearBoundaryKm} />, popupNode)}
    </>
  );
}
