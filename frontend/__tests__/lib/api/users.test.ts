import {
  changeEmail,
  changePassword,
  checkUsernameAvailability,
  confirmAvatar,
  createAvatarUploadUrl,
  getMe,
  removeAvatar,
  searchUsers,
  updateMe,
} from "@/lib/api/users";
import {
  makeAuthResponse,
  makeProfile,
  makeSearchResult,
} from "@/test/fixtures";
import { secureStoreValues } from "@/test/mocks/expo-secure-store";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

describe("users API", () => {
  it.each([
    {
      name: "getMe",
      call: () => getMe(),
      method: "GET",
      path: "/api/v1/users/me",
      body: undefined,
      data: makeProfile(),
    },
    {
      name: "updateMe",
      call: () => updateMe({ bio: "Hello", privateAccount: true }),
      method: "PATCH",
      path: "/api/v1/users/me",
      body: { bio: "Hello", privateAccount: true },
      data: makeProfile({ bio: "Hello" }),
    },
    {
      name: "changeEmail",
      call: () => changeEmail({ email: "new@example.com" }),
      method: "PATCH",
      path: "/api/v1/users/me/email",
      body: { email: "new@example.com" },
      data: makeAuthResponse(),
    },
    {
      name: "changePassword",
      call: () =>
        changePassword({
          currentPassword: "old12345",
          newPassword: "new12345",
        }),
      method: "PATCH",
      path: "/api/v1/users/me/password",
      body: { currentPassword: "old12345", newPassword: "new12345" },
      data: makeAuthResponse(),
    },
    {
      name: "checkUsernameAvailability",
      call: () => checkUsernameAvailability("jan k"),
      method: "GET",
      path: "/api/v1/users/me/username-availability?username=jan+k",
      body: undefined,
      data: { username: "jan k", available: false },
    },
    {
      name: "createAvatarUploadUrl",
      call: () =>
        createAvatarUploadUrl({
          contentType: "image/jpeg",
          contentLength: 1024,
        }),
      method: "POST",
      path: "/api/v1/users/me/avatar/upload-url",
      body: { contentType: "image/jpeg", contentLength: 1024 },
      data: {
        uploadUrl: "https://storage.test/u",
        key: "k",
        expiresAt: "2026-01-01T00:00:00Z",
      },
    },
    {
      name: "confirmAvatar",
      call: () => confirmAvatar({ key: "avatars/1.jpg" }),
      method: "POST",
      path: "/api/v1/users/me/avatar/confirm",
      body: { key: "avatars/1.jpg" },
      data: makeProfile({ avatarUrl: "https://cdn.test/1.jpg" }),
    },
    {
      name: "removeAvatar",
      call: () => removeAvatar(),
      method: "DELETE",
      path: "/api/v1/users/me/avatar",
      body: undefined,
      data: makeProfile(),
    },
    {
      name: "searchUsers",
      call: () => searchUsers("ann&a"),
      method: "GET",
      path: "/api/v1/users/search?q=ann%26a",
      body: undefined,
      data: [makeSearchResult()],
    },
  ])(
    "$name sends $method $path",
    async ({ call, method, path, body, data }) => {
      respondOnce(server, data);

      const response = await call();

      expect(response.data).toEqual(data);
      expect(lastRequest(server)).toEqual(
        expect.objectContaining({ method, uri: `${API}${path}`, body }),
      );
    },
  );

  it("rejects with the server error", async () => {
    respondOnce(server, { message: "Wrong password" }, 400);

    await expect(
      changePassword({ currentPassword: "bad", newPassword: "new12345" }),
    ).rejects.toMatchObject({
      response: { status: 400, data: { message: "Wrong password" } },
    });
  });

  it.each([
    {
      name: "changeEmail",
      call: () => changeEmail({ email: "new@example.com" }),
    },
    {
      name: "changePassword",
      call: () =>
        changePassword({
          currentPassword: "old12345",
          newPassword: "new12345",
        }),
    },
  ])("$name saves the new tokens before it resolves", async ({ call }) => {
    secureStoreValues.set("access_token", "old-access");
    secureStoreValues.set("refresh_token", "old-refresh");
    respondOnce(
      server,
      makeAuthResponse({
        access_token: "new-access",
        refresh_token: "new-refresh",
      }),
    );

    await call();

    expect(secureStoreValues.get("access_token")).toBe("new-access");
    expect(secureStoreValues.get("refresh_token")).toBe("new-refresh");
  });
});
