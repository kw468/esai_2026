import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { geoAlbersUsa, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { MapGeometry } from "../src/results/types";
import { parseCsv } from "../src/shared/csv";

// Fixed illustrative selection, not the scoring universe or a claimed traffic ranking.
const places: Record<string, string> = {
  ATL: "Atlanta",
  DFW: "Dallas–Fort Worth",
  DEN: "Denver",
  ORD: "Chicago O’Hare",
  LAX: "Los Angeles",
  JFK: "New York JFK",
  LAS: "Las Vegas",
  MCO: "Orlando",
  CLT: "Charlotte",
  SEA: "Seattle",
  MIA: "Miami",
  PHX: "Phoenix",
  EWR: "Newark",
  SFO: "San Francisco",
  IAH: "Houston",
  BOS: "Boston",
  MSP: "Minneapolis–St. Paul",
  DTW: "Detroit",
  FLL: "Fort Lauderdale",
  PHL: "Philadelphia",
  LGA: "New York LaGuardia",
  BWI: "Baltimore",
  SLC: "Salt Lake City",
  DCA: "Washington National",
  SAN: "San Diego",
  TPA: "Tampa",
  IAD: "Washington Dulles",
  BDL: "Hartford / Bradley",
  HNL: "Honolulu",
  ANC: "Anchorage",
};

const directory = resolve(import.meta.dir, "../public/results");
await mkdir(directory, { recursive: true });
const source = JSON.parse(
  await readFile(
    resolve(import.meta.dir, "../node_modules/us-atlas/states-10m.json"),
    "utf8",
  ),
) as Topology<{ states: GeometryCollection }>;
const states = feature(source, source.objects.states);
// Puerto Rico is outside this composite projection; no map marker is silently placed there.
states.features = states.features.filter((state) => state.id !== "72");
const projection = geoAlbersUsa().fitExtent(
  [
    [30, 30],
    [910, 555],
  ],
  states,
);
const path = geoPath(projection).digits(1);
const crosswalk = resolve(
  import.meta.dir,
  "../../Competition_Data/initial/metadata/bts_airport_weather_crosswalk.csv",
);
const rows = parseCsv(await readFile(crosswalk, "utf8"));
const header = rows.shift() ?? [];
const column = (name: string): number => {
  const index = header.indexOf(name);
  if (index < 0) throw new Error(`Missing ${name}`);
  return index;
};
const airports: MapGeometry["airports"] = Object.entries(places).map(
  ([code, name]) => {
    const row = rows.find((entry) => entry[column("bts_airport")] === code);
    if (!row) throw new Error(`Missing coordinates for ${code}`);
    const point = projection([
      Number(row[column("lon")]),
      Number(row[column("lat")]),
    ]);
    if (!point) throw new Error(`Airport outside map: ${code}`);
    const [x, y] = point.map((n) => Math.round(n * 10) / 10) as [
      number,
      number,
    ];
    return {
      code,
      name,
      x,
      y,
      labelX: x + 15,
      labelY: y - 10,
      anchor: "start",
    };
  },
);

// Northeast callouts keep neighboring airport labels separate.
for (const [index, code] of [
  "BOS",
  "BDL",
  "LGA",
  "JFK",
  "EWR",
  "PHL",
  "BWI",
  "DCA",
  "IAD",
].entries()) {
  const airport = airports.find((entry) => entry.code === code);
  if (!airport) continue;
  airport.labelX = 937;
  airport.labelY = 125 + index * 27;
  airport.anchor = "end";
}
const offsets: Record<string, [number, number]> = {
  MIA: [22, 28],
  FLL: [25, -10],
  SAN: [20, 25],
  LAX: [-22, -6],
  SFO: [-18, -10],
  TPA: [-22, 7],
  MCO: [22, -10],
  ORD: [-20, -16],
};
for (const airport of airports) {
  const offset = offsets[airport.code];
  if (offset) {
    airport.labelX = airport.x + offset[0];
    airport.labelY = airport.y + offset[1];
    airport.anchor = offset[0] < 0 ? "end" : "start";
  }
}
const geometry: MapGeometry = {
  width: 970,
  height: 585,
  states: states.features.map((state) => ({
    name: String((state.properties as { name?: string })?.name),
    path: path(state) ?? "",
  })),
  airports,
};
await writeFile(resolve(directory, "map.json"), JSON.stringify(geometry));
const licenses = await Promise.all(
  ["us-atlas", "d3-geo", "topojson-client"].map(
    async (library) =>
      `${library}\n${await readFile(resolve(import.meta.dir, "../node_modules", library, "LICENSE"), "utf8")}`,
  ),
);
await writeFile(resolve(directory, "map-licenses.txt"), licenses.join("\n\n"));
console.log(
  `Built map with ${airports.length} airports. No flight outcomes included.`,
);
