import { act } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import { AppState, type AppStateStatus } from "react-native";

import { usePushRegistration } from "@/hooks/usePushRegistration";
import { registerPushToken } from "@/lib/api/push-tokens";
import { axiosError, axiosResponse, networkError } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/push-tokens");
// lib/notifications reads the EAS project id from the app config.
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: "test-project" } } } },
}));

const TOKEN = "ExponentPushToken[test-token]";
const DEVICE_TOKEN = {
  type: "android",
  data: "fcm-2",
} as Notifications.DevicePushToken;

let appStateListener: ((status: AppStateStatus) => void) | null = null;
let pushTokenListener: ((token: Notifications.DevicePushToken) => void) | null =
  null;
const removeAppState = jest.fn();
const removePushToken = jest.fn();
let warn: jest.SpyInstance;

async function flush() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
}

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

async function renderRegistration(isAuthenticated = true) {
  const view = await renderHookWithProviders(() => usePushRegistration(), {
    auth: { isAuthenticated },
  });
  await flush();
  return view;
}

async function changeAppState(status: AppStateStatus) {
  await act(() => {
    appStateListener?.(status);
  });
  await flush();
}

beforeEach(() => {
  jest.useFakeTimers();
  appStateListener = null;
  pushTokenListener = null;
  warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  jest
    .mocked(AppState.addEventListener)
    .mockImplementation((_type, listener) => {
      appStateListener = listener as (status: AppStateStatus) => void;
      return { remove: removeAppState };
    });
  jest
    .mocked(Notifications.addPushTokenListener)
    .mockImplementation((listener) => {
      pushTokenListener = listener;
      return { remove: removePushToken };
    });
  jest.mocked(registerPushToken).mockResolvedValue(axiosResponse(undefined));
});

afterEach(() => {
  jest.useRealTimers();
});

