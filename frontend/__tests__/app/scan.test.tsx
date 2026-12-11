import React from "react";
import { AppState, Linking, type AppStateStatus } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import {
  PermissionStatus,
  useCameraPermissions,
  type BarcodeScanningResult,
  type PermissionResponse,
} from "expo-camera";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { toast } from "sonner-native";

import { renderWithProviders } from "@/test/utils";
import ScanScreen from "@/app/scan";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
// The camera is native: render a host view that keeps its props and control the permission.
jest.mock("expo-camera", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native");
  return {
    ...jest.requireActual("expo-camera/build/Camera.types"),
    CameraView: (props: object) => <View testID="camera" {...props} />,
    useCameraPermissions: jest.fn(),
  };
});

const requestPermission = jest.fn();
const getPermission = jest.fn();

function permission(
  overrides: Partial<PermissionResponse>,
): PermissionResponse {
  return {
    status: PermissionStatus.GRANTED,
    granted: true,
    canAskAgain: true,
    expires: "never",
    ...overrides,
  };
}

function mockPermission(value: PermissionResponse | null) {
  jest
    .mocked(useCameraPermissions)
    .mockReturnValue([value, requestPermission, getPermission] as ReturnType<
      typeof useCameraPermissions
    >);
}

async function scan(data: string) {
  const camera = screen.getByTestId("camera");
  await act(async () =>
    camera.props.onBarcodeScanned({
      type: "qr",
      data,
    } as BarcodeScanningResult),
  );
}

let appStateListener: ((state: AppStateStatus) => void) | undefined;
const removeAppStateListener = jest.fn();

beforeEach(() => {
  appStateListener = undefined;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    appStateListener = listener as (state: AppStateStatus) => void;
    return { remove: removeAppStateListener };
  });
});

describe("ScanScreen permissions", () => {
  it("shows only the close button until the permission is known", async () => {
    mockPermission(null);

    await renderWithProviders(<ScanScreen />);

    expect(
      screen.getByRole("button", { name: "Close scanner" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("camera")).not.toBeOnTheScreen();
    expect(
      screen.queryByText("Point at a Shmap QR code"),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText("Camera access needed")).not.toBeOnTheScreen();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("asks for the camera permission when it was never asked", async () => {
    mockPermission(
      permission({ status: PermissionStatus.UNDETERMINED, granted: false }),
    );

    await renderWithProviders(<ScanScreen />);

    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("camera")).not.toBeOnTheScreen();
  });

  it("shows the QR camera once the permission is granted", async () => {
    mockPermission(permission({}));

    await renderWithProviders(<ScanScreen />);

    const camera = screen.getByTestId("camera");
    expect(camera).toHaveProp("facing", "back");
    expect(camera).toHaveProp("barcodeScannerSettings", {
      barcodeTypes: ["qr"],
    });
    expect(screen.getByText("Point at a Shmap QR code")).toBeOnTheScreen();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("lets the user allow the camera again after a denial", async () => {
    mockPermission(
      permission({ status: PermissionStatus.DENIED, granted: false }),
    );

    await renderWithProviders(<ScanScreen />);

    expect(screen.getByText("Camera access needed")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Allow camera access in Settings to scan Shmap QR codes.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("camera")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Allow camera" }));

    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it("sends the user to the system settings when the app cannot ask again", async () => {
    const openSettings = jest
      .spyOn(Linking, "openSettings")
      .mockResolvedValue(undefined);
    mockPermission(
      permission({
        status: PermissionStatus.DENIED,
        granted: false,
        canAskAgain: false,
      }),
    );

    await renderWithProviders(<ScanScreen />);
    await fireEvent.press(
      screen.getByRole("button", { name: "Open settings" }),
    );

    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("closes from the denied state", async () => {
    mockPermission(
      permission({ status: PermissionStatus.DENIED, granted: false }),
    );
    await renderWithProviders(<ScanScreen />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Close scanner" }),
    );

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("rechecks the permission when the app comes back to the foreground", async () => {
    mockPermission(
      permission({ status: PermissionStatus.DENIED, granted: false }),
    );
    const view = await renderWithProviders(<ScanScreen />);

    await act(async () => appStateListener?.("background"));
    expect(getPermission).not.toHaveBeenCalled();

    await act(async () => appStateListener?.("active"));
    expect(getPermission).toHaveBeenCalledTimes(1);

    await view.unmount();
    expect(removeAppStateListener).toHaveBeenCalledTimes(1);
  });
});

describe("ScanScreen scanning", () => {
  beforeEach(() => {
    mockPermission(permission({}));
  });

  it("opens the profile from a Shmap QR code once", async () => {
    await renderWithProviders(<ScanScreen />);

    await scan("https://shmap.dev/u/Anna");

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(router.replace).toHaveBeenCalledWith({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });

    // The camera keeps reporting the code until the screen is gone.
    await scan("https://shmap.dev/u/anna");
    await scan("not a profile");
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts a foreign QR code once while it stays in view", async () => {
    await renderWithProviders(<ScanScreen />);

    await scan("https://example.com");
    await scan("https://example.com");

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("That's not a Shmap QR code");

    await scan("WIFI:S:home;;");
    expect(toast.error).toHaveBeenCalledTimes(2);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("closes the scanner", async () => {
    await renderWithProviders(<ScanScreen />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Close scanner" }),
    );

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
