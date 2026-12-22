import { buildGpx } from "@/lib/gpx";
import type { ChatPlace } from "@/lib/types/api";
import {
  FIXED_DATE,
  makeEmptyPath,
  makePlace,
  makeReadyPath,
  makeRoute,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";

function stop(place: Partial<ChatPlace> = {}) {
  return makeRouteStop({ place: makePlace(place) });
}

function waypointNames(gpx: string) {
  return [...gpx.matchAll(/<wpt [^>]*>\s*<name>(.*?)<\/name>/g)].map(
    ([, name]) => name,
  );
}

describe("buildGpx", () => {
  it("writes the route name, the map credit and the stops", () => {
    const route = makeRoute({
      name: "Old Town walk",
      stops: [
        stop({ name: "Barbican", address: "Nowomiejska 15/17, Warszawa" }),
        stop({
          name: "Royal Castle",
          address: null,
          latitude: 52.24797,
          longitude: 21.0155,
        }),
      ],
    });

    expect(buildGpx(route)).toBe(
      `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Shmap" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>Old Town walk</name>
    <desc>Map data © OpenStreetMap contributors</desc>
    <copyright author="OpenStreetMap contributors">
      <license>https://www.openstreetmap.org/copyright</license>
    </copyright>
  </metadata>
  <wpt lat="52.231900" lon="21.006700">
    <name>1. Barbican</name>
    <desc>Nowomiejska 15/17, Warszawa</desc>
  </wpt>
  <wpt lat="52.247970" lon="21.015500">
    <name>2. Royal Castle</name>
  </wpt>
</gpx>
`,
    );
  });

  it("adds a ready path as a track after the stops, with its credit", () => {
    const gpx = buildGpx(
      makeRoute({
        name: "Bars & parks",
        path: makeReadyPath(),
        stops: [stop({ name: "Barbican" })],
      }),
    );

    expect(gpx).toContain(
      "    <desc>© openrouteservice.org by HeiGIT | Map data © OpenStreetMap contributors</desc>\n",
    );
    expect(gpx).toContain(
      `  </wpt>
  <trk>
    <name>Bars &amp; parks</name>
    <src>© openrouteservice.org by HeiGIT</src>
    <trkseg>
      <trkpt lat="52.229700" lon="21.012200"/>
      <trkpt lat="52.231900" lon="21.006700"/>
    </trkseg>
  </trk>
</gpx>
`,
    );
  });

  it.each(["NONE", "PENDING", "NO_ROUTE", "UNAVAILABLE"] as const)(
    "leaves out the track and its credit while the path is %s",
    (status) => {
      const gpx = buildGpx(
        makeRoute({ path: makeEmptyPath(status), stops: [stop()] }),
      );

      expect(gpx).toContain("<wpt ");
      expect(gpx).not.toContain("<trk");
      expect(gpx).not.toContain("openrouteservice");
    },
  );

  it("numbers every stop in order, also beyond 10", () => {
    const names = Array.from({ length: 12 }, (_, index) => `Place ${index}`);
    const route = makeRoute({ stops: names.map((name) => stop({ name })) });

    expect(waypointNames(buildGpx(route))).toEqual(
      names.map((name, index) => `${index + 1}. ${name}`),
    );
  });

  it("escapes characters that have a meaning in XML", () => {
    const gpx = buildGpx(
      makeRoute({
        name: `Tom's <best> "walk"`,
        stops: [stop({ name: "Bar & Grill", address: "R&D &amp; Co" })],
      }),
    );

    expect(gpx).toContain(
      "<name>Tom&apos;s &lt;best&gt; &quot;walk&quot;</name>",
    );
    expect(gpx).toContain("<name>1. Bar &amp; Grill</name>");
    expect(gpx).toContain("<desc>R&amp;D &amp;amp; Co</desc>");
  });

  it("keeps Polish letters and emoji", () => {
    const gpx = buildGpx(
      makeRoute({ name: "Łódź 🌳", stops: [stop({ name: "Księży Młyn 👨‍👩‍👧" })] }),
    );

    expect(gpx).toContain("<name>Łódź 🌳</name>");
    expect(waypointNames(gpx)).toEqual(["1. Księży Młyn 👨‍👩‍👧"]);
  });

  it("drops characters that XML doesn't allow", () => {
    const route = makeRoute({
      stops: [
        stop({ name: "Old\u0000 \u001BTown", address: "Line 1\nLine 2" }),
        stop({ name: "Half \uD83C emoji\uFFFF", address: "\u0007" }),
      ],
    });
    const gpx = buildGpx(route);

    expect(waypointNames(gpx)).toEqual(["1. Old Town", "2. Half  emoji"]);
    expect(gpx.match(/<desc>.*<\/desc>/g)).toEqual([
      "<desc>Map data © OpenStreetMap contributors</desc>",
      "<desc>Line 1 Line 2</desc>",
    ]);
  });

  it("writes very small and negative coordinates as plain numbers", () => {
    const route = makeRoute({
      stops: [stop({ latitude: 0.0000004, longitude: -0.1278 })],
    });

    expect(buildGpx(route)).toContain('<wpt lat="0.000000" lon="-0.127800">');
  });

  it("leaves out people and dates", () => {
    const anna = makeUser({ username: "anna_n", firstName: "Annabelle" });
    const gpx = buildGpx(
      makeRoute({
        createdBy: anna,
        path: makeReadyPath(),
        stops: [makeRouteStop({ addedBy: anna, addedAt: FIXED_DATE })],
      }),
    );

    expect(gpx).not.toMatch(/anna|Nowak/i);
    expect(gpx).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
