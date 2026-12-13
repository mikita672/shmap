import { decodePath } from "@/lib/polyline";
import { makeReadyPath } from "@/test/fixtures";

describe("decodePath", () => {
  it("decodes a precision-5 polyline into a GeoJSON line in [lng, lat] order", () => {
    const path = makeReadyPath();
    if (path.status !== "READY") throw new Error("expected a READY path");

    expect(decodePath(path.polyline)).toEqual({
      type: "LineString",
      coordinates: [
        [21.0122, 52.2297],
        [21.0067, 52.2319],
      ],
    });
  });

  it("decodes an empty polyline into a line without coordinates", () => {
    expect(decodePath("")).toEqual({ type: "LineString", coordinates: [] });
  });
});
