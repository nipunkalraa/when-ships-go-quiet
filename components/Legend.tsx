import { useEffect, useState, type ReactNode } from "react";

function Row({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <svg width="24" height="14" aria-hidden="true">
        {swatch}
      </svg>
      {children}
    </li>
  );
}

export function Legend() {
  const [open, setOpen] = useState(true);
  // On a phone it would cover much of the map, so start it closed.
  useEffect(() => setOpen(window.matchMedia("(min-width: 1024px)").matches), []);

  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="absolute left-3 top-3 z-10 rounded border border-line bg-panel/95 px-3 py-2 text-xs"
    >
      <summary className="cursor-pointer font-semibold text-white">Legend</summary>
      <ul className="mt-2 space-y-1.5">
        <Row swatch={<circle cx="12" cy="7" r="5" className="fill-gap" />}>Went quiet here (pulses while silent)</Row>
        <Row swatch={<circle cx="12" cy="7" r="4.5" strokeWidth="2" className="fill-none stroke-loiter" />}>
          Loitering (drifting far from shore)
        </Row>
        <Row
          swatch={<line x1="1" x2="23" y1="7" y2="7" strokeWidth="2" strokeDasharray="4 3" className="stroke-gap" />}
        >
          Last signal to next signal
        </Row>
        <Row swatch={<line x1="1" x2="23" y1="7" y2="7" className="stroke-muted" />}>Straight line between events</Row>
        <Row swatch={<line x1="1" x2="23" y1="7" y2="7" strokeWidth="2" className="stroke-white" />}>
          Boundary
        </Row>
      </ul>
      <p className="mt-2 text-muted">Select an event to see only its vessel&rsquo;s lines.</p>
    </details>
  );
}
