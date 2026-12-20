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

import { axiosError, axiosResponse, makeAuthResponse } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import RegisterScreen from "@/app/(auth)/register";
import { registerUser, verifyGoogleToken } from "@/lib/api/auth";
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const input = (placeholder: string) => screen.getByPlaceholderText(placeholder);

/** Found by testID, because the Google button has no text and Register loses its text while sending. */
function buttons() {
  return {
    register: screen.getByTestId("register-submit"),
    google: screen.getByTestId("register-google"),
  };
}

interface FormValues {
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const VALID_FORM: FormValues = {
  firstname: "  Jan ",
  lastname: " Kowalski  ",
  username: "Jan.K",
  email: "  Jan@Example.COM ",
  password: "secret123",
  confirmPassword: "secret123",
};

async function fillForm(overrides: Partial<FormValues> = {}) {
  const values = { ...VALID_FORM, ...overrides };
  await fireEvent.changeText(input("First name"), values.firstname);
  await fireEvent.changeText(input("Last name"), values.lastname);
  await fireEvent.changeText(input("Username"), values.username);
  await fireEvent.changeText(input("Email"), values.email);
  await fireEvent.changeText(input("Password"), values.password);
  await fireEvent.changeText(input("Confirm password"), values.confirmPassword);
}

async function submitWithFieldErrors(fieldErrors: Record<string, string>) {
  jest.mocked(registerUser).mockRejectedValueOnce(
    axiosError(400, {
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      fieldErrors,
    }),
  );
  await fillForm();
  await fireEvent.press(buttons().register);
}

beforeEach(() => {
  for (const key of GOOGLE_ENV_KEYS) delete process.env[key];
  googleSigninModule.isGoogleSigninUnavailable = false;
  jest.mocked(GoogleSignin.hasPlayServices).mockResolvedValue(undefined);
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({
    type: "success",
    data: { idToken: "google-id-token" },
  });
});

afterAll(() => {
  for (const [key, value] of ORIGINAL_GOOGLE_ENV) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

// React Query delivers mutation results in a zero-delay timer. Let the last one run inside
// act before the test ends, so it does not land after the test as an unwrapped update.
afterEach(async () => {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
});

describe("RegisterScreen form", () => {
  it("enables Register only when every field is filled and the passwords match", async () => {
    await renderWithProviders(<RegisterScreen />);

    expect(screen.getByText("SHMAP")).toBeOnTheScreen();
    expect(buttons().register).toBeDisabled();

    await fillForm();
    expect(buttons().register).toBeEnabled();
  });

  it.each<[string, Partial<FormValues>]>([
    ["a blank first name", { firstname: "   " }],
    ["a blank last name", { lastname: " " }],
    ["no username", { username: "" }],
    ["a blank email", { email: "  " }],
    ["no password", { password: "", confirmPassword: "" }],
    ["different passwords", { confirmPassword: "secret124" }],
  ])("keeps Register disabled with %s", async (_, overrides) => {
    await renderWithProviders(<RegisterScreen />);

    await fillForm(overrides);

    expect(buttons().register).toBeDisabled();
  });

  it("lowercases the username while typing", async () => {
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.changeText(input("Username"), "Jan.K");

    expect(input("Username")).toHaveDisplayValue("jan.k");
  });

  it("shows a mismatch only once the confirmation has been typed", async () => {
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.changeText(input("Password"), "secret123");
    expect(screen.queryByText("Passwords do not match")).not.toBeOnTheScreen();

    await fireEvent.changeText(input("Confirm password"), "secret12");
    expect(screen.getByText("Passwords do not match")).toBeOnTheScreen();

    await fireEvent.changeText(input("Confirm password"), "secret123");
    expect(screen.queryByText("Passwords do not match")).not.toBeOnTheScreen();
  });

  it("registers with trimmed names and a normalized email, then signs the user up", async () => {
    const response = makeAuthResponse();
    jest.mocked(registerUser).mockResolvedValue(axiosResponse(response));
    const { auth } = await renderWithProviders(<RegisterScreen />);

    await fillForm();
    await fireEvent.press(buttons().register);

    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith(response));
    expect(jest.mocked(registerUser).mock.calls[0][0]).toEqual({
      firstname: "Jan",
      lastname: "Kowalski",
      username: "jan.k",
      email: "jan@example.com",
      password: "secret123",
    });
  });

  it.each([
    ["too short", "short", "Password must be between 8 and 72 characters"],
    ["over 72 bytes", "ą".repeat(40), "Password is too long"],
  ])(
    "rejects a password that is %s before calling the API",
    async (_, password, message) => {
      await renderWithProviders(<RegisterScreen />);

      await fillForm({ password, confirmPassword: password });
      await fireEvent.press(buttons().register);

      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(registerUser).not.toHaveBeenCalled();

      await fireEvent.changeText(input("Password"), "secret1234");
      expect(screen.queryByText(message)).not.toBeOnTheScreen();
    },
  );

  it("shows a spinner and locks the form while registering", async () => {
    const request = deferred<ReturnType<typeof axiosResponse>>();
    jest
      .mocked(registerUser)
      .mockReturnValue(request.promise as ReturnType<typeof registerUser>);
    await renderWithProviders(<RegisterScreen />);

    await fillForm();
    await fireEvent.press(buttons().register);

    await waitFor(() =>
      expect(
        within(buttons().register).queryByText("Register"),
      ).not.toBeOnTheScreen(),
    );
    expect(buttons().register).toBeDisabled();
    expect(buttons().google).toBeDisabled();
    for (const placeholder of [
      "First name",
      "Last name",
      "Username",
      "Email",
      "Password",
    ]) {
      expect(input(placeholder)).not.toBeEnabled();
    }

    await act(async () => request.resolve(axiosResponse(makeAuthResponse())));
    await waitFor(() =>
      expect(
        within(buttons().register).getByText("Register"),
      ).toBeOnTheScreen(),
    );
  });

  it("shows server field errors under each field without a toast", async () => {
    await renderWithProviders(<RegisterScreen />);

    await submitWithFieldErrors({
      firstname: "First name is too long",
      lastname: "Last name is required",
      username: "Username is already taken",
      email: "Email is already registered",
      password: "Password is too weak",
    });

    expect(await screen.findByText("First name is too long")).toBeOnTheScreen();
    expect(screen.getByText("Last name is required")).toBeOnTheScreen();
    expect(screen.getByText("Username is already taken")).toBeOnTheScreen();
    expect(screen.getByText("Email is already registered")).toBeOnTheScreen();
    expect(screen.getByText("Password is too weak")).toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["First name", "Janek"],
    ["Last name", "Nowak"],
    ["Username", "janek"],
    ["Email", "janek@example.com"],
    ["Password", "secret1234"],
    ["Confirm password", "secret1234"],
  ])("clears server errors when %s changes", async (placeholder, value) => {
    await renderWithProviders(<RegisterScreen />);
    await submitWithFieldErrors({ username: "Username is already taken" });
    expect(
      await screen.findByText("Username is already taken"),
    ).toBeOnTheScreen();

    await fireEvent.changeText(input(placeholder), value);

    expect(
      screen.queryByText("Username is already taken"),
    ).not.toBeOnTheScreen();
  });

  it("toasts an error without field errors once", async () => {
    jest.mocked(registerUser).mockRejectedValue(
      axiosError(409, {
        code: "EMAIL_ALREADY_EXISTS",
        message: "Email already in use",
      }),
    );
    const { auth } = await renderWithProviders(<RegisterScreen />);

    await fillForm();
    await fireEvent.press(buttons().register);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Email already in use"),
    );
    await fireEvent.press(screen.getByText("SHMAP"));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("goes back with the back button and links to the login screen", async () => {
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));
    expect(router.back).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: "Log In" }));
    expect(router.push).toHaveBeenCalledWith("/login");
  });

  it.each([
    { os: "ios", behavior: "padding" },
    { os: "android", behavior: "height" },
  ] as const)(
    "avoids the keyboard with $behavior on $os",
    async ({ os, behavior }) => {
      jest.replaceProperty(Platform, "OS", os);

      const view = await renderWithProviders(<RegisterScreen />);

      // The screen's top element is the KeyboardAvoidingView.
      expect(view.root).toHaveProp("behavior", behavior);
    },
  );
});

