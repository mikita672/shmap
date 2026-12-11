/* eslint-disable @typescript-eslint/no-require-imports -- fresh imports record the import-time registration */

// The registration runs once at import; a mock records it (NativeWind's styles are compiled by
// Metro, so a className cannot be resolved in Jest).
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  cssInterop: jest.fn(),
}));

describe("lib/svg", () => {
  it("re-exports Svg with className mapped to style and its color to the color prop", () => {
    jest.isolateModules(() => {
      const { cssInterop } =
        require("nativewind") as typeof import("nativewind");
      const svg =
        require("react-native-svg") as typeof import("react-native-svg");
      const { Svg, Path } = require("@/lib/svg") as typeof import("@/lib/svg");

      expect(Svg).toBe(svg.default);
      expect(Path).toBe(svg.Path);
      expect(cssInterop).toHaveBeenCalledTimes(1);
      expect(cssInterop).toHaveBeenCalledWith(svg.default, {
        className: { target: "style", nativeStyleToProp: { color: true } },
      });
    });
  });
});
