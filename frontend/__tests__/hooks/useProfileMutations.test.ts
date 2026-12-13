import { act, waitFor } from "@testing-library/react-native";
import { File } from "expo-file-system";
import { toast } from "sonner-native";

import { profileQueryOptions } from "@/hooks/useProfile";
import {
  useChangeEmail,
  useRemoveAvatar,
  useUpdatePrivacy,
  useUpdateProfile,
  useUploadAvatar,
} from "@/hooks/useProfileMutations";
import { uploadFile } from "@/lib/api/upload";
import {
  changeEmail,
  confirmAvatar,
  createAvatarUploadUrl,
  getMe,
  removeAvatar,
  updateMe,
} from "@/lib/api/users";
import type { ProfileResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeAuthResponse,
  makeProfile,
  networkError,
} from "@/test/fixtures";
import { flushPromises, renderHookWithProviders } from "@/test/utils";

import {
  PROCESSED_URI,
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

const before = makeProfile();
const getCachedProfile = (queryClient: {
  getQueryData: (key: readonly unknown[]) => unknown;
}) =>
  queryClient.getQueryData(profileQueryOptions.queryKey) as
    ProfileResponse | undefined;

describe("useUpdateProfile", () => {
  it("saves the changes and puts the returned profile in the cache", async () => {
    const after = makeProfile({ firstName: "Janek", bio: "Hiker" });
    jest.mocked(updateMe).mockResolvedValue(axiosResponse(after));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUpdateProfile(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, before);

    await act(() =>
      result.current.mutate({ firstName: "Janek", bio: "Hiker" }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(jest.mocked(updateMe).mock.calls[0][0]).toEqual({
      firstName: "Janek",
      bio: "Hiker",
    });
    expect(getCachedProfile(queryClient)).toEqual(after);
  });

  it("does not let an older profile fetch that is still running overwrite the saved profile", async () => {
    let resolveFetch!: (value: Awaited<ReturnType<typeof getMe>>) => void;
    jest
      .mocked(getMe)
      .mockImplementation(
        () => new Promise((resolve) => (resolveFetch = resolve)),
      );
    const after = makeProfile({ firstName: "Janek" });
    jest.mocked(updateMe).mockResolvedValue(axiosResponse(after));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUpdateProfile(),
    );
    void queryClient.prefetchQuery(profileQueryOptions);
    await flushPromises();
    expect(getMe).toHaveBeenCalledTimes(1);

    await act(() => result.current.mutate({ firstName: "Janek" }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    resolveFetch(axiosResponse(before));
    await flushPromises();

    expect(getCachedProfile(queryClient)).toEqual(after);
  });

  it("keeps the cached profile and leaves the message to the screen when it fails", async () => {
    const error = axiosError(400, {
      fieldErrors: { username: "Username is taken" },
    });
    jest.mocked(updateMe).mockRejectedValue(error);
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUpdateProfile(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, before);

    await act(() => result.current.mutate({ username: "anna" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(getCachedProfile(queryClient)).toEqual(before);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("useUpdatePrivacy", () => {
  it("sends only the privacy settings and caches the returned profile", async () => {
    const after = makeProfile({ privateAccount: true });
    jest.mocked(updateMe).mockResolvedValue(axiosResponse(after));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUpdatePrivacy(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, before);

    await act(() => result.current.mutate({ privateAccount: true }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(updateMe).toHaveBeenCalledWith({ privateAccount: true });
    expect(getCachedProfile(queryClient)).toEqual(after);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a server error",
      axiosError(500, { message: "Try again later" }),
      "Try again later",
    ],
    [
      "no connection",
      networkError(),
      "Unable to connect to the server. Please check your internet connection.",
    ],
    [
      "an error without a message",
      new Error(""),
      "Couldn't update privacy settings",
    ],
  ])(
    "shows an error toast and keeps the cached profile on %s",
    async (_, error, message) => {
      jest.mocked(updateMe).mockRejectedValue(error);
      const { result, queryClient } = await renderHookWithProviders(() =>
        useUpdatePrivacy(),
      );
      queryClient.setQueryData(profileQueryOptions.queryKey, before);

      await act(() => result.current.mutate({ friendsListHidden: true }));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(toast.error).toHaveBeenCalledWith(message);
      expect(getCachedProfile(queryClient)).toEqual(before);
    },
  );
});

describe("useChangeEmail", () => {
  it("signs in with the new tokens, then refreshes the profile", async () => {
    const tokens = makeAuthResponse({
      access_token: "new-access",
      refresh_token: "new-refresh",
    });
    jest.mocked(changeEmail).mockResolvedValue(axiosResponse(tokens));
    const { result, queryClient, auth } = await renderHookWithProviders(() =>
      useChangeEmail(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate({ email: "janek@example.com" }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(jest.mocked(changeEmail).mock.calls[0][0]).toEqual({
      email: "janek@example.com",
    });
    expect(auth.signIn).toHaveBeenCalledWith(tokens);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users", "me"] });
    expect(jest.mocked(auth.signIn).mock.invocationCallOrder[0]).toBeLessThan(
      invalidate.mock.invocationCallOrder[0],
    );
  });

  it("keeps the old session when the change fails", async () => {
    const error = axiosError(409, {
      code: "EMAIL_ALREADY_EXISTS",
      message: "Email taken",
    });
    jest.mocked(changeEmail).mockRejectedValue(error);
    const { result, queryClient, auth } = await renderHookWithProviders(() =>
      useChangeEmail(),
    );
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");

    await act(() => result.current.mutate({ email: "anna@example.com" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("useUploadAvatar", () => {
  const upload = {
    uploadUrl: "https://storage.test/avatars/1?sig=abc",
    key: "avatars/1/abc.jpg",
    expiresAt: "2026-01-15T10:15:00Z",
  };
  const withAvatar = makeProfile({
    avatarUrl: "https://cdn.test/avatars/1/abc.jpg",
  });

  beforeEach(() => {
    mockProcessedImage();
    jest.mocked(createAvatarUploadUrl).mockResolvedValue(axiosResponse(upload));
    jest.mocked(uploadFile).mockResolvedValue(undefined);
    jest.mocked(confirmAvatar).mockResolvedValue(axiosResponse(withAvatar));
  });

  it("uploads the processed JPEG, confirms it and caches the new profile", async () => {
    const file = mockTemporaryFile({ size: 48_000 });
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUploadAvatar(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, before);

    await act(() => result.current.mutate(makeAsset()));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(File).toHaveBeenCalledWith(PROCESSED_URI);
    expect(createAvatarUploadUrl).toHaveBeenCalledWith({
      contentType: "image/jpeg",
      contentLength: 48_000,
    });
    expect(uploadFile).toHaveBeenCalledWith(
      upload.uploadUrl,
      PROCESSED_URI,
      "image/jpeg",
    );
    expect(confirmAvatar).toHaveBeenCalledWith({ key: upload.key });
    expect(result.current.data).toEqual(withAvatar);
    expect(getCachedProfile(queryClient)).toEqual(withAvatar);
    expect(file.delete).toHaveBeenCalledTimes(1);
  });

  it("fails with a friendly message when the photo cannot be processed", async () => {
    mockUnreadableImage();
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUploadAvatar(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, before);

    await act(() => result.current.mutate(makeAsset()));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe(
      "Couldn't process this photo. Try another one.",
    );
    expect(File).not.toHaveBeenCalled();
    expect(createAvatarUploadUrl).not.toHaveBeenCalled();
    expect(getCachedProfile(queryClient)).toEqual(before);
  });

  it.each([
    [0, "Couldn't read the selected image"],
    [5 * 1024 * 1024 + 1, "Avatar must be at most 5 MB"],
  ])(
    "rejects a processed file of %i bytes before asking for an upload URL",
    async (size, message) => {
      const file = mockTemporaryFile({ size });
      const { result } = await renderHookWithProviders(() => useUploadAvatar());

      await act(() => result.current.mutate(makeAsset()));

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.message).toBe(message);
      expect(createAvatarUploadUrl).not.toHaveBeenCalled();
      expect(uploadFile).not.toHaveBeenCalled();
      expect(file.delete).toHaveBeenCalledTimes(1);
    },
  );

  it("does not confirm the avatar and still deletes the temporary file when the upload fails", async () => {
    const file = mockTemporaryFile();
    const error = new Error("Upload failed with status 403");
    jest.mocked(uploadFile).mockRejectedValue(error);
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUploadAvatar(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, before);

    await act(() => result.current.mutate(makeAsset()));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(confirmAvatar).not.toHaveBeenCalled();
    expect(file.delete).toHaveBeenCalledTimes(1);
    expect(getCachedProfile(queryClient)).toEqual(before);
  });

  it("skips deleting a temporary file that no longer exists", async () => {
    const file = mockTemporaryFile({ exists: false });
    const { result } = await renderHookWithProviders(() => useUploadAvatar());

    await act(() => result.current.mutate(makeAsset()));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(file.delete).not.toHaveBeenCalled();
  });

  it("only warns when the temporary file cannot be deleted", async () => {
    const deleteError = new Error("EACCES");
    mockTemporaryFile({ deleteError });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const { result, queryClient } = await renderHookWithProviders(() =>
      useUploadAvatar(),
    );

    await act(() => result.current.mutate(makeAsset()));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(warn).toHaveBeenCalledWith(
      "Failed to delete temporary avatar file",
      deleteError,
    );
    expect(getCachedProfile(queryClient)).toEqual(withAvatar);
  });
});

describe("useRemoveAvatar", () => {
  it("removes the avatar and caches the returned profile", async () => {
    const after = makeProfile({ avatarUrl: null });
    jest.mocked(removeAvatar).mockResolvedValue(axiosResponse(after));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useRemoveAvatar(),
    );
    queryClient.setQueryData(
      profileQueryOptions.queryKey,
      makeProfile({ avatarUrl: "https://cdn.test/a.jpg" }),
    );

    await act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(removeAvatar).toHaveBeenCalledTimes(1);
    expect(getCachedProfile(queryClient)).toEqual(after);
  });

  it("keeps the cached profile when it fails", async () => {
    const cached = makeProfile({ avatarUrl: "https://cdn.test/a.jpg" });
    jest.mocked(removeAvatar).mockRejectedValue(axiosError(500));
    const { result, queryClient } = await renderHookWithProviders(() =>
      useRemoveAvatar(),
    );
    queryClient.setQueryData(profileQueryOptions.queryKey, cached);

    await act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getCachedProfile(queryClient)).toEqual(cached);
  });
});