describe("RegisterScreen Google sign-up", () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = " web-client-id ";
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = " ios-client-id ";
  });

  it("explains that Google login is not configured without a web client ID", async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    await renderWithProviders(<RegisterScreen />);

    expect(GoogleSignin.configure).not.toHaveBeenCalled();
    await fireEvent.press(buttons().google);

    expect(toast.error).toHaveBeenCalledWith("Google login is not configured.");
    expect(GoogleSignin.signIn).not.toHaveBeenCalled();
  });

  it("configures Google sign-in with the trimmed client IDs", async () => {
    await renderWithProviders(<RegisterScreen />);

    expect(GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: "web-client-id",
      iosClientId: "ios-client-id",
    });
  });

  it("warns when Google sign-in is unavailable in Expo Go", async () => {
    googleSigninModule.isGoogleSigninUnavailable = true;

    await renderWithProviders(<RegisterScreen />);

    expect(toast.error).toHaveBeenCalledWith(
      "Google Sign-In is not available in Expo Go. Use a development build.",
    );
  });

  it("verifies the Google ID token and signs the user up", async () => {
    const response = makeAuthResponse({ access_token: "google-access" });
    jest.mocked(verifyGoogleToken).mockResolvedValue(axiosResponse(response));
    const { auth } = await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith(response));
    expect(jest.mocked(verifyGoogleToken).mock.calls[0][0]).toBe(
      "google-id-token",
    );
  });

  it("locks the form while the Google dialog is open", async () => {
    const signIn = deferred<SignInResponse>();
    jest.mocked(GoogleSignin.signIn).mockReturnValue(signIn.promise);
    await renderWithProviders(<RegisterScreen />);
    await fillForm();

    // fireEvent.press resolves with the handler's promise, which waits for the dialog.
    const pressing = fireEvent.press(buttons().google);

    await waitFor(() => expect(buttons().google).toBeDisabled());
    expect(buttons().register).toBeDisabled();
    expect(input("Email")).not.toBeEnabled();

    await act(async () => {
      signIn.resolve({ type: "cancelled", data: null });
      await pressing;
    });

    expect(buttons().google).toBeEnabled();
    expect(buttons().register).toBeEnabled();
    expect(verifyGoogleToken).not.toHaveBeenCalled();
  });

  it("keeps the form locked while the Google token is verified", async () => {
    const verify = deferred<ReturnType<typeof axiosResponse>>();
    jest
      .mocked(verifyGoogleToken)
      .mockReturnValue(verify.promise as ReturnType<typeof verifyGoogleToken>);
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    await waitFor(() => expect(verifyGoogleToken).toHaveBeenCalled());
    expect(buttons().google).toBeDisabled();

    await act(async () => verify.resolve(axiosResponse(makeAuthResponse())));
    await waitFor(() => expect(buttons().google).toBeEnabled());
  });

  it("tells the user when Google returns no ID token", async () => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValue({ type: "success", data: { idToken: null } });
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    expect(toast.error).toHaveBeenCalledWith(
      "Failed to obtain ID token from Google.",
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
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    expect(log).toHaveBeenCalledWith("User cancelled Google Sign-In");
    expect(toast.error).not.toHaveBeenCalled();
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
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    expect(toast.error).toHaveBeenCalledWith(message);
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
      await renderWithProviders(<RegisterScreen />);

      await fireEvent.press(buttons().google);

      expect(toast.error).toHaveBeenCalledWith(message);
      expect(consoleError).toHaveBeenCalledWith("Google Sign-In Error:", error);
    },
  );

  it("toasts a rejected Google token and clears it when a field changes", async () => {
    jest.mocked(verifyGoogleToken).mockRejectedValue(
      axiosError(400, {
        code: "GOOGLE_AUTH_FAILED",
        message: "Google sign-up failed",
        fieldErrors: { email: "Google account email is not verified" },
      }),
    );
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    expect(
      await screen.findByText("Google account email is not verified"),
    ).toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();

    await fireEvent.changeText(input("Email"), "jan@example.com");

    expect(
      screen.queryByText("Google account email is not verified"),
    ).not.toBeOnTheScreen();
  });

  it("toasts a Google error without field errors", async () => {
    jest.mocked(verifyGoogleToken).mockRejectedValue(
      axiosError(401, {
        code: "INVALID_GOOGLE_TOKEN",
        message: "Invalid Google token",
      }),
    );
    await renderWithProviders(<RegisterScreen />);

    await fireEvent.press(buttons().google);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Invalid Google token"),
    );
  });

  it("clears an earlier register error when Google sign-up starts", async () => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValue({ type: "cancelled", data: null });
    await renderWithProviders(<RegisterScreen />);
    await submitWithFieldErrors({ username: "Username is already taken" });
    expect(
      await screen.findByText("Username is already taken"),
    ).toBeOnTheScreen();

    await fireEvent.press(buttons().google);

    expect(
      screen.queryByText("Username is already taken"),
    ).not.toBeOnTheScreen();
  });
});
