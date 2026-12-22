import { useContext } from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { focusManager, useQueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";

import { logoutUser } from "@/lib/api/auth";
import { apiClient } from "@/lib/api/client";
import { deleteSharedGpx } from "@/lib/save-gpx";
import {
  getRouteProgress,
  saveRouteProgress,
} from "@/lib/storage/route-progress";
import { AuthContext, AuthProvider } from "@/providers/AuthProvider";
import { axiosResponse, makeAuthResponse } from "@/test/fixtures";
import { secureStoreValues } from "@/test/mocks/expo-secure-store";

jest.mock("@/lib/api/auth");
jest.mock("@/lib/save-gpx");

function useAuthAndQueryClient() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("rendered outside AuthProvider");
  return { auth, queryClient: useQueryClient() };
}

async function renderAuth() {
  const view = await renderHook(useAuthAndQueryClient, {
    wrapper: AuthProvider,
  });
  await waitFor(() => expect(view.result.current.auth.isLoading).toBe(false));
  return view;
}

function storeSession(access = "access-1", refresh = "refresh-1") {
  secureStoreValues.set("access_token", access);
  secureStoreValues.set("refresh_token", refresh);
}

beforeEach(() => {
  jest.mocked(logoutUser).mockResolvedValue(axiosResponse(null));
});

describe("AuthProvider start-up", () => {
  it("is loading until the stored access token has been read", async () => {
    let finishRead!: (token: string | null) => void;
    jest
      .mocked(SecureStore.getItemAsync)
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishRead = resolve)),
      );

    const { result } = await renderHook(useAuthAndQueryClient, {
      wrapper: AuthProvider,
    });

    expect(result.current.auth).toMatchObject({
      isLoading: true,
      isAuthenticated: false,
    });
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith("access_token");

    await act(async () => finishRead("access-1"));

    expect(result.current.auth).toMatchObject({
      isLoading: false,
      isAuthenticated: true,
    });
  });

  it("is signed out without a stored access token", async () => {
    const { result } = await renderAuth();

    expect(result.current.auth).toMatchObject({
      isAuthenticated: false,
      pendingRedirect: null,
      pendingLink: null,
    });
  });

  it("is signed in with a stored access token", async () => {
    storeSession();

    const { result } = await renderAuth();

    expect(result.current.auth.isAuthenticated).toBe(true);
  });

  it("is signed out and warns when the token cannot be read", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("Keystore unavailable");
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(failure);

    const { result } = await renderAuth();

    expect(result.current.auth.isAuthenticated).toBe(false);
    expect(warn).toHaveBeenCalledWith("Failed to load access token", failure);
  });

  it("provides a React Query client with the app's defaults", async () => {
    const { result } = await renderAuth();

    expect(result.current.queryClient.getDefaultOptions()).toEqual({
      queries: { retry: 2, staleTime: 5 * 60 * 1000, gcTime: 30 * 60 * 1000 },
      mutations: { retry: 0 },
    });
  });
});

describe("AuthProvider signIn and signUp", () => {
  it.each(["signIn", "signUp"] as const)(
    "%s stores both tokens and signs in",
    async (action) => {
      const { result } = await renderAuth();

      await act(() =>
        result.current.auth[action](
          makeAuthResponse({
            access_token: "new-access",
            refresh_token: "new-refresh",
          }),
        ),
      );

      expect(result.current.auth.isAuthenticated).toBe(true);
      expect(secureStoreValues.get("access_token")).toBe("new-access");
      expect(secureStoreValues.get("refresh_token")).toBe("new-refresh");
    },
  );

  it("stays signed out when the tokens cannot be stored", async () => {
    const { result } = await renderAuth();
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Keystore locked"));

    await act(async () => {
      await expect(
        result.current.auth.signIn(makeAuthResponse()),
      ).rejects.toThrow("Keystore locked");
    });

    expect(result.current.auth.isAuthenticated).toBe(false);
  });
});

describe("AuthProvider signOut", () => {
  it("logs out on the server with the token, then clears the session", async () => {
    storeSession();
    let tokenDuringLogout: string | undefined;
    jest.mocked(logoutUser).mockImplementationOnce(async () => {
      tokenDuringLogout = secureStoreValues.get("access_token");
      return axiosResponse(null);
    });
    await saveRouteProgress(300, [401]);
    const { result } = await renderAuth();
    result.current.queryClient.setQueryData(["profile"], { id: 1 });

    await act(() => result.current.auth.signOut());

    expect(logoutUser).toHaveBeenCalledTimes(1);
    expect(tokenDuringLogout).toBe("access-1");
    expect(result.current.auth.isAuthenticated).toBe(false);
    expect(result.current.auth.pendingRedirect).toBeNull();
    expect(secureStoreValues.has("access_token")).toBe(false);
    expect(secureStoreValues.has("refresh_token")).toBe(false);
    expect(
      result.current.queryClient.getQueryData(["profile"]),
    ).toBeUndefined();
    await expect(getRouteProgress(300)).resolves.toBeNull();
    expect(deleteSharedGpx).toHaveBeenCalledTimes(1);
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1);
  });

  it("remembers where to go after signing out", async () => {
    storeSession();
    const { result } = await renderAuth();

    await act(() =>
      result.current.auth.signOut({ redirectTo: "/passwordReset" }),
    );

    expect(result.current.auth.pendingRedirect).toBe("/passwordReset");

    await act(async () => result.current.auth.clearPendingRedirect());

    expect(result.current.auth.pendingRedirect).toBeNull();
  });

  it("keeps the session and rejects when the server logout fails", async () => {
    storeSession();
    jest
      .mocked(logoutUser)
      .mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    const { result } = await renderAuth();
    result.current.queryClient.setQueryData(["profile"], { id: 1 });

    await act(async () => {
      await expect(
        result.current.auth.signOut({ redirectTo: "/passwordReset" }),
      ).rejects.toThrow("Network Error");
    });

    expect(result.current.auth.isAuthenticated).toBe(true);
    expect(result.current.auth.pendingRedirect).toBeNull();
    expect(secureStoreValues.get("access_token")).toBe("access-1");
    expect(result.current.queryClient.getQueryData(["profile"])).toEqual({
      id: 1,
    });
  });

  it("still signs out when dismissing the notifications fails, and warns", async () => {
    storeSession();
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("notifications unavailable");
    jest
      .mocked(Notifications.dismissAllNotificationsAsync)
      .mockRejectedValueOnce(failure);
    const { result } = await renderAuth();

    await act(() => result.current.auth.signOut());

    expect(result.current.auth.isAuthenticated).toBe(false);
    await waitFor(() => expect(warn).toHaveBeenCalledWith(failure));
  });
});

