/* eslint-disable @typescript-eslint/no-require-imports -- fresh imports record the import-time registration */

// The registration runs once at import; a mock records it (NativeWind's styles are compiled by
// Metro, so a className cannot be resolved in Jest).
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  cssInterop: jest.fn(),
}));

describe("lib/qr-code", () => {
  it("re-exports QRCode with only the className color passed on as the color prop", () => {
    jest.isolateModules(() => {
      const { cssInterop } =
        require("nativewind") as typeof import("nativewind");
      const QRCodeModule =
        require("react-native-qrcode-svg") as typeof import("react-native-qrcode-svg");
      const { QRCode } =
        require("@/lib/qr-code") as typeof import("@/lib/qr-code");

      expect(QRCode).toBe(QRCodeModule.default);
      expect(cssInterop).toHaveBeenCalledTimes(1);
      expect(cssInterop).toHaveBeenCalledWith(QRCodeModule.default, {
        className: { target: false, nativeStyleToProp: { color: true } },
      });
    });
  });
});
