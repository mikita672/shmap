import React from "react";
import { Platform } from "react-native";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { router } from "expo-router";
import { toast } from "sonner-native";

import {
  axiosError,
  axiosResponse,
  makeAuthResponse,
  networkError,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import LoginScreen from "@/app/(auth)/login";
import { loginUser, verifyGoogleToken } from "@/lib/api/auth";
import { GoogleSignin, type SignInResponse } from "@/lib/google-signin";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/auth");
// The real module picks a stub or the native library depending on Expo Go; mock it at the
// boundary so each test controls availability and sign-in results.
jest.mock("@/lib/google-signin", () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED",
    IN_PROGRESS: "IN_PROGRESS",
    PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE",
  },
  isGoogleSigninUnavailable: false,
}));

const googleSigninModule = jest.requireMock<{
  isGoogleSigninUnavailable: boolean;
}>("@/lib/google-signin");

// expo/virtual/env keeps a reference to process.env, so change its keys in place.
const GOOGLE_ENV_KEYS = [
  "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID",
  "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID",
] as const;
const ORIGINAL_GOOGLE_ENV = GOOGLE_ENV_KEYS.map(
  (key) => [key, process.env[key]] as const,
);

function restoreGoogleEnv() {
  for (const [key, value] of ORIGINAL_GOOGLE_ENV) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function emailInput() {
  return screen.getByPlaceholderText("Email");
}

function passwordInput() {
  return screen.getByPlaceholderText("Password");
}

function logInButton() {
  return screen.getByRole("button", { name: "Log In" });
}

/** The Google button shows only the Google logo (or a spinner), so it has no text. */
function googleButton() {
  const [, google] = screen.getAllByRole("button");
  return google;
}

async function fillForm(email = "  Jan@Example.COM ", password = "secret123") {
  await fireEvent.changeText(emailInput(), email);
  await fireEvent.changeText(passwordInput(), password);
}

function googleSuccess(
  idToken: string | null = "google-id-token",
): SignInResponse {
  return { type: "success", data: { idToken } };
}

beforeEach(() => {
  for (const key of GOOGLE_ENV_KEYS) delete process.env[key];
  googleSigninModule.isGoogleSigninUnavailable = false;
  jest.mocked(GoogleSignin.hasPlayServices).mockResolvedValue(undefined);
  jest.mocked(GoogleSignin.signIn).mockResolvedValue(googleSuccess());
});

afterAll(restoreGoogleEnv);

// React Query delivers mutation results in a zero-delay timer. Let the last one run inside
// act before the test ends, so it does not land after the test as an unwrapped update.
afterEach(async () => {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
});

describe("LoginScreen form", () => {
  it("shows the login form with the submit button disabled until both fields are filled", async () => {
    await renderWithProviders(<LoginScreen />);

    expect(screen.getByText("SHMAP")).toBeOnTheScreen();
    expect(emailInput()).toBeOnTheScreen();
    expect(passwordInput()).toBeOnTheScreen();
    expect(logInButton()).toBeDisabled();

    await fireEvent.changeText(emailInput(), "jan@example.com");
    expect(logInButton()).toBeDisabled();

    await fireEvent.changeText(passwordInput(), "secret123");
    expect(logInButton()).toBeEnabled();
  });

  it("keeps the submit button disabled for a whitespace-only email", async () => {
    await renderWithProviders(<LoginScreen />);

    await fillForm("   ", "secret123");

    expect(logInButton()).toBeDisabled();
  });

  it("logs in with the trimmed, lowercased email and signs the user in", async () => {
    const response = makeAuthResponse();
    jest.mocked(loginUser).mockResolvedValue(axiosResponse(response));
    const { auth } = await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());

    await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith(response));
    expect(jest.mocked(loginUser).mock.calls[0][0]).toEqual({
      email: "jan@example.com",
      password: "secret123",
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows a spinner and locks the form while logging in", async () => {
    const request = deferred<ReturnType<typeof axiosResponse>>();
    jest
      .mocked(loginUser)
      .mockReturnValue(request.promise as ReturnType<typeof loginUser>);
    await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());

    const [submit, google] = screen.getAllByRole("button");
    await waitFor(() =>
      expect(within(submit).queryByText("Log In")).not.toBeOnTheScreen(),
    );
    expect(submit).toBeDisabled();
    expect(google).toBeDisabled();
    expect(emailInput()).not.toBeEnabled();
    expect(passwordInput()).not.toBeEnabled();

    await act(async () => request.resolve(axiosResponse(makeAuthResponse())));

    await waitFor(() =>
      expect(
        within(screen.getAllByRole("button")[0]).getByText("Log In"),
      ).toBeOnTheScreen(),
    );
    expect(emailInput()).toBeEnabled();
  });

  it("shows invalid credentials as a single toast", async () => {
    jest.mocked(loginUser).mockRejectedValue(
      axiosError(401, {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      }),
    );
    const { auth } = await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Invalid email or password"),
    );
    // Later renders with the same error do not repeat the toast.
    await fireEvent.press(screen.getByText("SHMAP"));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("shows the same error again when a retry fails the same way", async () => {
    const invalid = () =>
      axiosError(401, {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    jest.mocked(loginUser).mockRejectedValueOnce(invalid());
    await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));

    const retry = deferred<never>();
    jest.mocked(loginUser).mockReturnValueOnce(retry.promise);
    await fireEvent.press(logInButton());
    // The request is in flight: the spinner replaces the label.
    await waitFor(() =>
      expect(
        within(screen.getAllByRole("button")[0]).queryByText("Log In"),
      ).not.toBeOnTheScreen(),
    );
    await act(async () => retry.reject(invalid()));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(loginUser).toHaveBeenCalledTimes(2);
  });

  it("shows field errors under the inputs and clears them when the field changes", async () => {
    jest.mocked(loginUser).mockRejectedValue(
      axiosError(400, {
        code: "VALIDATION_FAILED",
        message: "Validation failed",
        fieldErrors: {
          email: "Email is invalid",
          password: "Password is required",
        },
      }),
    );
    await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());

    expect(await screen.findByText("Email is invalid")).toBeOnTheScreen();
    expect(screen.getByText("Password is required")).toBeOnTheScreen();

    await fireEvent.changeText(emailInput(), "jan@example.org");

    expect(screen.queryByText("Email is invalid")).not.toBeOnTheScreen();
    expect(screen.queryByText("Password is required")).not.toBeOnTheScreen();
  });

  it("clears the error when the password changes", async () => {
    jest.mocked(loginUser).mockRejectedValue(
      axiosError(400, {
        code: "VALIDATION_FAILED",
        message: "Validation failed",
        fieldErrors: { password: "Password is required" },
      }),
    );
    await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());
    expect(await screen.findByText("Password is required")).toBeOnTheScreen();

    await fireEvent.changeText(passwordInput(), "another-secret");

    expect(screen.queryByText("Password is required")).not.toBeOnTheScreen();
    expect(passwordInput()).toHaveDisplayValue("another-secret");
  });

  it("shows a connection error when the server cannot be reached", async () => {
    jest.mocked(loginUser).mockRejectedValue(networkError());
    await renderWithProviders(<LoginScreen />);

    await fillForm();
    await fireEvent.press(logInButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Unable to connect to the server. Please check your internet connection.",
      ),
    );
  });

  it("links to the register and password reset screens", async () => {
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Register" }));
    expect(router.push).toHaveBeenCalledWith("/register");

    await fireEvent.press(
      screen.getByRole("button", { name: "Reset password" }),
    );
    expect(router.push).toHaveBeenCalledWith("/passwordReset");
  });

  it.each([
    { os: "ios", behavior: "padding" },
    { os: "android", behavior: "height" },
  ] as const)(
    "avoids the keyboard with $behavior on $os",
    async ({ os, behavior }) => {
      jest.replaceProperty(Platform, "OS", os);

      const view = await renderWithProviders(<LoginScreen />);

      // The screen's top element is the KeyboardAvoidingView.
      expect(view.root).toHaveProp("behavior", behavior);
    },
  );
});

