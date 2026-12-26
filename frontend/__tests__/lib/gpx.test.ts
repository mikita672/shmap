import { Platform, Share } from "react-native";
import { toast } from "sonner-native";

import { buildGpx, getGpxFileName } from "@/lib/gpx";
import { deleteSharedGpx, saveGpx } from "@/lib/save-gpx";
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

// Native modules: the system save screen, and files at the address it returns.
let mockMapApps: { createDocument: jest.Mock } | null = null;
jest.mock("@/modules/map-apps/src/MapAppsModule", () => ({
  __esModule: true,
  get default() {
    return mockMapApps;
  },
}));
const mockFiles = new Map<string, string>();
const mockWrite = jest.fn();
const mockDelete = jest.fn();
jest.mock("expo-file-system", () => {
  class Entry {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join("/");
    }
  }
  return {
    Paths: { cache: "file:///cache" },
    Directory: class extends Entry {
      private getFiles() {
        return [...mockFiles.keys()].filter((uri) =>
          uri.startsWith(`${this.uri}/`),
        );
      }
      get exists() {
        return this.getFiles().length > 0;
      }
      delete() {
        mockDelete(this.uri);
        this.getFiles().forEach((uri) => mockFiles.delete(uri));
      }
    },
    File: class extends Entry {
      create() {
        mockFiles.set(this.uri, "");
      }
      async write(text: string) {
        await Promise.resolve();
        mockWrite(this.uri, text);
        mockFiles.set(this.uri, text);
      }
      delete() {
        mockDelete(this.uri);
        mockFiles.delete(this.uri);
      }
    },
  };
});

beforeEach(() => {
  mockFiles.clear();
  mockWrite.mockReset();
  mockDelete.mockReset();
});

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

describe("getGpxFileName", () => {
  it("uses the local date and time", () => {
    expect(getGpxFileName(new Date(2026, 11, 22, 22, 45, 30))).toBe(
      "shmap_export_2026-12-22_22-45-30.gpx",
    );
  });

  it("pads every part to two digits", () => {
    expect(getGpxFileName(new Date(2027, 0, 5, 7, 3, 9))).toBe(
      "shmap_export_2027-01-05_07-03-09.gpx",
    );
  });
});

