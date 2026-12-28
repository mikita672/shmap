import MapApps from "@/modules/map-apps/src/MapAppsModule";

describe("MapAppsModule", () => {
  it("is null when the native module is not in the binary (Jest, iOS, Expo Go)", () => {
    expect(MapApps).toBeNull();
  });

  it("is the optional native module named MapApps when it exists", () => {
    const nativeModule = { canOpen: jest.fn(), open: jest.fn() };
    const requireOptionalNativeModule = jest.fn(() => nativeModule);
    let loaded: unknown;
    jest.isolateModules(() => {
      jest.doMock("expo", () => ({ requireOptionalNativeModule }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module registry needs require
      loaded = require("@/modules/map-apps/src/MapAppsModule").default;
    });

    expect(requireOptionalNativeModule).toHaveBeenCalledWith("MapApps");
    expect(loaded).toBe(nativeModule);
  });
});