describe("LoginScreen Google sign-in", () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = " web-client-id ";
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = " ios-client-id ";
  });

  it("disables Google sign-in and skips configuration without a web client ID", async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

    await renderWithProviders(<LoginScreen />);

    expect(googleButton()).toBeDisabled();
    expect(GoogleSignin.configure).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("configures Google sign-in with the trimmed client IDs", async () => {
    await renderWithProviders(<LoginScreen />);

    expect(GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: "web-client-id",
      iosClientId: "ios-client-id",
    });
    expect(googleButton()).toBeEnabled();
  });

  it("warns and disables Google sign-in when the native module is unavailable (Expo Go)", async () => {
    googleSigninModule.isGoogleSigninUnavailable = true;

    await renderWithProviders(<LoginScreen />);

    expect(toast.error).toHaveBeenCalledWith(
      "Google Sign-In is not available in Expo Go. Use a development build.",
    );
    expect(googleButton()).toBeDisabled();
  });

  it("verifies the Google ID token and signs the user in", async () => {
    const response = makeAuthResponse({ access_token: "google-access" });
    jest.mocked(verifyGoogleToken).mockResolvedValue(axiosResponse(response));
    const { auth } = await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith(response));
    expect(GoogleSignin.hasPlayServices).toHaveBeenCalled();
    expect(jest.mocked(verifyGoogleToken).mock.calls[0][0]).toBe(
      "google-id-token",
    );
  });

  it("shows a spinner on the Google button and locks the form while Google is open", async () => {
    const signIn = deferred<SignInResponse>();
    jest.mocked(GoogleSignin.signIn).mockReturnValue(signIn.promise);
    await renderWithProviders(<LoginScreen />);
    await fillForm();

    // fireEvent.press resolves with the handler's promise, which waits for the dialog.
    const pressing = fireEvent.press(googleButton());

    await waitFor(() => expect(googleButton()).toBeDisabled());
    expect(logInButton()).toBeDisabled();
    expect(emailInput()).not.toBeEnabled();

    await act(async () => {
      signIn.resolve({ type: "cancelled", data: null });
      await pressing;
    });

    expect(googleButton()).toBeEnabled();
    expect(logInButton()).toBeEnabled();
  });

  it("keeps the form locked while the Google token is verified", async () => {
    const verify = deferred<ReturnType<typeof axiosResponse>>();
    jest
      .mocked(verifyGoogleToken)
      .mockReturnValue(verify.promise as ReturnType<typeof verifyGoogleToken>);
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() => expect(verifyGoogleToken).toHaveBeenCalled());
    expect(googleButton()).toBeDisabled();
    expect(emailInput()).not.toBeEnabled();

    await act(async () => verify.resolve(axiosResponse(makeAuthResponse())));
    await waitFor(() => expect(emailInput()).toBeEnabled());
  });

  it("does nothing when the user closes the Google dialog", async () => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValue({ type: "cancelled", data: null });
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() => expect(googleButton()).toBeEnabled());
    expect(verifyGoogleToken).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tells the user when Google returns no ID token", async () => {
    jest.mocked(GoogleSignin.signIn).mockResolvedValue(googleSuccess(null));
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Failed to obtain ID token from Google.",
      ),
    );
    expect(verifyGoogleToken).not.toHaveBeenCalled();
  });

  it("logs a cancelled sign-in without an error toast", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    jest
      .mocked(GoogleSignin.signIn)
      .mockRejectedValue(
        Object.assign(new Error("cancelled"), { code: "SIGN_IN_CANCELLED" }),
      );
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() =>
      expect(log).toHaveBeenCalledWith("User cancelled Google Sign-In"),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(googleButton()).toBeEnabled();
  });

  it.each([
    { code: "IN_PROGRESS", message: "Google Sign-In is already in progress." },
    {
      code: "PLAY_SERVICES_NOT_AVAILABLE",
      message: "Google Play Services is not available on this device.",
    },
  ])("explains the $code error", async ({ code, message }) => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockRejectedValue(Object.assign(new Error(code), { code }));
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
  });

  it("reports Play Services problems found before the dialog opens", async () => {
    jest.mocked(GoogleSignin.hasPlayServices).mockRejectedValue(
      Object.assign(new Error("no services"), {
        code: "PLAY_SERVICES_NOT_AVAILABLE",
      }),
    );
    await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Google Play Services is not available on this device.",
      ),
    );
    expect(GoogleSignin.signIn).not.toHaveBeenCalled();
  });

  it.each([
    {
      error: Object.assign(new Error("DEVELOPER_ERROR"), { code: "10" }),
      message: "DEVELOPER_ERROR",
    },
    { error: { code: "UNKNOWN" }, message: "Google Sign-In failed." },
  ])(
    "logs other Google errors and shows $message",
    async ({ error, message }) => {
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      jest.mocked(GoogleSignin.signIn).mockRejectedValue(error);
      await renderWithProviders(<LoginScreen />);

      await fireEvent.press(googleButton());

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
      expect(consoleError).toHaveBeenCalledWith("Google Sign-In Error:", error);
    },
  );

  it("shows the server error when the Google token is rejected", async () => {
    jest.mocked(verifyGoogleToken).mockRejectedValue(
      axiosError(401, {
        code: "INVALID_GOOGLE_TOKEN",
        message: "Invalid Google token",
      }),
    );
    const { auth } = await renderWithProviders(<LoginScreen />);

    await fireEvent.press(googleButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Invalid Google token"),
    );
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("clears an earlier login error when Google sign-in starts", async () => {
    jest.mocked(loginUser).mockRejectedValue(
      axiosError(400, {
        code: "VALIDATION_FAILED",
        message: "Validation failed",
        fieldErrors: { email: "Email is invalid" },
      }),
    );
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValue({ type: "cancelled", data: null });
    await renderWithProviders(<LoginScreen />);
    await fillForm();
    await fireEvent.press(logInButton());
    expect(await screen.findByText("Email is invalid")).toBeOnTheScreen();

    await fireEvent.press(googleButton());

    await waitFor(() =>
      expect(screen.queryByText("Email is invalid")).not.toBeOnTheScreen(),
    );
  });
});
