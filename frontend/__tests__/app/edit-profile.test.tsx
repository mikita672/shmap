import React from "react";
import { Platform, TextInput } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { toast } from "sonner-native";

import {
  axiosError,
  axiosResponse,
  makeAuthResponse,
  makeProfile,
  networkError,
} from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import EditProfileScreen from "@/app/edit-profile";
import { profileQueryOptions } from "@/hooks/useProfile";
import {
  changeEmail,
  checkUsernameAvailability,
  getMe,
  removeAvatar,
  updateMe,
} from "@/lib/api/users";
import type { ProfileResponse } from "@/lib/types/api";

import { deferred } from "./screen.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/users");

const PROFILE = makeProfile({
  firstName: "Jan",
  lastName: "Kowalski",
  username: "jan",
  email: "jan@example.com",
  bio: null,
});

const field = (label: string) => screen.getByLabelText(label);
const saveButton = () =>
  screen.getByRole("button", { name: /Save changes|Saving…/ });

async function renderForm(profile: ProfileResponse = PROFILE) {
  jest.mocked(getMe).mockResolvedValue(axiosResponse(profile));
  const result = await renderWithProviders(<EditProfileScreen />);
  expect(
    await screen.findByRole("heading", { name: "Edit profile" }),
  ).toBeOnTheScreen();
  return result;
}

afterEach(() => {
  jest.useRealTimers();
});