describe("usePushRegistration", () => {
  it("does nothing while signed out", async () => {
    await renderRegistration(false);

    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(registerPushToken).not.toHaveBeenCalled();
  });

  it("sends the Expo push token after sign-in", async () => {
    await renderRegistration();

    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: "test-project",
      devicePushToken: undefined,
    });
    expect(registerPushToken).toHaveBeenCalledWith(TOKEN);
    expect(warn).not.toHaveBeenCalled();
  });

  it("sends nothing without notification permission", async () => {
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
      status: Notifications.PermissionStatus.DENIED,
      granted: false,
      canAskAgain: false,
      expires: "never",
    });

    await renderRegistration();

    expect(registerPushToken).not.toHaveBeenCalled();
  });

  it("sends a new token when the device token changes, but not the same token twice", async () => {
    await renderRegistration();
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockResolvedValueOnce({ type: "expo", data: "ExponentPushToken[new]" })
      .mockResolvedValueOnce({ type: "expo", data: "ExponentPushToken[new]" });

    await act(() => pushTokenListener?.(DEVICE_TOKEN));
    await flush();
    await act(() => pushTokenListener?.(DEVICE_TOKEN));
    await flush();

    expect(Notifications.getExpoPushTokenAsync).toHaveBeenLastCalledWith({
      projectId: "test-project",
      devicePushToken: DEVICE_TOKEN,
    });
    expect(jest.mocked(registerPushToken).mock.calls).toEqual([
      [TOKEN],
      ["ExponentPushToken[new]"],
    ]);
  });

  it.each([
    { name: "a network error", error: networkError() },
    { name: "a server error", error: axiosError(503) },
    { name: "a timeout", error: axiosError(408) },
    { name: "rate limiting", error: axiosError(429) },
  ])(
    "retries after $name with a growing delay, three times at most",
    async ({ error }) => {
      jest.mocked(registerPushToken).mockRejectedValue(error);
      await renderRegistration();
      expect(warn).toHaveBeenCalledWith("Failed to register push token", error);

      for (const [index, delay] of [5000, 10_000, 20_000].entries()) {
        await advance(delay - 1);
        expect(registerPushToken).toHaveBeenCalledTimes(index + 1);
        await advance(1);
        expect(registerPushToken).toHaveBeenCalledTimes(index + 2);
      }
      await advance(120_000);

      expect(registerPushToken).toHaveBeenCalledTimes(4);
      expect(warn).toHaveBeenCalledTimes(4);
    },
  );

  it("retries when the Expo token cannot be fetched", async () => {
    const error = new Error("Expo push service unavailable");
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockRejectedValueOnce(error);
    await renderRegistration();
    expect(warn).toHaveBeenCalledWith("Failed to register push token", error);

    await advance(5000);

    expect(registerPushToken).toHaveBeenCalledWith(TOKEN);
  });

  it("does not retry a request the server rejected", async () => {
    const error = axiosError(400, { message: "Invalid token" });
    jest.mocked(registerPushToken).mockRejectedValue(error);

    await renderRegistration();
    await advance(120_000);

    expect(warn).toHaveBeenCalledWith("Failed to register push token", error);
    expect(registerPushToken).toHaveBeenCalledTimes(1);
  });

  it("starts the retry count again after a successful registration", async () => {
    jest
      .mocked(registerPushToken)
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce(axiosResponse(undefined))
      .mockRejectedValueOnce(networkError());
    await renderRegistration();
    await advance(5000);
    expect(registerPushToken).toHaveBeenCalledTimes(2);
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockResolvedValueOnce({ type: "expo", data: "ExponentPushToken[new]" });

    await act(() => pushTokenListener?.(DEVICE_TOKEN));
    await flush();
    expect(registerPushToken).toHaveBeenCalledTimes(3);
    await advance(4999);
    expect(registerPushToken).toHaveBeenCalledTimes(3);
    await advance(1);

    expect(registerPushToken).toHaveBeenCalledTimes(4);
  });

  it("replaces a waiting retry when the device token changes", async () => {
    jest.mocked(registerPushToken).mockRejectedValueOnce(networkError());
    await renderRegistration();
    jest
      .mocked(Notifications.getExpoPushTokenAsync)
      .mockResolvedValueOnce({ type: "expo", data: "ExponentPushToken[new]" });

    await act(() => pushTokenListener?.(DEVICE_TOKEN));
    await flush();
    await advance(60_000);

    expect(jest.mocked(registerPushToken).mock.calls).toEqual([
      [TOKEN],
      ["ExponentPushToken[new]"],
    ]);
  });

  it("tries again when the app becomes active after giving up", async () => {
    jest.mocked(registerPushToken).mockRejectedValueOnce(axiosError(400));
    await renderRegistration();
    expect(registerPushToken).toHaveBeenCalledTimes(1);

    await changeAppState("background");
    expect(registerPushToken).toHaveBeenCalledTimes(1);
    await changeAppState("active");

    expect(registerPushToken).toHaveBeenCalledTimes(2);
  });

  it("does not register again on active once the token was sent", async () => {
    await renderRegistration();

    await changeAppState("active");

    expect(registerPushToken).toHaveBeenCalledTimes(1);
  });

  it("does not start a second attempt on active while one is running", async () => {
    let finish!: () => void;
    jest.mocked(registerPushToken).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(axiosResponse(undefined));
      }),
    );
    await renderRegistration();

    await changeAppState("active");
    expect(registerPushToken).toHaveBeenCalledTimes(1);
    await act(async () => finish());

    expect(registerPushToken).toHaveBeenCalledTimes(1);
  });

  it("stops listening and retrying on sign-out", async () => {
    jest.mocked(registerPushToken).mockRejectedValue(networkError());
    const { unmount } = await renderRegistration();

    await unmount();
    await advance(120_000);

    expect(removeAppState).toHaveBeenCalledTimes(1);
    expect(removePushToken).toHaveBeenCalledTimes(1);
    expect(registerPushToken).toHaveBeenCalledTimes(1);
  });

  it("does not send a token that arrives after sign-out", async () => {
    let giveToken!: () => void;
    jest.mocked(Notifications.getExpoPushTokenAsync).mockReturnValueOnce(
      new Promise((resolve) => {
        giveToken = () => resolve({ type: "expo", data: TOKEN });
      }),
    );
    const { unmount } = await renderRegistration();

    await unmount();
    await act(async () => giveToken());
    await flush();

    expect(registerPushToken).not.toHaveBeenCalled();
    expect(removeAppState).toHaveBeenCalledTimes(1);
  });

  it("does not retry a failure that comes back after sign-out", async () => {
    let fail!: () => void;
    jest.mocked(registerPushToken).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = () => reject(networkError());
      }),
    );
    const { unmount } = await renderRegistration();

    await unmount();
    await act(async () => fail());
    await advance(120_000);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(registerPushToken).toHaveBeenCalledTimes(1);
  });
});
