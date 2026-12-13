import { AxiosError, AxiosHeaders } from "axios";

import { AuthErrorCode } from "@/lib/types/api";
import {
  extractApiError,
  getErrorMessage,
  getFieldErrorMessage,
  isErrorCode,
} from "@/lib/utils/error";
import { axiosError, networkError } from "@/test/fixtures";

const NETWORK_MESSAGE =
  "Unable to connect to the server. Please check your internet connection.";

/** An AxiosError with a response but an empty error message. */
function silentAxiosError(status: number, data: unknown) {
  const error = axiosError(status, data);
  error.message = "";
  return error;
}

describe("extractApiError", () => {
  it.each([null, undefined, 0, ""])("returns null for %j", (error) => {
    expect(extractApiError(error)).toBeNull();
  });

  it.each([
    AxiosError.ERR_NETWORK,
    AxiosError.ECONNABORTED,
    AxiosError.ETIMEDOUT,
  ])("reports %s without a response as a network error", (code) => {
    expect(extractApiError(networkError(code))).toEqual({
      status: 0,
      code: "NETWORK_ERROR",
      message: NETWORK_MESSAGE,
      error: NETWORK_MESSAGE,
    });
  });

  it("reads the backend error body", () => {
    const error = axiosError(400, {
      timestamp: "2026-01-15T10:00:00Z",
      status: 400,
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      error: "Bad Request",
      path: "/api/v1/users/me",
      fieldErrors: { username: "Username is taken" },
    });

    expect(extractApiError(error)).toEqual({
      timestamp: "2026-01-15T10:00:00Z",
      status: 400,
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      error: "Bad Request",
      path: "/api/v1/users/me",
      fieldErrors: { username: "Username is taken" },
    });
  });

  it("prefers the status in the body over the HTTP status", () => {
    expect(
      extractApiError(axiosError(400, { status: 422, code: "X" }))?.status,
    ).toBe(422);
  });

  it("uses the HTTP status when the body has none", () => {
    expect(
      extractApiError(axiosError(403, { status: "403", code: "X" }))?.status,
    ).toBe(403);
  });

  it.each([
    [401, AuthErrorCode.INVALID_CREDENTIALS],
    [409, AuthErrorCode.EMAIL_ALREADY_EXISTS],
    [400, "API_ERROR"],
    [500, "API_ERROR"],
  ])("guesses the code for a %i body without one: %s", (status, code) => {
    expect(extractApiError(axiosError(status, { message: "Nope" }))?.code).toBe(
      code,
    );
  });

  it("guesses the code from the body status over the HTTP status", () => {
    expect(extractApiError(axiosError(400, { status: 401 }))?.code).toBe(
      AuthErrorCode.INVALID_CREDENTIALS,
    );
  });

  it.each([
    [
      "the message",
      { message: "Route is full", error: "Conflict" },
      "Route is full",
    ],
    [
      "the error when the message is empty",
      { message: "", error: "Conflict" },
      "Conflict",
    ],
    [
      "the error when the message is not text",
      { message: 5, error: "Conflict" },
      "Conflict",
    ],
    [
      "the Axios message without message and error",
      { error: "" },
      "Request failed with status code 409",
    ],
  ])("uses %s as the message", (_, data, message) => {
    expect(extractApiError(axiosError(409, data))?.message).toBe(message);
  });

  it("falls back to a generic message when even Axios has none", () => {
    expect(extractApiError(silentAxiosError(500, {}))?.message).toBe(
      "Request failed",
    );
  });

  it("uses the message as the error when the body's error is not text", () => {
    expect(
      extractApiError(axiosError(400, { message: "Bad", error: 12 }))?.error,
    ).toBe("Bad");
  });

  it("keeps only known text field errors", () => {
    const error = axiosError(400, {
      fieldErrors: {
        email: "Email is taken",
        password: "Too short",
        newPassword: "Too weak",
        currentPassword: "Wrong",
        otp: "Wrong code",
        firstname: "Required",
        lastname: "Required",
        firstName: "Required",
        lastName: "Required",
        username: "Taken",
        bio: "Too long",
        avatar: "Too big",
        key: "Unknown key",
        role: "admin",
        bioLength: 161,
      },
    });

    expect(extractApiError(error)?.fieldErrors).toEqual({
      email: "Email is taken",
      password: "Too short",
      newPassword: "Too weak",
      currentPassword: "Wrong",
      otp: "Wrong code",
      firstname: "Required",
      lastname: "Required",
      firstName: "Required",
      lastName: "Required",
      username: "Taken",
      bio: "Too long",
      avatar: "Too big",
      key: "Unknown key",
    });
  });

  it.each([
    ["no field errors", {}],
    ["only unknown field errors", { fieldErrors: { role: "admin" } }],
    ["field errors that are not text", { fieldErrors: { email: ["Taken"] } }],
    ["field errors that are not an object", { fieldErrors: "email" }],
    ["null field errors", { fieldErrors: null }],
  ])("leaves out the field errors for %s", (_, data) => {
    expect(extractApiError(axiosError(400, data))?.fieldErrors).toBeUndefined();
  });

  it("reads a plain text body", () => {
    expect(extractApiError(axiosError(502, "  Bad Gateway \n"))).toEqual({
      status: 502,
      code: "SERVER_ERROR",
      message: "Bad Gateway",
      error: "Bad Gateway",
    });
  });

  it.each([
    ["an empty body", ""],
    ["a blank text body", "   "],
    ["a null body", null],
  ])("uses the Axios message for %s", (_, data) => {
    expect(extractApiError(axiosError(503, data))).toEqual({
      status: 503,
      code: "SERVER_ERROR",
      message: "Request failed with status code 503",
      error: "Request failed with status code 503",
    });
  });

  it("uses a generic server message when the Axios message is empty", () => {
    expect(extractApiError(silentAxiosError(500, ""))).toEqual({
      status: 500,
      code: "SERVER_ERROR",
      message: "An unexpected server error occurred",
      error: "An unexpected server error occurred",
    });
  });

  it("reports a plain Error as a client error", () => {
    expect(extractApiError(new TypeError("x is undefined"))).toEqual({
      status: 500,
      code: "CLIENT_ERROR",
      message: "x is undefined",
      error: "x is undefined",
    });
  });

  it.each([
    ["a string", "Something broke", "Something broke"],
    ["a number", 42, "42"],
    ["an object", { reason: "x" }, "[object Object]"],
  ])("reports %s as an unknown error", (_, error, message) => {
    expect(extractApiError(error)).toEqual({
      status: 500,
      code: "UNKNOWN_ERROR",
      message,
      error: message,
    });
  });

  it("treats an AxiosError built by hand without a response as a network error", () => {
    const error = new AxiosError("timeout", "ECONNABORTED", {
      headers: new AxiosHeaders(),
    });
    expect(extractApiError(error)?.code).toBe("NETWORK_ERROR");
  });
});

