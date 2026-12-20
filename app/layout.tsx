import type { Metadata } from "next";
import type { ReactNode } from "react";
import { config } from "@/investigation.config";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: `${config.title}: ships that stop broadcasting near the ${config.area.name}`,
  description: "A visual investigation of fishing and cargo vessels that drop out of sight at sea.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
