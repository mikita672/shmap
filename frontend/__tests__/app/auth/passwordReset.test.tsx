import React from "react";
import { BackHandler, DeviceEventEmitter, Platform } from "react-native";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { router } from "expo-router";
import { toast } from "sonner-native";

import { axiosError, axiosResponse } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import PasswordResetScreen from "@/app/(auth)/passwordReset";
import { forgotPassword, resetPassword, verifyOtp } from "@/lib/api/auth";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/auth");

const OK = axiosResponse({ success: true, message: "OK" });
const EMAIL_PROMPT = "Enter your e-mail to receive a one-time code";
const OTP_PROMPT = "Enter the 6-digit code sent to jan@example.com";
const PASSWORD_PROMPT = "Choose a strong new password";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const button = (name: string) => screen.getByRole("button", { name });

function otpError(
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
) {
  return axiosError(400, { code, message, fieldErrors });
}

async function pressHardwareBack() {
  await act(async () => DeviceEventEmitter.emit("hardwareBackPress"));
}

async function goToOtpStep() {
  await fireEvent.changeText(
    screen.getByPlaceholderText("Email"),
    "  Jan@Example.com ",
  );
  await fireEvent.press(button("Send code"));
  await screen.findByText(OTP_PROMPT);
}

async function goToPasswordStep(otp = "123456") {
  await goToOtpStep();
  await fireEvent.changeText(screen.getByPlaceholderText("6-digit code"), otp);
  await fireEvent.press(button("Verify"));
  await screen.findByText(PASSWORD_PROMPT);
}

async function fillPasswords(password: string, confirm = password) {
  await fireEvent.changeText(
    screen.getByPlaceholderText("New password (min. 8 characters)"),
    password,
  );
  await fireEvent.changeText(
    screen.getByPlaceholderText("Confirm new password"),
    confirm,
  );
}

beforeEach(() => {
  jest.mocked(forgotPassword).mockResolvedValue(OK);
  jest.mocked(verifyOtp).mockResolvedValue(OK);
  jest.mocked(resetPassword).mockResolvedValue(OK);
});

// React Query delivers mutation results in a zero-delay timer. Let the last one run inside
// act before the test ends, so it does not land after the test as an unwrapped update.
afterEach(async () => {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
});

describe("PasswordResetScreen email step", () => {
  it("asks for the email and enables Send code once one is typed", async () => {
    await renderWithProviders(<PasswordResetScreen />);

    expect(screen.getByText(EMAIL_PROMPT)).toBeOnTheScreen();
    expect(button("Send code")).toBeDisabled();

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "   ");
    expect(button("Send code")).toBeDisabled();

    await fireEvent.changeText(
      screen.getByPlaceholderText("Email"),
      "jan@example.com",
    );
    expect(button("Send code")).toBeEnabled();
  });

  it("sends the code to the normalized email and moves to the code step", async () => {
    await renderWithProviders(<PasswordResetScreen />);

    await goToOtpStep();

    expect(jest.mocked(forgotPassword).mock.calls[0][0]).toEqual({
      email: "jan@example.com",
    });
    expect(screen.getByPlaceholderText("6-digit code")).toBeOnTheScreen();
  });

  it("shows a spinner and locks the email field while sending", async () => {
    const request = deferred<typeof OK>();
    jest.mocked(forgotPassword).mockReturnValue(request.promise);
    await renderWithProviders(<PasswordResetScreen />);

    await fireEvent.changeText(
      screen.getByPlaceholderText("Email"),
      "jan@example.com",
    );
    const [, send] = screen.getAllByRole("button");
    await fireEvent.press(send);

    await waitFor(() =>
      expect(within(send).queryByText("Send code")).not.toBeOnTheScreen(),
    );
    expect(send).toBeDisabled();
    expect(screen.getByPlaceholderText("Email")).not.toBeEnabled();

    await act(async () => request.resolve(OK));
    expect(await screen.findByText(OTP_PROMPT)).toBeOnTheScreen();
  });

  it("toasts the error, shows the email field error and clears it on edit", async () => {
    jest.mocked(forgotPassword).mockRejectedValue(
      otpError("VALIDATION_FAILED", "Validation failed", {
        email: "Email is invalid",
      }),
    );
    await renderWithProviders(<PasswordResetScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "jan@");
    await fireEvent.press(button("Send code"));

    expect(await screen.findByText("Email is invalid")).toBeOnTheScreen();
    expect(toast.error).toHaveBeenCalledWith("Validation failed");
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.getByText(EMAIL_PROMPT)).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("Email"),
      "jan@example.com",
    );
    expect(screen.queryByText("Email is invalid")).not.toBeOnTheScreen();

    // Typing again without an error keeps the form as it is.
    await fireEvent.changeText(
      screen.getByPlaceholderText("Email"),
      "jan@example.org",
    );
    expect(screen.getByPlaceholderText("Email")).toHaveDisplayValue(
      "jan@example.org",
    );
  });

  it("leaves the screen with the back button", async () => {
    await renderWithProviders(<PasswordResetScreen />);

    await fireEvent.press(button("Go back"));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("leaves the hardware back button to the navigator", async () => {
    const exitApp = jest
      .spyOn(BackHandler, "exitApp")
      .mockImplementation(() => {});
    await renderWithProviders(<PasswordResetScreen />);

    await pressHardwareBack();

    expect(exitApp).toHaveBeenCalledTimes(1);
    expect(screen.getByText(EMAIL_PROMPT)).toBeOnTheScreen();
  });

  it.each([
    { os: "ios", behavior: "padding" },
    { os: "android", behavior: "height" },
  ] as const)(
    "avoids the keyboard with $behavior on $os",
    async ({ os, behavior }) => {
      jest.replaceProperty(Platform, "OS", os);

      const view = await renderWithProviders(<PasswordResetScreen />);

      // The screen's top element is the KeyboardAvoidingView.
      expect(view.root).toHaveProp("behavior", behavior);
    },
  );
});