describe("EditProfileScreen loading and errors", () => {
  it("shows a spinner while the profile loads", async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));

    await renderWithProviders(<EditProfileScreen />);

    expect(
      screen.queryByRole("heading", { name: "Edit profile" }),
    ).not.toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeOnTheScreen();
  });

  it("shows the error with a retry that loads the form", async () => {
    jest.mocked(getMe).mockResolvedValue(axiosResponse(PROFILE));
    jest.mocked(getMe).mockRejectedValueOnce(networkError());

    await renderWithProviders(<EditProfileScreen />);

    expect(
      await screen.findByText(
        "Unable to connect to the server. Please check your internet connection.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { name: "Edit profile" }),
    ).toBeOnTheScreen();
  });

  it("goes back from the error state", async () => {
    jest
      .mocked(getMe)
      .mockRejectedValue(axiosError(500, { message: "Server is down" }));
    await renderWithProviders(<EditProfileScreen />);
    expect(await screen.findByText("Server is down")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe("EditProfileScreen form", () => {
  it("fills the form from the profile and keeps Save disabled until something changes", async () => {
    await renderForm(makeProfile({ ...PROFILE, bio: "Walker" }));

    expect(field("First name")).toHaveDisplayValue("Jan");
    expect(field("Last name")).toHaveDisplayValue("Kowalski");
    expect(field("Username")).toHaveDisplayValue("jan");
    expect(field("Email")).toHaveDisplayValue("jan@example.com");
    expect(field("Bio")).toHaveDisplayValue("Walker");
    expect(screen.getByText("6/160")).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();

    await fireEvent.changeText(field("First name"), "Janek");
    expect(saveButton()).toBeEnabled();
  });

  it("shows an empty bio for a profile without one", async () => {
    await renderForm();

    expect(field("Bio")).toHaveDisplayValue("");
    expect(screen.getByText("0/160")).toBeOnTheScreen();
  });

  it("saves changed profile fields and goes back", async () => {
    const saved = makeProfile({
      ...PROFILE,
      firstName: "Janek",
      bio: "Walker",
    });
    jest.mocked(updateMe).mockResolvedValue(axiosResponse(saved));
    const { queryClient } = await renderForm();

    await fireEvent.changeText(field("First name"), " Janek ");
    await fireEvent.changeText(field("Bio"), "Walker");
    await fireEvent.press(saveButton());

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    // updateMe is the mutation function, so React Query passes its context as well.
    expect(jest.mocked(updateMe).mock.calls[0][0]).toEqual({
      firstName: "Janek",
      bio: "Walker",
    });
    expect(changeEmail).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Profile updated");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(queryClient.getQueryData(profileQueryOptions.queryKey)).toEqual(
      saved,
    );
  });

  it("changes only the email and signs in with the new tokens", async () => {
    const tokens = makeAuthResponse({ access_token: "email-access" });
    jest.mocked(changeEmail).mockResolvedValue(axiosResponse(tokens));
    const { auth } = await renderForm();

    await fireEvent.changeText(field("Email"), " Jan.New@Example.com ");
    await fireEvent.press(saveButton());

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(jest.mocked(changeEmail).mock.calls[0][0]).toEqual({
      email: "jan.new@example.com",
    });
    expect(updateMe).not.toHaveBeenCalled();
    expect(auth.signIn).toHaveBeenCalledWith(tokens);
  });

  it("shows Saving… and locks the button while saving", async () => {
    const request =
      deferred<ReturnType<typeof axiosResponse<ProfileResponse>>>();
    jest.mocked(updateMe).mockReturnValue(request.promise);
    await renderForm();

    await fireEvent.changeText(field("Last name"), "Nowak");
    // fireEvent.press resolves with the handler's promise, which waits for the request.
    const pressing = fireEvent.press(saveButton());

    expect(await screen.findByText("Saving…")).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();

    await act(async () => {
      request.resolve(
        axiosResponse(makeProfile({ ...PROFILE, lastName: "Nowak" })),
      );
      await pressing;
    });

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("shows validation errors instead of saving an invalid form", async () => {
    await renderForm();

    await fireEvent.changeText(field("First name"), "   ");
    expect(screen.queryByText("First name is required")).not.toBeOnTheScreen();
    await fireEvent.press(saveButton());

    expect(screen.getByText("First name is required")).toBeOnTheScreen();
    expect(updateMe).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    ["First name", "", "First name is required"],
    ["Last name", "", "Last name is required"],
    ["Username", "j", "Username must be between 3 and 30 characters"],
    ["Email", "jan@", "Please provide a valid email address"],
  ])(
    "shows the %s error once the field loses focus",
    async (label, value, message) => {
      await renderForm();

      await fireEvent.changeText(field(label), value);
      expect(screen.queryByText(message)).not.toBeOnTheScreen();

      await fireEvent(field(label), "blur");
      expect(screen.getByText(message)).toBeOnTheScreen();
    },
  );

  it("shows a bio error once the bio loses focus", async () => {
    await renderForm();

    // maxLength is a native limit only, so a pasted value can still be too long.
    await fireEvent.changeText(field("Bio"), "x".repeat(161));
    await fireEvent(field("Bio"), "blur");

    expect(
      screen.getByText("Bio must be at most 160 characters"),
    ).toBeOnTheScreen();
  });

  it("lowercases the username while typing", async () => {
    await renderForm();

    await fireEvent.changeText(field("Username"), "JanK");

    expect(field("Username")).toHaveDisplayValue("jank");
  });

  it("moves to the next field when the keyboard's next key is pressed", async () => {
    const focus = jest.mocked(TextInput.prototype.focus);
    await renderForm();

    const order = ["First name", "Last name", "Username", "Email", "Bio"];
    for (let i = 0; i < order.length - 1; i++) {
      await fireEvent(field(order[i]), "submitEditing");
      const focused = focus.mock.contexts.at(-1) as TextInput;
      expect(focused.props.accessibilityLabel).toBe(order[i + 1]);
    }
  });

  it("shows server field errors and the message when saving fails", async () => {
    // The new username is checked after a debounce; fake timers skip the wait.
    jest.useFakeTimers();
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(axiosResponse({ username: "anna", available: true }));
    jest.mocked(updateMe).mockRejectedValue(
      axiosError(400, {
        code: "VALIDATION_FAILED",
        message: "Validation failed",
        fieldErrors: {
          username: "Username is already taken",
          firstname: "Name is reserved",
        },
      }),
    );
    await renderForm();

    await fireEvent.changeText(field("Username"), "anna");
    await fireEvent.changeText(field("First name"), "Admin");
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await fireEvent.press(saveButton());

    expect(
      await screen.findByText("Username is already taken"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Name is reserved")).toBeOnTheScreen();
    expect(toast.error).toHaveBeenCalledWith("Validation failed");
    expect(router.back).not.toHaveBeenCalled();

    await fireEvent.changeText(field("Username"), "anna2");
    expect(
      screen.queryByText("Username is already taken"),
    ).not.toBeOnTheScreen();
  });

  it("falls back to a generic message when saving fails without details", async () => {
    jest.mocked(updateMe).mockRejectedValue(null);
    await renderForm();

    await fireEvent.changeText(field("Last name"), "Nowak");
    await fireEvent.press(saveButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not update your profile"),
    );
  });

  it("tells the user when the profile saved but the email change failed", async () => {
    jest
      .mocked(updateMe)
      .mockResolvedValue(
        axiosResponse(makeProfile({ ...PROFILE, firstName: "Janek" })),
      );
    jest.mocked(changeEmail).mockRejectedValue(
      axiosError(409, {
        code: "EMAIL_ALREADY_EXISTS",
        message: "Email already in use",
        fieldErrors: { email: "This email is taken" },
      }),
    );
    await renderForm();

    await fireEvent.changeText(field("First name"), "Janek");
    await fireEvent.changeText(field("Email"), "anna@example.com");
    await fireEvent.press(saveButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Profile saved, but your email wasn't changed",
        {
          description: "Email already in use",
        },
      ),
    );
    expect(jest.mocked(updateMe).mock.calls[0][0]).toEqual({
      firstName: "Janek",
    });
    expect(screen.getByText("This email is taken")).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    { os: "ios", behavior: "padding" },
    { os: "android", behavior: "height" },
  ] as const)(
    "avoids the keyboard with $behavior on $os",
    async ({ os, behavior }) => {
      jest.replaceProperty(Platform, "OS", os);

      await renderForm();

      // The form's top element is the KeyboardAvoidingView.
      expect(screen.root).toHaveProp("behavior", behavior);
    },
  );
});

describe("EditProfileScreen username availability", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  it("checks a new username after a pause and blocks saving when it is taken", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(axiosResponse({ username: "anna", available: false }));
    await renderForm();

    await fireEvent.changeText(field("Username"), "anna");
    // Checking: Save stays disabled until the answer arrives.
    expect(saveButton()).toBeDisabled();

    expect(
      await screen.findByText("This username is already taken"),
    ).toBeOnTheScreen();
    expect(checkUsernameAvailability).toHaveBeenCalledWith("anna");
    expect(saveButton()).toBeDisabled();
  });

  it("allows saving an available username", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(axiosResponse({ username: "janek", available: true }));
    await renderForm();

    await fireEvent.changeText(field("Username"), "janek");

    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(
      screen.queryByText("This username is already taken"),
    ).not.toBeOnTheScreen();
  });

  it("does not check an invalid username and shows its validation error", async () => {
    await renderForm();

    await fireEvent.changeText(field("Username"), "a b");
    await fireEvent(field("Username"), "blur");
    await act(() => jest.advanceTimersByTimeAsync(500));

    expect(
      screen.getByText(
        "Username can only contain letters, numbers, underscores, dots, or hyphens",
      ),
    ).toBeOnTheScreen();
    expect(checkUsernameAvailability).not.toHaveBeenCalled();
  });
});

describe("EditProfileScreen avatar", () => {
  it("opens and closes the avatar sheet", async () => {
    await renderForm();

    await fireEvent.press(
      screen.getByRole("button", { name: "Change avatar" }),
    );
    expect(screen.getByText("Change Profile Photo")).toBeOnTheScreen();
    expect(screen.queryByText("Remove Photo")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Cancel"));
    expect(screen.queryByText("Change Profile Photo")).not.toBeOnTheScreen();
  });

  it("removes the avatar, showing progress on the avatar meanwhile", async () => {
    const request =
      deferred<ReturnType<typeof axiosResponse<ProfileResponse>>>();
    jest.mocked(removeAvatar).mockReturnValue(request.promise);
    await renderForm(
      makeProfile({ ...PROFILE, avatarUrl: "https://cdn.shmap.test/a.jpg" }),
    );

    await fireEvent.press(screen.getByRole("button", { name: "Edit avatar" }));
    await fireEvent.press(screen.getByText("Remove Photo"));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Change avatar" }),
      ).toBeDisabled(),
    );

    await act(async () =>
      request.resolve(axiosResponse(makeProfile({ ...PROFILE }))),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Avatar removed"),
    );
  });
});
