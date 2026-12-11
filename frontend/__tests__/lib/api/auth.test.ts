import {
  forgotPassword,
  loginUser,
  logoutUser,
  registerUser,
  resetPassword,
  verifyGoogleToken,
  verifyOtp,
} from "@/lib/api/auth";
import { makeAuthResponse } from "@/test/fixtures";

import {
  lastRequest,
  respondOnce,
  installFakeApiServer,
} from "./api-server.helpers";

const API = "https://api.shmap.test";
const server = installFakeApiServer();

const registration = {
  firstname: "Jan",
  lastname: "Kowalski",
  username: "jan",
  email: "jan@example.com",
  password: "secret123",
};

describe("auth API", () => {
  it.each([
    {
      name: "loginUser",
      call: () =>
        loginUser({ email: "jan@example.com", password: "secret123" }),
      path: "/api/v1/auth/authenticate",
      body: { email: "jan@example.com", password: "secret123" },
    },
    {
      name: "registerUser",
      call: () => registerUser(registration),
      path: "/api/v1/auth/register",
      body: registration,
    },
    {
      name: "verifyGoogleToken",
      call: () => verifyGoogleToken("google-id-token"),
      path: "/api/v1/auth/verify-google",
      body: { idToken: "google-id-token" },
    },
    {
      name: "forgotPassword",
      call: () => forgotPassword({ email: "jan@example.com" }),
      path: "/api/v1/auth/forgot-password",
      body: { email: "jan@example.com" },
    },
    {
      name: "verifyOtp",
      call: () => verifyOtp({ email: "jan@example.com", otp: "123456" }),
      path: "/api/v1/auth/verify-otp",
      body: { email: "jan@example.com", otp: "123456" },
    },
    {
      name: "resetPassword",
      call: () =>
        resetPassword({
          email: "jan@example.com",
          otp: "123456",
          newPassword: "newSecret1",
        }),
      path: "/api/v1/auth/reset-password",
      body: {
        email: "jan@example.com",
        otp: "123456",
        newPassword: "newSecret1",
      },
    },
  ])(
    "$name posts the request body to $path and returns the reply",
    async ({ call, path, body }) => {
      const data = makeAuthResponse();
      respondOnce(server, data);

      const response = await call();

      expect(response.data).toEqual(data);
      expect(lastRequest(server)).toMatchObject({
        method: "POST",
        uri: `${API}${path}`,
        body,
      });
    },
  );

  it("logoutUser posts to the logout endpoint without a body", async () => {
    await logoutUser();

    expect(lastRequest(server)).toMatchObject({
      method: "POST",
      uri: `${API}/api/v1/auth/logout`,
      body: undefined,
    });
  });

  it("rejects with the server error, e.g. wrong credentials", async () => {
    respondOnce(server, { message: "Bad credentials" }, 401);

    await expect(
      loginUser({ email: "jan@example.com", password: "wrong" }),
    ).rejects.toMatchObject({
      response: { status: 401, data: { message: "Bad credentials" } },
    });
    // Auth endpoints never trigger a token refresh: only the login request was sent.
    expect(server).toHaveBeenCalledTimes(1);
  });
});
