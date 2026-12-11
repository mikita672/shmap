/* eslint-disable @typescript-eslint/no-require-imports -- fresh imports record the import-time registration */

// The registration runs once at import; a mock records it (NativeWind's styles are compiled by
// Metro, so a className cannot be resolved in Jest).
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  cssInterop: jest.fn(),
}));

describe("lib/image", () => {
  it("re-exports expo-image's Image with className mapped to style", () => {
    jest.isolateModules(() => {
      const { cssInterop } =
        require("nativewind") as typeof import("nativewind");
      const { Image: ExpoImage } =
        require("expo-image") as typeof import("expo-image");
      const { Image } = require("@/lib/image") as typeof import("@/lib/image");

      expect(Image).toBe(ExpoImage);
      expect(cssInterop).toHaveBeenCalledTimes(1);
      expect(cssInterop).toHaveBeenCalledWith(ExpoImage, {
        className: "style",
      });
    });
  });
});