describe("saveGpx on Android", () => {
  const URI = "content://com.android.providers.downloads.documents/document/1";
  const route = makeRoute({
    name: "Łódź walk",
    path: makeReadyPath(),
    stops: [stop()],
  });
  let createDocument: jest.Mock;

  beforeEach(() => {
    createDocument = jest.fn().mockResolvedValue(URI);
    mockMapApps = { createDocument };
  });

  it("writes the route to the file the user chose", async () => {
    await saveGpx(route);

    expect(createDocument).toHaveBeenCalledWith(
      expect.stringMatching(
        /^shmap_export_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.gpx$/,
      ),
      "application/gpx+xml",
    );
    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockWrite).toHaveBeenCalledWith(URI, buildGpx(route));
    expect(toast.success).toHaveBeenCalledWith("GPX file saved");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("does nothing when the user cancels", async () => {
    createDocument.mockResolvedValue(null);

    await saveGpx(route);

    expect(mockWrite).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("deletes the empty file when writing fails", async () => {
    mockWrite.mockImplementation(() => {
      throw new Error("no space left");
    });

    await saveGpx(route);

    expect(mockDelete).toHaveBeenCalledWith(URI);
    expect(toast.error).toHaveBeenCalledWith("Couldn't save the GPX file");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("still reports the failure when the empty file can't be deleted", async () => {
    mockWrite.mockImplementation(() => {
      throw new Error("no space left");
    });
    mockDelete.mockImplementation(() => {
      throw new Error("not allowed");
    });

    await saveGpx(route);

    expect(toast.error).toHaveBeenCalledWith("Couldn't save the GPX file");
  });

  it("reports when the save screen doesn't open, and works the next time", async () => {
    createDocument.mockRejectedValueOnce(new Error("no activity found"));

    await saveGpx(route);
    expect(toast.error).toHaveBeenCalledWith("Couldn't save the GPX file");

    await saveGpx(route);
    expect(mockFiles.get(URI)).toBe(buildGpx(route));
    expect(toast.success).toHaveBeenCalledWith("GPX file saved");
  });

  it("reports when the build has no native module", async () => {
    mockMapApps = null;

    await saveGpx(route);

    expect(toast.error).toHaveBeenCalledWith("Couldn't save the GPX file");
  });

  it("ignores a second tap while the save screen is open", async () => {
    let answer!: (uri: string) => void;
    createDocument.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    const first = saveGpx(route);
    await saveGpx(route);
    expect(createDocument).toHaveBeenCalledTimes(1);

    answer(URI);
    await first;
    expect(mockWrite).toHaveBeenCalledTimes(1);
  });
});

describe("saveGpx on iPhone", () => {
  const route = makeRoute({ name: "Łódź walk", stops: [stop()] });
  let share: jest.SpyInstance;

  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "ios");
    jest.useFakeTimers({ now: new Date(2026, 11, 22, 22, 45, 30) });
    share = jest.spyOn(Share, "share").mockResolvedValue({
      action: Share.sharedAction,
      activityType: undefined,
    });
  });

  afterEach(() => jest.useRealTimers());

  it("shares a complete file, without a toast of our own", async () => {
    let sharedText: string | undefined;
    share.mockImplementation(async ({ url }) => {
      sharedText = mockFiles.get(url);
      return { action: Share.sharedAction };
    });

    await saveGpx(route);

    expect(share).toHaveBeenCalledWith({
      url: "file:///cache/gpx/shmap_export_2026-12-22_22-45-30.gpx",
    });
    expect(sharedText).toBe(buildGpx(route));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("does nothing more when the user cancels", async () => {
    share.mockResolvedValue({ action: Share.dismissedAction });

    await saveGpx(route);

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("keeps only the newest file", async () => {
    await saveGpx(route);
    jest.setSystemTime(new Date(2026, 11, 22, 22, 50, 0));
    await saveGpx(route);

    expect([...mockFiles.keys()]).toEqual([
      "file:///cache/gpx/shmap_export_2026-12-22_22-50-00.gpx",
    ]);
  });

  it("exports again even if the share sheet never answered", async () => {
    share.mockReturnValueOnce(new Promise(() => {}));

    void saveGpx(route);
    await saveGpx(route);

    expect(share).toHaveBeenCalledTimes(2);
  });

  it("reports when the file can't be written", async () => {
    mockWrite.mockImplementation(() => {
      throw new Error("no space left");
    });

    await saveGpx(route);

    expect(share).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Couldn't save the GPX file");
  });

  it("reports when the share sheet doesn't open", async () => {
    share.mockRejectedValue(new Error("no view controller"));

    await saveGpx(route);

    expect(toast.error).toHaveBeenCalledWith("Couldn't save the GPX file");
  });
});

describe("deleteSharedGpx", () => {
  const OLD_FILE = "file:///cache/gpx/shmap_export_2026-12-22_22-45-30.gpx";

  it("deletes the shared file and nothing else", () => {
    mockFiles.set(OLD_FILE, "<gpx/>");
    mockFiles.set("file:///cache/avatar.jpg", "image");

    deleteSharedGpx();

    expect([...mockFiles.keys()]).toEqual(["file:///cache/avatar.jpg"]);
  });

  it("does nothing when there is no shared file", () => {
    deleteSharedGpx();

    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("doesn't throw when deleting fails", () => {
    mockFiles.set(OLD_FILE, "<gpx/>");
    mockDelete.mockImplementation(() => {
      throw new Error("not allowed");
    });

    expect(() => deleteSharedGpx()).not.toThrow();
  });
});
