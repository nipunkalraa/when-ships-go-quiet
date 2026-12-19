const DAY = 86_400_000;

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export const formatDate = (t: string | number) => dateFmt.format(new Date(t));
export const formatDateTime = (t: string | number) => `${timeFmt.format(new Date(t))} UTC`;
/** The config's end date is exclusive; readers expect the last day included. */
export const lastDay = (exclusiveEnd: string) => formatDate(Date.parse(exclusiveEnd) - DAY);

export const formatNumber = (n: number, digits = 0) => n.toLocaleString("en-GB", { maximumFractionDigits: digits });
export const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

export function formatLatLon([lon, lat]: [number, number]): string {
  const part = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(3)}°${v >= 0 ? pos : neg}`;
  return `${part(lat, "N", "S")}, ${part(lon, "E", "W")}`;
}

// Flags common in distant-water fleets and shipping registries. Anything else shows its ISO code.
const FLAGS: Record<string, string> = {
  ARG: "Argentina", BHS: "Bahamas", BLZ: "Belize", BRA: "Brazil", CHL: "Chile", CHN: "China", CMR: "Cameroon",
  COK: "Cook Islands", COL: "Colombia", CRI: "Costa Rica", CYP: "Cyprus", DNK: "Denmark", ECU: "Ecuador", ESP: "Spain", FRA: "France",
  GBR: "United Kingdom", GRC: "Greece", GTM: "Guatemala", HKG: "Hong Kong", IDN: "Indonesia", JPN: "Japan", KOR: "South Korea",
  LBR: "Liberia", MEX: "Mexico", MHL: "Marshall Islands", MLT: "Malta", NIC: "Nicaragua", NLD: "Netherlands",
  NOR: "Norway", PAN: "Panama", PER: "Peru", PHL: "Philippines", PRT: "Portugal", RUS: "Russia", SGP: "Singapore",
  SLV: "El Salvador", TWN: "Taiwan", USA: "United States", VEN: "Venezuela", VUT: "Vanuatu",
  XAA: "Sample flag A", XAB: "Sample flag B", XAC: "Sample flag C", XAD: "Sample flag D",
};

export const flagName = (code: string | null) => (!code || code === "UNKNOWN" ? "Unknown flag" : (FLAGS[code] ?? code));
