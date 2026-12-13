import AppChooser from "@/modules/app-chooser/src/AppChooserModule";

describe("AppChooserModule", () => {
  it("is null when the native module is not in the binary (Jest, iOS, Expo Go)", () => {
    expect(AppChooser).toBeNull();
  });

  it("is the optional native module named AppChooser when it exists", () => {
    const nativeModule = { openWithChooser: jest.fn() };
    const requireOptionalNativeModule = jest.fn(() => nativeModule);
    let loaded: unknown;
    jest.isolateModules(() => {
      jest.doMock("expo", () => ({ requireOptionalNativeModule }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module registry needs require
      loaded = require("@/modules/app-chooser/src/AppChooserModule").default;
    });

    expect(requireOptionalNativeModule).toHaveBeenCalledWith("AppChooser");
    expect(loaded).toBe(nativeModule);
  });
});
