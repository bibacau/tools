import { readFile, writeFile, mkdir } from "node:fs/promises";
import { feature } from "topojson-client";
import { geoEquirectangular, geoPath } from "d3-geo";
const topology = JSON.parse(
  await readFile("node_modules/world-atlas/countries-110m.json", "utf8"),
);
const countries = feature(topology, topology.objects.countries);
const projection = geoEquirectangular()
  .scale(1000 / (2 * Math.PI))
  .translate([500, 250]);
const path = geoPath(projection);
await mkdir("public/network", { recursive: true });
await writeFile(
  "public/network/world-map.json",
  JSON.stringify({
    width: 1000,
    height: 500,
    source: "Natural Earth, via world-atlas 2.0.2; public-domain geography",
    countries: countries.features.map((f) => ({
      name: f.properties.name,
      path: path(f),
    })),
  }) + "\n",
);
let notices =
  "Network tool map: Natural Earth public-domain country boundaries via world-atlas 2.0.2. https://www.naturalearthdata.com/about/terms-of-use/\nGenerated offline with topojson-client and d3-geo. These build tools retain their licenses below.\n\n";
for (const pkg of ["world-atlas", "topojson-client", "d3-geo"]) {
  for (const file of ["LICENSE", "LICENSE.md"]) {
    try {
      notices +=
        "=== " +
        pkg +
        " ===\n" +
        (await readFile("node_modules/" + pkg + "/" + file, "utf8")) +
        "\n";
      break;
    } catch {}
  }
}
await writeFile("licenses/network-tools.txt", notices);
console.log("Prepared bundled world-map paths.");