describe("AuthProvider and the API client", () => {
  let originalAdapter: typeof apiClient.defaults.adapter;

  beforeEach(() => {
    originalAdapter = apiClient.defaults.adapter;
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  it("signs out when the client cannot refresh an expired session", async () => {
    secureStoreValues.set("access_token", "expired-access"); // no refresh token
    apiClient.defaults.adapter = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, null, {
          data: {},
          status: 401,
          statusText: "401",
          headers: {},
          config,
        });
      },
    );
    await saveRouteProgress(300, []);
    const { result } = await renderAuth();
    result.current.queryClient.setQueryData(["chats"], []);
    expect(result.current.auth.isAuthenticated).toBe(true);

    await act(async () => {
      await expect(apiClient.get("/api/v1/chats")).rejects.toThrow(
        "No refresh token available",
      );
    });

    expect(result.current.auth.isAuthenticated).toBe(false);
    expect(result.current.queryClient.getQueryData(["chats"])).toBeUndefined();
    await expect(getRouteProgress(300)).resolves.toBeNull();
    expect(deleteSharedGpx).toHaveBeenCalledTimes(1);
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
    // Signing out because of an expired session does not call the logout endpoint.
    expect(logoutUser).not.toHaveBeenCalled();
  });
});

describe("AuthProvider pending link", () => {
  it("stores and clears a link to open after signing in", async () => {
    const { result } = await renderAuth();

    await act(async () => result.current.auth.setPendingLink("/u/anna"));

    expect(result.current.auth.pendingLink).toBe("/u/anna");

    await act(async () => result.current.auth.clearPendingLink());

    expect(result.current.auth.pendingLink).toBeNull();
  });
});

describe("AuthProvider app focus for React Query", () => {
  // React Native's Jest preset mocks AppState.currentState as a jest.fn(), which
  // jest.replaceProperty refuses to replace, so the property is swapped by hand.
  const originalCurrentState = Object.getOwnPropertyDescriptor(
    AppState,
    "currentState",
  )!;

  function setCurrentAppState(state: AppStateStatus): void {
    Object.defineProperty(AppState, "currentState", {
      value: state,
      configurable: true,
      writable: true,
    });
  }

  afterEach(() => {
    Object.defineProperty(AppState, "currentState", originalCurrentState);
  });

  function appStateListener(): (status: AppStateStatus) => void {
    const call = jest.mocked(AppState.addEventListener).mock.calls.at(-1);
    if (!call) throw new Error("No AppState listener");
    expect(call[0]).toBe("change");
    return call[1] as (status: AppStateStatus) => void;
  }

  it("marks the app focused when it starts in the foreground", async () => {
    setCurrentAppState("active");
    const setFocused = jest.spyOn(focusManager, "setFocused");

    await renderAuth();

    expect(setFocused).toHaveBeenCalledWith(true);
  });

  it("follows the app going to the background and coming back", async () => {
    setCurrentAppState("active");
    const setFocused = jest.spyOn(focusManager, "setFocused");
    await renderAuth();
    setFocused.mockClear();

    await act(async () => appStateListener()("background"));
    await act(async () => appStateListener()("active"));

    expect(setFocused.mock.calls).toEqual([[false], [true]]);
  });

  it("marks the app unfocused when it starts in the background", async () => {
    setCurrentAppState("background");
    const setFocused = jest.spyOn(focusManager, "setFocused");

    await renderAuth();

    expect(setFocused).toHaveBeenCalledWith(false);
  });

  it("leaves focus handling to React Query on the web", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const setFocused = jest.spyOn(focusManager, "setFocused");
    await renderAuth();

    await act(async () => appStateListener()("background"));

    expect(setFocused).not.toHaveBeenCalled();
  });

  it("stops listening to the app state on unmount", async () => {
    const remove = jest.fn();
    jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove });
    const { unmount } = await renderAuth();

    expect(remove).not.toHaveBeenCalled();

    await unmount();

    expect(remove).toHaveBeenCalledTimes(1);
  });
});
