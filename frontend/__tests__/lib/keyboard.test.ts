/* eslint-disable @typescript-eslint/no-require-imports -- fresh imports record the import-time registration */

// The registration runs once at import; a mock records it (NativeWind's styles are compiled by
// Metro, so a className cannot be resolved in Jest).
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  cssInterop: jest.fn(),
}));

describe("lib/keyboard", () => {
  it("re-exports the keyboard controller's components with their class names mapped to styles", () => {
    jest.isolateModules(() => {
      const { cssInterop } =
        require("nativewind") as typeof import("nativewind");
      const controller =
        require("react-native-keyboard-controller") as typeof import("react-native-keyboard-controller");
      const { KeyboardAvoidingView, KeyboardAwareScrollView } =
        require("@/lib/keyboard") as typeof import("@/lib/keyboard");

      expect(KeyboardAvoidingView).toBe(controller.KeyboardAvoidingView);
      expect(KeyboardAwareScrollView).toBe(controller.KeyboardAwareScrollView);
      expect(cssInterop).toHaveBeenCalledTimes(2);
      expect(cssInterop).toHaveBeenCalledWith(controller.KeyboardAvoidingView, {
        className: "style",
      });
      expect(cssInterop).toHaveBeenCalledWith(
        controller.KeyboardAwareScrollView,
        {
          className: "style",
          contentContainerClassName: "contentContainerStyle",
        },
      );
    });
  });
});
