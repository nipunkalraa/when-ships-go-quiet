# When Ships Go Quiet

Fishing and cargo vessels that stop broadcasting their position near the Galápagos EEZ.

A visual investigation of where fishing and cargo vessels appear to disable their AIS transponders, and where they loiter, around a maritime boundary. Data comes from [Global Fishing Watch](https://globalfishingwatch.org) (GFW).

> **The committed data is synthetic.** It exists so the site renders without a token. Vessel names, MMSIs, flags and events are made up, and the page shows a permanent banner saying so. The Galápagos EEZ boundary is real. Running the fetch script replaces the sample with real events and removes the banner.

## Run it

Needs Node 20.12 or later.

```sh
npm install
npm run dev
```

Open http://localhost:3000.

## Use real data

1. Create a free account and request an API token at https://globalfishingwatch.org/our-apis/tokens.
2. Copy `.env.example` to `.env.local` and set `GFW_TOKEN`. Git ignores `.env.local`, and only the fetch script reads the token.
3. Run `npm run fetch`.

This rewrites the files in `public/data`. Review them, then commit them: the site is built from what is committed. `npm run sample` restores the synthetic data.

### Change the area or dates

Edit [`investigation.config.ts`](investigation.config.ts), then run `npm run fetch` again.

| Setting | Meaning |
| --- | --- |
| `title` | Name of the investigation, shown at the top of the page. |
| `bbox` | Search area: `[west, south, east, north]` in degrees. It must not cross the antimeridian. |
| `startDate`, `endDate` | UTC dates. The end date is exclusive. |
| `areaGeoJsonPath` | Boundary file, Polygon or MultiPolygon in WGS84. |
| `area` | Name and source shown on the page. |
| `vesselTypes` | GFW vessel types to include. |
| `gapSearchPadDegrees` | How far beyond the box to look for gaps that began inside it. |
| `minLoiteringHours` | Shortest loitering event shown on the map. |

To download another EEZ from [Marine Regions](https://www.marineregions.org), replace `8403` with its MRGID:

```
https://geo.vliz.be/geoserver/MarineRegions/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=eez&cql_filter=mrgid=8403&outputFormat=application/json
```

For marine protected areas, download a boundary from [Protected Planet](https://www.protectedplanet.net). Read the first limitation below before choosing a coastal one.

## Deploy

The build is a plain static export. No server or environment variable is needed, so do not add `GFW_TOKEN` to the host.

**Vercel:** push the repo to GitHub, import it at https://vercel.com/new and accept the detected Next.js settings.

**GitHub Pages:** set *Settings > Pages > Source* to "GitHub Actions", then run the "Deploy to GitHub Pages" workflow from the Actions tab.

## How it fits together

```
Global Fishing Watch API          Marine Regions boundary
          \                          /
           scripts/fetch.ts (run by hand, needs the token)
                       |
              scripts/lib/build.ts (clean, measure, summarise)
                       |
              public/data/*.geojson + summary.json (committed)
                       |
              next build (static export to out/)
                       |
              Vercel or GitHub Pages (plain files)
                       |
              Browser: MapLibre basemap + deck.gl event layers
```

All the analysis happens before the build. The site has no server, database or secret, and every figure on the page can be traced to a committed file.

## Method

`scripts/fetch.ts` queries the [GFW Events API v3](https://globalfishingwatch.org/our-apis/documentation/docs/v3/events/get-all-events) for gap and loitering events in the bounding box and date range.

- **Gaps.** GFW's gap dataset holds only silences it models as likely deliberate: at least 12 hours long, starting at least 50 nautical miles from shore, in an area with good satellite reception, after a run of regular signals. See [GFW's data caveats](https://globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats).
- **Search.** GFW matches a gap on the average of its two end positions. The script searches 15 degrees beyond the bounding box, then keeps gaps whose last signal was inside it.
- **Loitering.** The map shows events of at least 12 hours by vessels that also had a gap. `summary.json` counts every event found.
- **Dark hours.** The sum of the full duration of each gap that has ended. `summary.json` also gives the hours that fall inside the time window.
- **Position.** A gap is placed at the vessel's last signal before it. Whether it is inside the area, and how far it is from the outer boundary, are measured from there using the full-detail polygon.
- **Lines are not tracks.** GFW's public API has no vessel track endpoint. The lines join the known positions of each vessel's events (gaps, loitering, fishing, encounters, port visits) when they are no more than 7 days apart.

## Limitations

- **Coastal areas are mostly invisible.** Gaps starting within 50 nautical miles of shore are excluded at source. The Galápagos Marine Reserve lies largely inside that distance, which is why this project uses the EEZ boundary.
- A gap is not proof of intent, and neither a gap nor loitering is proof of illegal activity.
- Names, MMSIs and flags are self-reported and can be wrong or spoofed. A vessel that changes identity can be counted more than once.
- Loitering can be ordinary fishing: squid boats drift while they work.
- Vessels that never broadcast AIS do not appear.

Before publishing anything about a named vessel, corroborate it independently and offer a right of reply.

## Project layout

```
investigation.config.ts   Area, dates and vessel types
scripts/fetch.ts          GFW to public/data
scripts/make-sample.ts    Synthetic data to public/data
scripts/lib/              API client, and the transform both scripts share
data-src/                 Full-detail boundary polygon
public/data/              Files the site reads
components/, app/, lib/   The site (Next.js, MapLibre GL JS, deck.gl)
tests/                    Geometry, summary and line-building tests (npm test)
```

## Data credits and licences

- Events: Global Fishing Watch, [CC BY-NC 4.0](https://globalfishingwatch.org/our-apis/documentation/docs/license-rate-limits). Non-commercial use only, with attribution.
- Boundary: Flanders Marine Institute (VLIZ), [Marine Regions](https://www.marineregions.org/eezdetails.php?mrgid=8403), CC BY 4.0.
- Basemap: [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, data from OpenStreetMap.