describe("PasswordResetScreen code step", () => {
  it("enables Verify only for a full 6-digit code and moves on after verification", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "12345",
    );
    expect(button("Verify")).toBeDisabled();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "123456",
    );
    expect(button("Verify")).toBeEnabled();
    await fireEvent.press(button("Verify"));

    expect(await screen.findByText(PASSWORD_PROMPT)).toBeOnTheScreen();
    expect(jest.mocked(verifyOtp).mock.calls[0][0]).toEqual({
      email: "jan@example.com",
      otp: "123456",
    });
  });

  it("shows a spinner while verifying", async () => {
    const request = deferred<typeof OK>();
    jest.mocked(verifyOtp).mockReturnValue(request.promise);
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "123456",
    );
    const verify = button("Verify");
    await fireEvent.press(verify);

    await waitFor(() =>
      expect(within(verify).queryByText("Verify")).not.toBeOnTheScreen(),
    );
    expect(verify).toBeDisabled();
    expect(screen.getByPlaceholderText("6-digit code")).not.toBeEnabled();

    await act(async () => request.resolve(OK));
    expect(await screen.findByText(PASSWORD_PROMPT)).toBeOnTheScreen();
  });

  it("shows an invalid code under the input without a toast and clears it on edit", async () => {
    jest
      .mocked(verifyOtp)
      .mockRejectedValue(otpError("INVALID_OTP", "Invalid code"));
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "000000",
    );
    await fireEvent.press(button("Verify"));

    expect(await screen.findByText("Invalid code")).toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "00000",
    );
    expect(screen.queryByText("Invalid code")).not.toBeOnTheScreen();
  });

  it("prefers the otp field error over the message", async () => {
    jest.mocked(verifyOtp).mockRejectedValue(
      otpError("INVALID_OTP", "Invalid code", {
        otp: "Code must be 6 digits",
      }),
    );
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "000000",
    );
    await fireEvent.press(button("Verify"));

    expect(await screen.findByText("Code must be 6 digits")).toBeOnTheScreen();
    expect(screen.queryByText("Invalid code")).not.toBeOnTheScreen();
  });

  it("shows an otp field error that comes with another code, and toasts the message", async () => {
    jest.mocked(verifyOtp).mockRejectedValue(
      otpError("VALIDATION_FAILED", "Validation failed", {
        otp: "Code must be 6 digits",
      }),
    );
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "000000",
    );
    await fireEvent.press(button("Verify"));

    expect(await screen.findByText("Code must be 6 digits")).toBeOnTheScreen();
    expect(toast.error).toHaveBeenCalledWith("Validation failed");
  });

  it("blocks the code after too many attempts and offers a new code", async () => {
    jest
      .mocked(verifyOtp)
      .mockRejectedValue(
        otpError("OTP_MAX_ATTEMPTS_EXCEEDED", "Too many attempts"),
      );
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "000000",
    );
    await fireEvent.press(button("Verify"));

    expect(await screen.findByText("Too many attempts")).toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();
    expect(button("Verify")).toBeDisabled();
    expect(screen.getByPlaceholderText("6-digit code")).not.toBeEnabled();
    expect(screen.queryByText("Didn't receive a code?")).not.toBeOnTheScreen();

    await fireEvent.press(button("Request new code"));

    await waitFor(() => expect(forgotPassword).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Too many attempts")).not.toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByPlaceholderText("6-digit code")).toHaveDisplayValue(
        "",
      ),
    );
    expect(screen.getByText(OTP_PROMPT)).toBeOnTheScreen();
  });

  it("offers to resend an expired code", async () => {
    jest
      .mocked(verifyOtp)
      .mockRejectedValue(otpError("OTP_EXPIRED", "The code has expired"));
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "123456",
    );
    await fireEvent.press(button("Verify"));

    expect(await screen.findByText("The code has expired")).toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();

    await fireEvent.press(button("Resend code"));

    await waitFor(() => expect(forgotPassword).toHaveBeenCalledTimes(2));
    expect(jest.mocked(forgotPassword).mock.calls[1][0]).toEqual({
      email: "jan@example.com",
    });
    expect(screen.queryByText("The code has expired")).not.toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByPlaceholderText("6-digit code")).toHaveDisplayValue(
        "",
      ),
    );
  });

  it("resends the code from the link, showing Sending... meanwhile", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();
    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "12",
    );

    const request = deferred<typeof OK>();
    jest.mocked(forgotPassword).mockReturnValueOnce(request.promise);
    await fireEvent.press(button("Resend"));

    expect(await screen.findByText("Sending...")).toBeOnTheScreen();
    expect(button("Sending...")).toBeDisabled();

    await act(async () => request.resolve(OK));

    expect(await screen.findByText("Resend")).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("6-digit code")).toHaveDisplayValue("");
  });

  it("keeps the typed code and toasts when resending fails", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();
    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "12",
    );

    jest
      .mocked(forgotPassword)
      .mockRejectedValueOnce(
        axiosError(429, { code: "TOO_MANY_REQUESTS", message: "Slow down" }),
      );
    await fireEvent.press(button("Resend"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Slow down"));
    expect(screen.getByPlaceholderText("6-digit code")).toHaveDisplayValue(
      "12",
    );
    expect(screen.getByText(OTP_PROMPT)).toBeOnTheScreen();
  });

  it("goes back to the email step and forgets the code with the back button", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();
    await fireEvent.changeText(
      screen.getByPlaceholderText("6-digit code"),
      "12",
    );

    await fireEvent.press(button("Go back"));

    expect(screen.getByText(EMAIL_PROMPT)).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("Email")).toHaveDisplayValue(
      "  Jan@Example.com ",
    );
    expect(router.back).not.toHaveBeenCalled();

    await fireEvent.press(button("Send code"));
    expect(
      await screen.findByPlaceholderText("6-digit code"),
    ).toHaveDisplayValue("");
  });

  it("goes back to the email step with the hardware back button", async () => {
    const exitApp = jest
      .spyOn(BackHandler, "exitApp")
      .mockImplementation(() => {});
    await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await pressHardwareBack();

    expect(screen.getByText(EMAIL_PROMPT)).toBeOnTheScreen();
    expect(exitApp).not.toHaveBeenCalled();

    // Back on the first step the screen stops handling the hardware button.
    await pressHardwareBack();
    expect(exitApp).toHaveBeenCalledTimes(1);
  });
});

