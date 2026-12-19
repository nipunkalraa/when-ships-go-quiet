import { readFile } from "node:fs/promises";
import { Investigation } from "@/components/Investigation";
import type { Summary } from "@/lib/types";

// Read at build time, so the findings, methodology and limitations are in the HTML itself.
export default async function Page() {
  const summary = JSON.parse(await readFile("public/data/summary.json", "utf8")) as Summary;
  return <Investigation summary={summary} />;
}