describe("getErrorMessage", () => {
  it("returns the API message", () => {
    expect(
      getErrorMessage(axiosError(409, { message: "Username is taken" })),
    ).toBe("Username is taken");
  });

  it("returns the network message when offline", () => {
    expect(getErrorMessage(networkError())).toBe(NETWORK_MESSAGE);
  });

  it("returns the default fallback without an error", () => {
    expect(getErrorMessage(null)).toBe("An unexpected error occurred");
  });

  it("returns the given fallback when there is no message", () => {
    expect(getErrorMessage(undefined, "Couldn't save")).toBe("Couldn't save");
    expect(getErrorMessage(new Error(""), "Couldn't save")).toBe(
      "Couldn't save",
    );
  });
});

describe("getFieldErrorMessage", () => {
  const error = axiosError(400, { fieldErrors: { email: "Email is taken" } });

  it("returns the message for a field", () => {
    expect(getFieldErrorMessage(error, "email")).toBe("Email is taken");
  });

  it("returns undefined for another field", () => {
    expect(getFieldErrorMessage(error, "username")).toBeUndefined();
  });

  it("returns undefined without field errors or an error", () => {
    expect(getFieldErrorMessage(axiosError(500), "email")).toBeUndefined();
    expect(getFieldErrorMessage(null, "email")).toBeUndefined();
  });
});

describe("isErrorCode", () => {
  it("matches the code of the API error", () => {
    const error = axiosError(403, { code: AuthErrorCode.NOT_FRIENDS });

    expect(isErrorCode(error, AuthErrorCode.NOT_FRIENDS)).toBe(true);
    expect(isErrorCode(error, AuthErrorCode.PRIVATE_ACCOUNT)).toBe(false);
  });

  it("matches the codes the helper assigns itself", () => {
    expect(isErrorCode(networkError(), "NETWORK_ERROR")).toBe(true);
    expect(isErrorCode(new Error("x"), "CLIENT_ERROR")).toBe(true);
  });

  it("is false without an error", () => {
    expect(isErrorCode(null, "NETWORK_ERROR")).toBe(false);
  });
});