describe("PasswordResetScreen new password step", () => {
  it("enables Reset only for matching passwords and resets with the verified code", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep("654321");

    expect(button("Reset password")).toBeDisabled();

    await fillPasswords("new-secret-1", "new-secret-2");
    expect(screen.getByText("Passwords do not match")).toBeOnTheScreen();
    expect(button("Reset password")).toBeDisabled();

    await fillPasswords("new-secret-1");
    expect(screen.queryByText("Passwords do not match")).not.toBeOnTheScreen();
    await fireEvent.press(button("Reset password"));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(jest.mocked(resetPassword).mock.calls[0][0]).toEqual({
      email: "jan@example.com",
      otp: "654321",
      newPassword: "new-secret-1",
    });
  });

  it("rejects a short password before calling the API and clears the error on edit", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep();

    await fillPasswords("short");
    await fireEvent.press(button("Reset password"));

    expect(
      screen.getByText("Password must be between 8 and 72 characters"),
    ).toBeOnTheScreen();
    expect(resetPassword).not.toHaveBeenCalled();

    await fireEvent.changeText(
      screen.getByPlaceholderText("New password (min. 8 characters)"),
      "shorter",
    );
    expect(
      screen.queryByText("Password must be between 8 and 72 characters"),
    ).not.toBeOnTheScreen();
  });

  it("shows a spinner while resetting", async () => {
    const request = deferred<typeof OK>();
    jest.mocked(resetPassword).mockReturnValue(request.promise);
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep();

    await fillPasswords("new-secret-1");
    const reset = button("Reset password");
    await fireEvent.press(reset);

    await waitFor(() =>
      expect(within(reset).queryByText("Reset password")).not.toBeOnTheScreen(),
    );
    expect(reset).toBeDisabled();
    expect(
      screen.getByPlaceholderText("Confirm new password"),
    ).not.toBeEnabled();

    await act(async () => request.resolve(OK));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  });

  it("shows the server's password error and toasts the message, clearing on edit", async () => {
    jest.mocked(resetPassword).mockRejectedValue(
      otpError("VALIDATION_FAILED", "Validation failed", {
        newPassword: "Password is too weak",
      }),
    );
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep();

    await fillPasswords("new-secret-1");
    await fireEvent.press(button("Reset password"));

    expect(await screen.findByText("Password is too weak")).toBeOnTheScreen();
    expect(toast.error).toHaveBeenCalledWith("Validation failed");

    await fireEvent.changeText(
      screen.getByPlaceholderText("New password (min. 8 characters)"),
      "new-secret-3",
    );
    expect(screen.queryByText("Password is too weak")).not.toBeOnTheScreen();
  });

  it("clears a reset error when the confirmation changes", async () => {
    jest.mocked(resetPassword).mockRejectedValue(
      otpError("VALIDATION_FAILED", "Validation failed", {
        newPassword: "Password is too weak",
      }),
    );
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep();
    await fillPasswords("new-secret-1");
    await fireEvent.press(button("Reset password"));
    expect(await screen.findByText("Password is too weak")).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("Confirm new password"),
      "new-secret-",
    );

    expect(screen.queryByText("Password is too weak")).not.toBeOnTheScreen();
  });

  it("sends the user back to the code step when the code expired meanwhile", async () => {
    jest
      .mocked(resetPassword)
      .mockRejectedValue(otpError("OTP_EXPIRED", "The code has expired"));
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep();
    await fillPasswords("new-secret-1");

    await fireEvent.press(button("Reset password"));
    expect(await screen.findByText("The code has expired")).toBeOnTheScreen();
    await fireEvent.press(button("Resend code"));

    expect(await screen.findByText(OTP_PROMPT)).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByPlaceholderText("6-digit code")).toHaveDisplayValue(
        "",
      ),
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("goes back to the code step with the back button", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep("123456");

    await fireEvent.press(button("Go back"));

    expect(screen.getByText(OTP_PROMPT)).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("6-digit code")).toHaveDisplayValue(
      "123456",
    );
  });

  it("goes back to the code step with the hardware back button", async () => {
    await renderWithProviders(<PasswordResetScreen />);
    await goToPasswordStep();

    await pressHardwareBack();

    expect(screen.getByText(OTP_PROMPT)).toBeOnTheScreen();
  });

  it("stops handling the hardware back button after unmount", async () => {
    const exitApp = jest
      .spyOn(BackHandler, "exitApp")
      .mockImplementation(() => {});
    const view = await renderWithProviders(<PasswordResetScreen />);
    await goToOtpStep();

    await view.unmount();
    await pressHardwareBack();

    expect(exitApp).toHaveBeenCalledTimes(1);
  });
});
