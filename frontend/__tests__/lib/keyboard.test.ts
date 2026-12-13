/* eslint-disable @typescript-eslint/no-require-imports -- fresh imports record the import-time registration */

// The registration runs once at import; a mock records it (NativeWind's styles are compiled by
// Metro, so a className cannot be resolved in Jest).
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  cssInterop: jest.fn(),
}));

describe("lib/keyboard", () => {
  it("re-exports the keyboard controller's KeyboardAvoidingView with className mapped to style", () => {
    jest.isolateModules(() => {
      const { cssInterop } =
        require("nativewind") as typeof import("nativewind");
      const controller =
        require("react-native-keyboard-controller") as typeof import("react-native-keyboard-controller");
      const { KeyboardAvoidingView } =
        require("@/lib/keyboard") as typeof import("@/lib/keyboard");

      expect(KeyboardAvoidingView).toBe(controller.KeyboardAvoidingView);
      expect(cssInterop).toHaveBeenCalledTimes(1);
      expect(cssInterop).toHaveBeenCalledWith(controller.KeyboardAvoidingView, {
        className: "style",
      });
    });
  });
});
