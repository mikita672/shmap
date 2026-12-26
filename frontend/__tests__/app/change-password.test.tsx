import React from "react";
import { TextInput, type TextInputProps } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { toast } from "sonner-native";

import { axiosError, axiosResponse, makeAuthResponse } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import ChangePasswordScreen from "@/app/change-password";
import { changePassword } from "@/lib/api/users";
import type { AuthenticationResponse } from "@/lib/types/api";

import { deferred } from "./screen.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");

const current = () => screen.getByPlaceholderText("Current password");
const next = () => screen.getByPlaceholderText("New password");
const confirm = () => screen.getByPlaceholderText("Confirm password");
const updateButton = () =>
  screen.getByRole("button", { name: /Update password|Updating…/ });

async function fill(
  currentPassword: string,
  newPassword: string,
  confirmPassword = newPassword,
) {
  await fireEvent.changeText(current(), currentPassword);
  await fireEvent.changeText(next(), newPassword);
  await fireEvent.changeText(confirm(), confirmPassword);
}

// React Query delivers mutation results in a zero-delay timer. Let the last one run inside
// act before the test ends, so it does not land after the test as an unwrapped update.
afterEach(async () => {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
});

describe("ChangePasswordScreen", () => {
  it("enables Update password once all three fields are filled", async () => {
    await renderWithProviders(<ChangePasswordScreen />);

    expect(screen.getByText("Change password")).toBeOnTheScreen();
    expect(
      screen.getByText("New password must be at least 8 characters"),
    ).toBeOnTheScreen();
    expect(updateButton()).toBeDisabled();

    await fireEvent.changeText(current(), "old-secret");
    await fireEvent.changeText(next(), "new-secret");
    expect(updateButton()).toBeDisabled();

    await fireEvent.changeText(confirm(), "new-secret");
    expect(updateButton()).toBeEnabled();
  });

  it("changes the password, signs in with the new tokens and goes back", async () => {
    const tokens = makeAuthResponse({ access_token: "rotated" });
    jest.mocked(changePassword).mockResolvedValue(axiosResponse(tokens));
    const { auth } = await renderWithProviders(<ChangePasswordScreen />);

    await fill("old-secret", "new-secret");
    await fireEvent.press(updateButton());

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    // changePassword is the mutation function, so React Query passes its context as well.
    expect(jest.mocked(changePassword).mock.calls[0][0]).toEqual({
      currentPassword: "old-secret",
      newPassword: "new-secret",
    });
    expect(auth.signIn).toHaveBeenCalledWith(tokens);
    expect(toast.success).toHaveBeenCalledWith("Password updated");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it.each([
    [
      "a too short new password",
      "old-secret",
      "short",
      "short",
      "Password must be between 8 and 72 characters",
    ],
    [
      "the current password reused",
      "same-secret",
      "same-secret",
      "same-secret",
      "New password must be different from the current password",
    ],
    [
      "a different confirmation",
      "old-secret",
      "new-secret",
      "new-secret!",
      "Passwords do not match",
    ],
  ])(
    "shows a validation error for %s only after submitting",
    async (_, cur, nw, conf, message) => {
      await renderWithProviders(<ChangePasswordScreen />);

      await fill(cur, nw, conf);
      expect(screen.queryByText(message)).not.toBeOnTheScreen();

      await fireEvent.press(updateButton());

      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(changePassword).not.toHaveBeenCalled();
    },
  );

  it("shows Updating… and ignores another submit while saving", async () => {
    const request =
      deferred<ReturnType<typeof axiosResponse<AuthenticationResponse>>>();
    jest.mocked(changePassword).mockReturnValue(request.promise);
    await renderWithProviders(<ChangePasswordScreen />);

    await fill("old-secret", "new-secret");
    await fireEvent.press(updateButton());

    expect(await screen.findByText("Updating…")).toBeOnTheScreen();
    expect(updateButton()).toBeDisabled();

    // The keyboard's done key submits too, but not twice.
    await fireEvent(confirm(), "submitEditing");
    expect(changePassword).toHaveBeenCalledTimes(1);

    await act(async () => request.resolve(axiosResponse(makeAuthResponse())));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it("submits from the keyboard's done key on the last field", async () => {
    jest
      .mocked(changePassword)
      .mockResolvedValue(axiosResponse(makeAuthResponse()));
    await renderWithProviders(<ChangePasswordScreen />);

    await fill("old-secret", "new-secret");
    await fireEvent(confirm(), "submitEditing");

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(changePassword).toHaveBeenCalledTimes(1);
  });

  it("moves to the next field with the keyboard's next key", async () => {
    const focus = jest.mocked(TextInput.prototype.focus);
    await renderWithProviders(<ChangePasswordScreen />);

    await fireEvent(current(), "submitEditing");
    expect(
      (focus.mock.contexts.at(-1) as { props: TextInputProps }).props
        .placeholder,
    ).toBe("New password");

    await fireEvent(next(), "submitEditing");
    expect(
      (focus.mock.contexts.at(-1) as { props: TextInputProps }).props
        .placeholder,
    ).toBe("Confirm password");
  });

  it("shows server field errors and clears each one when its field changes", async () => {
    jest.mocked(changePassword).mockRejectedValue(
      axiosError(400, {
        code: "VALIDATION_FAILED",
        message: "Validation failed",
        fieldErrors: {
          currentPassword: "Current password is incorrect",
          newPassword: "Password is too common",
        },
      }),
    );
    await renderWithProviders(<ChangePasswordScreen />);

    await fill("wrong-secret", "password1");
    await fireEvent.press(updateButton());

    expect(
      await screen.findByText("Current password is incorrect"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Password is too common")).toBeOnTheScreen();
    expect(toast.error).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );

    await fireEvent.changeText(current(), "old-secret");
    expect(
      screen.queryByText("Current password is incorrect"),
    ).not.toBeOnTheScreen();
    expect(screen.getByText("Password is too common")).toBeOnTheScreen();

    await fireEvent.changeText(next(), "password12");
    expect(screen.queryByText("Password is too common")).not.toBeOnTheScreen();
  });

  it("shows only the current password error when that is the only one", async () => {
    jest.mocked(changePassword).mockRejectedValue(
      axiosError(400, {
        code: "INVALID_CREDENTIALS",
        message: "Wrong password",
        fieldErrors: { currentPassword: "Current password is incorrect" },
      }),
    );
    await renderWithProviders(<ChangePasswordScreen />);

    await fill("wrong-secret", "new-secret");
    await fireEvent.press(updateButton());

    expect(
      await screen.findByText("Current password is incorrect"),
    ).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("toasts errors without field errors", async () => {
    jest
      .mocked(changePassword)
      .mockRejectedValue(axiosError(500, { message: "Server is down" }));
    await renderWithProviders(<ChangePasswordScreen />);

    await fill("old-secret", "new-secret");
    await fireEvent.press(updateButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Server is down"),
    );
    expect(updateButton()).toBeEnabled();
  });

  it("falls back to a generic message for an error without details", async () => {
    jest.mocked(changePassword).mockRejectedValue(null);
    await renderWithProviders(<ChangePasswordScreen />);

    await fill("old-secret", "new-secret");
    await fireEvent.press(updateButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not update your password",
      ),
    );
  });

  it("signs out to the password reset screen from Reset it", async () => {
    const { auth } = await renderWithProviders(<ChangePasswordScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Reset it" }));

    expect(auth.signOut).toHaveBeenCalledWith({ redirectTo: "/passwordReset" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts when signing out for the reset fails", async () => {
    const { auth } = await renderWithProviders(<ChangePasswordScreen />);
    jest.mocked(auth.signOut).mockRejectedValue(new Error("offline"));

    await fireEvent.press(screen.getByRole("button", { name: "Reset it" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't log out. Please try again.",
      ),
    );
  });

  it("goes back with the back button", async () => {
    await renderWithProviders(<ChangePasswordScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("puts the form in a keyboard-aware scroll view", async () => {
    await renderWithProviders(<ChangePasswordScreen />);

    // The keyboard-controller mock renders KeyboardAwareScrollView as a ScrollView with its props.
    const [formScrollView] = screen.container.queryAll(
      (node) => node.props.bottomOffset === 100,
    );
    expect(formScrollView).toContainElement(current());
  });
});
