/* eslint-disable @typescript-eslint/no-require-imports -- fresh imports record the import-time registration */

// The registration runs once at import; a mock records it (NativeWind's styles are compiled by
// Metro, so a className cannot be resolved in Jest).
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  cssInterop: jest.fn(),
}));

describe("lib/icons", () => {
  it("re-exports both icon sets with className mapped to style and color", () => {
    jest.isolateModules(() => {
      const { cssInterop } =
        require("nativewind") as typeof import("nativewind");
      const vectorIcons =
        require("@expo/vector-icons") as typeof import("@expo/vector-icons");
      const { MaterialIcons, Ionicons } =
        require("@/lib/icons") as typeof import("@/lib/icons");

      const mapping = {
        className: { target: "style", nativeStyleToProp: { color: true } },
      };
      expect(MaterialIcons).toBe(vectorIcons.MaterialIcons);
      expect(Ionicons).toBe(vectorIcons.Ionicons);
      expect(cssInterop).toHaveBeenCalledTimes(2);
      expect(cssInterop).toHaveBeenCalledWith(
        vectorIcons.MaterialIcons,
        mapping,
      );
      expect(cssInterop).toHaveBeenCalledWith(vectorIcons.Ionicons, mapping);
    });
  });
});
