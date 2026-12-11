import { act, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { toast } from "sonner-native";

import { useAvatarActions } from "@/hooks/useAvatarActions";
import { profileQueryOptions } from "@/hooks/useProfile";
import { uploadFile } from "@/lib/api/upload";
import {
  confirmAvatar,
  createAvatarUploadUrl,
  removeAvatar,
} from "@/lib/api/users";
import { axiosError, axiosResponse, makeProfile } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

import {
  makeAsset,
  mockProcessedImage,
  mockTemporaryFile,
  mockUnreadableImage,
} from "./avatar.helpers";

jest.mock("@/lib/api/users");
jest.mock("@/lib/api/upload");
jest.mock(
  "expo-image-manipulator",
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("./avatar.helpers").imageManipulatorMock,
);
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-file-system", () => require("./avatar.helpers").fileSystemMock);

const withAvatar = makeProfile({
  avatarUrl: "https://cdn.test/avatars/1/abc.jpg",
});
const withoutAvatar = makeProfile({ avatarUrl: null });

/**
 * The mutation callbacks (toasts, haptics) run before React Query's batched notification
 * re-renders the hook on a 0 ms timer. Let that render happen inside act before the test ends.
 */
async function settleNotifications() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

beforeEach(() => {
  mockProcessedImage();
  mockTemporaryFile();
  jest.mocked(createAvatarUploadUrl).mockResolvedValue(
    axiosResponse({
      uploadUrl: "https://storage.test/put",
      key: "avatars/1/abc.jpg",
      expiresAt: "",
    }),
  );
  jest.mocked(uploadFile).mockResolvedValue(undefined);
  jest.mocked(confirmAvatar).mockResolvedValue(axiosResponse(withAvatar));
});

describe("useAvatarActions", () => {
  it("is idle at first", async () => {
    const { result } = await renderHookWithProviders(() => useAvatarActions());

    expect(result.current.isPending).toBe(false);
  });

  describe("pickImage", () => {
    it("uploads the picked photo, confirms with a toast and a success haptic", async () => {
      const { result, queryClient } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );

      await act(() => result.current.pickImage(makeAsset()));

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Avatar updated"),
      );
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Success,
      );
      expect(toast.error).not.toHaveBeenCalled();
      expect(queryClient.getQueryData(profileQueryOptions.queryKey)).toEqual(
        withAvatar,
      );
      await settleNotifications();
    });

    it("is pending until the upload finishes", async () => {
      const confirm =
        deferred<ReturnType<typeof axiosResponse<typeof withAvatar>>>();
      jest.mocked(confirmAvatar).mockReturnValue(confirm.promise);
      const { result } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );

      await act(() => result.current.pickImage(makeAsset()));
      await waitFor(() => expect(result.current.isPending).toBe(true));

      await act(async () => confirm.resolve(axiosResponse(withAvatar)));
      await waitFor(() => expect(result.current.isPending).toBe(false));
    });

    it("explains an unreadable photo with an error toast and an error haptic", async () => {
      mockUnreadableImage();
      const { result } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );

      await act(() => result.current.pickImage(makeAsset()));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          "Couldn't process this photo. Try another one.",
        ),
      );
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Error,
      );
      expect(toast.success).not.toHaveBeenCalled();
      await settleNotifications();
    });

    it("shows the server's message when the upload is refused", async () => {
      jest.mocked(createAvatarUploadUrl).mockRejectedValue(
        axiosError(400, {
          message: "Avatar must be a JPEG, PNG or WebP image",
        }),
      );
      const { result } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );

      await act(() => result.current.pickImage(makeAsset()));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          "Avatar must be a JPEG, PNG or WebP image",
        ),
      );
      await settleNotifications();
    });

    it("falls back to a generic message when the error has none", async () => {
      jest.mocked(uploadFile).mockRejectedValue(new Error(""));
      const { result } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );

      await act(() => result.current.pickImage(makeAsset()));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Couldn't update your avatar"),
      );
      await settleNotifications();
    });
  });

  describe("remove", () => {
    it("removes the avatar and confirms with a toast", async () => {
      jest.mocked(removeAvatar).mockResolvedValue(axiosResponse(withoutAvatar));
      const { result, queryClient } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );
      queryClient.setQueryData(profileQueryOptions.queryKey, withAvatar);

      await act(() => result.current.remove());

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Avatar removed"),
      );
      expect(queryClient.getQueryData(profileQueryOptions.queryKey)).toEqual(
        withoutAvatar,
      );
      expect(Haptics.notificationAsync).not.toHaveBeenCalled();
      await settleNotifications();
    });

    it("is pending until the removal finishes", async () => {
      const removal =
        deferred<ReturnType<typeof axiosResponse<typeof withoutAvatar>>>();
      jest.mocked(removeAvatar).mockReturnValue(removal.promise);
      const { result } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );

      await act(() => result.current.remove());
      await waitFor(() => expect(result.current.isPending).toBe(true));

      await act(async () => removal.resolve(axiosResponse(withoutAvatar)));
      await waitFor(() => expect(result.current.isPending).toBe(false));
    });

    it.each([
      [
        "a server error",
        axiosError(500, { message: "Try again later" }),
        "Try again later",
      ],
      [
        "an error without a message",
        new Error(""),
        "Couldn't remove your avatar",
      ],
    ])("shows an error toast on %s", async (_, error, message) => {
      jest.mocked(removeAvatar).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useAvatarActions(),
      );
      queryClient.setQueryData(profileQueryOptions.queryKey, withAvatar);

      await act(() => result.current.remove());

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
      expect(toast.success).not.toHaveBeenCalled();
      expect(queryClient.getQueryData(profileQueryOptions.queryKey)).toEqual(
        withAvatar,
      );
      await settleNotifications();
    });
  });
});
