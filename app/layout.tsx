import type { Metadata } from "next";
import type { ReactNode } from "react";
import { config } from "@/investigation.config";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: `Going Dark: vessels that switch off AIS near the ${config.area.name}`,
  description: "A visual investigation of apparent AIS disabling and loitering by fishing and cargo vessels.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
