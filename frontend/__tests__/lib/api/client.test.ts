import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import * as SecureStore from "expo-secure-store";

import type * as ClientModule from "@/lib/api/client";
import {
  clearTokens,
  getAccessToken,
  saveTokens,
  saveTokensFrom,
} from "@/lib/api/session-tokens";
import { secureStoreValues } from "@/test/mocks/expo-secure-store";

type Server = jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;

/** What a request carried when it reached the server (axios reuses config objects on retry). */
interface SentRequest {
  method: string | undefined;
  baseURL: string | undefined;
  url: string | undefined;
  timeout: number | undefined;
  contentType: unknown;
  authorization: unknown;
  data: unknown;
}

const REFRESH_PATH = "/api/v1/auth/refresh-token";

/**
 * One fake server behind both axios instances of lib/api/client.ts. refreshClient is not
 * exported, and axios instances copy `axios.defaults.adapter` when they are created, so the
 * module is required after pointing the default adapter at this fake.
 */
const server: Server = jest.fn();
const sent: SentRequest[] = [];
let client: typeof ClientModule;

beforeAll(() => {
  const previous = axios.defaults.adapter;
  axios.defaults.adapter = (config) => {
    sent.push({
      method: config.method,
      baseURL: config.baseURL,
      url: config.url,
      timeout: config.timeout,
      contentType: config.headers["Content-Type"],
      authorization: config.headers.Authorization,
      data: config.data,
    });
    return server(config);
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after the fake adapter is set
  client = require("@/lib/api/client");
  axios.defaults.adapter = previous;
});

// Not imported from api-server.helpers: that module imports the client before beforeAll runs.
function reply(
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
): AxiosResponse {
  const response: AxiosResponse = {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
  if (status >= 400) {
    throw new AxiosError(
      `Request failed with status code ${status}`,
      status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response,
    );
  }
  return response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function requestsTo(path: string): SentRequest[] {
  return sent.filter((request) => request.url === path);
}

function authorizationOf(request: SentRequest): unknown {
  return request.authorization;
}

function storeTokens(access = "old-access", refresh = "old-refresh"): void {
  secureStoreValues.set("access_token", access);
  secureStoreValues.set("refresh_token", refresh);
}

/**
 * Answers like the backend: protected endpoints accept only `validAccess`, the refresh
 * endpoint answers with `refreshReply`.
 */
function serveApi({
  validAccess = "new-access",
  refreshReply = async (config: InternalAxiosRequestConfig) =>
    reply(config, { access_token: "new-access", refresh_token: "new-refresh" }),
}: {
  validAccess?: string;
  refreshReply?: (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;
} = {}): void {
  server.mockImplementation(async (config) => {
    if (config.url === REFRESH_PATH) {
      return refreshReply(config);
    }
    if (config.headers.Authorization === `Bearer ${validAccess}`) {
      return reply(config, { path: config.url });
    }
    return reply(config, { message: "Unauthorized" }, 401);
  });
}

const onSessionClear = jest.fn();

beforeEach(() => {
  sent.length = 0;
  server.mockImplementation(async (config) => reply(config, { ok: true }));
  client.setOnSessionClear(onSessionClear);
});

describe("session tokens", () => {
  it("saves both tokens under their SecureStore keys", async () => {
    await saveTokens({ access_token: "access", refresh_token: "refresh" });

    expect(secureStoreValues.get("access_token")).toBe("access");
    expect(secureStoreValues.get("refresh_token")).toBe("refresh");
  });

  it("getAccessToken reads the stored access token", async () => {
    await expect(getAccessToken()).resolves.toBeNull();

    secureStoreValues.set("access_token", "stored-access");

    await expect(getAccessToken()).resolves.toBe("stored-access");
  });
});

describe("apiClient requests", () => {
  it("go to the API base URL as JSON with a 15 s timeout", async () => {
    await client.apiClient.get("/api/v1/friends");

    expect(sent).toEqual([
      expect.objectContaining({
        method: "get",
        baseURL: "https://api.shmap.test",
        url: "/api/v1/friends",
        timeout: 15_000,
        contentType: "application/json",
      }),
    ]);
  });

  it("carry the stored access token as a Bearer header", async () => {
    storeTokens("stored-access");

    await client.apiClient.get("/api/v1/friends");

    expect(sent[0].authorization).toBe("Bearer stored-access");
  });

  it("carry no Authorization header without a stored access token", async () => {
    await client.apiClient.get("/api/v1/friends");

    expect(sent[0].authorization).toBeUndefined();
  });

  it("resolve with the server response", async () => {
    server.mockImplementationOnce(async (config) => reply(config, [{ id: 1 }]));

    const response = await client.apiClient.get("/api/v1/friends");

    expect(response.data).toEqual([{ id: 1 }]);
    expect(response.status).toBe(200);
  });
});

describe("apiClient errors without a token refresh", () => {
  it.each([400, 403, 404, 409, 500, 503])(
    "rejects a %i response as it is",
    async (status) => {
      storeTokens();
      server.mockImplementationOnce(async (config) =>
        reply(config, { status }, status),
      );

      await expect(
        client.apiClient.get("/api/v1/friends"),
      ).rejects.toMatchObject({
        response: { status, data: { status } },
      });
      expect(requestsTo(REFRESH_PATH)).toHaveLength(0);
      expect(server).toHaveBeenCalledTimes(1);
    },
  );

  it("rejects a network error (no response) as it is", async () => {
    storeTokens();
    server.mockImplementationOnce(async (config) => {
      throw new AxiosError(
        "timeout of 15000ms exceeded",
        AxiosError.ECONNABORTED,
        config,
      );
    });

    await expect(client.apiClient.get("/api/v1/friends")).rejects.toMatchObject(
      {
        code: AxiosError.ECONNABORTED,
      },
    );
    expect(requestsTo(REFRESH_PATH)).toHaveLength(0);
  });

  it("rejects an error that carries no request config as it is", async () => {
    storeTokens();
    const failure = new Error("adapter crashed");
    server.mockImplementationOnce(async () => {
      throw failure;
    });

    await expect(client.apiClient.get("/api/v1/friends")).rejects.toBe(failure);
    expect(requestsTo(REFRESH_PATH)).toHaveLength(0);
  });

  it.each([
    "/api/v1/auth/authenticate",
    "/api/v1/auth/register",
    "/api/v1/auth/verify-google",
    "/api/v1/auth/logout",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/verify-otp",
    "/api/v1/auth/reset-password",
  ])(
    "rejects a 401 from the auth endpoint %s without refreshing",
    async (path) => {
      storeTokens();
      serveApi();

      await expect(client.apiClient.post(path, {})).rejects.toMatchObject({
        response: { status: 401 },
      });
      expect(requestsTo(REFRESH_PATH)).toHaveLength(0);
      expect(secureStoreValues.get("access_token")).toBe("old-access");
      expect(onSessionClear).not.toHaveBeenCalled();
    },
  );
});

describe("apiClient token refresh after a 401", () => {
  it("refreshes the tokens with the refresh token and retries the request", async () => {
    storeTokens();
    serveApi();

    const response = await client.apiClient.get("/api/v1/friends");

    expect(response.data).toEqual({ path: "/api/v1/friends" });

    const [refresh] = requestsTo(REFRESH_PATH);
    expect(refresh.method).toBe("post");
    expect(refresh.baseURL).toBe("https://api.shmap.test");
    // refreshClient sends JSON, so the empty body is serialized as the JSON literal null.
    expect(refresh.data).toBe("null");
    expect(authorizationOf(refresh)).toBe("Bearer old-refresh");

    const attempts = requestsTo("/api/v1/friends");
    expect(attempts.map(authorizationOf)).toEqual([
      "Bearer old-access",
      "Bearer new-access",
    ]);

    expect(secureStoreValues.get("access_token")).toBe("new-access");
    expect(secureStoreValues.get("refresh_token")).toBe("new-refresh");
    expect(onSessionClear).not.toHaveBeenCalled();
  });

  it("retries the original method and body", async () => {
    storeTokens();
    serveApi();

    await client.apiClient.post("/api/v1/chats/7/messages", { text: "Hi" });

    const attempts = requestsTo("/api/v1/chats/7/messages");
    expect(attempts).toHaveLength(2);
    expect(attempts[1].method).toBe("post");
    expect(JSON.parse(attempts[1].data as string)).toEqual({ text: "Hi" });
  });

  it("shares one refresh between concurrent 401 responses", async () => {
    storeTokens();
    const refreshGate = deferred<void>();
    serveApi({
      refreshReply: async (config) => {
        await refreshGate.promise;
        return reply(config, {
          access_token: "new-access",
          refresh_token: "new-refresh",
        });
      },
    });

    const first = client.apiClient.get("/api/v1/friends");
    const second = client.apiClient.get("/api/v1/chats");

    // Both requests have failed with 401 and are waiting for the same refresh.
    await waitForCalls(() => sent.length === 3);
    expect(requestsTo(REFRESH_PATH)).toHaveLength(1);
    refreshGate.resolve();

    await expect(first).resolves.toMatchObject({
      data: { path: "/api/v1/friends" },
    });
    await expect(second).resolves.toMatchObject({
      data: { path: "/api/v1/chats" },
    });
    expect(requestsTo(REFRESH_PATH)).toHaveLength(1);
    expect(requestsTo("/api/v1/chats").map(authorizationOf)).toEqual([
      "Bearer old-access",
      "Bearer new-access",
    ]);
  });

  it("does not refresh twice when the retried request gets 401 again", async () => {
    storeTokens();
    // The refreshed token is not accepted either.
    serveApi({ validAccess: "never-valid" });

    await expect(client.apiClient.get("/api/v1/friends")).rejects.toMatchObject(
      {
        response: { status: 401 },
      },
    );
    expect(requestsTo(REFRESH_PATH)).toHaveLength(1);
    expect(requestsTo("/api/v1/friends")).toHaveLength(2);
    expect(onSessionClear).not.toHaveBeenCalled();
  });

  it.each([401, 403])(
    "signs out when the refresh token is rejected with %i",
    async (status) => {
      storeTokens();
      serveApi({ refreshReply: async (config) => reply(config, {}, status) });

      await expect(
        client.apiClient.get("/api/v1/friends"),
      ).rejects.toMatchObject({
        config: { url: REFRESH_PATH },
        response: { status },
      });
      expect(secureStoreValues.has("access_token")).toBe(false);
      expect(secureStoreValues.has("refresh_token")).toBe(false);
      expect(onSessionClear).toHaveBeenCalledTimes(1);
      // The original request is not retried.
      expect(requestsTo("/api/v1/friends")).toHaveLength(1);
    },
  );

  it.each([
    {
      reason: "a server error",
      refreshReply: async (config: InternalAxiosRequestConfig) =>
        reply(config, {}, 500),
      expected: { response: { status: 500 } },
    },
    {
      reason: "a network error",
      refreshReply: async (
        config: InternalAxiosRequestConfig,
      ): Promise<AxiosResponse> => {
        throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
      },
      expected: { code: AxiosError.ERR_NETWORK },
    },
  ])(
    "keeps the session when the refresh fails with $reason",
    async ({ refreshReply, expected }) => {
      storeTokens();
      serveApi({ refreshReply });

      await expect(
        client.apiClient.get("/api/v1/friends"),
      ).rejects.toMatchObject(expected);
      expect(secureStoreValues.get("access_token")).toBe("old-access");
      expect(secureStoreValues.get("refresh_token")).toBe("old-refresh");
      expect(onSessionClear).not.toHaveBeenCalled();
    },
  );

  it("keeps newer tokens that were saved before the old refresh is rejected", async () => {
    storeTokens();
    const answer = deferred<void>();
    serveApi({
      refreshReply: async (config) => {
        await answer.promise;
        return reply(config, { message: "Rejected" }, 401);
      },
    });

    const request = client.apiClient.get("/api/v1/friends");
    await waitForCalls(() => requestsTo(REFRESH_PATH).length === 1);
    await saveTokens({
      access_token: "new-access",
      refresh_token: "new-refresh",
    });
    answer.resolve();

    await expect(request).resolves.toMatchObject({ status: 200 });
    expect(secureStoreValues.get("access_token")).toBe("new-access");
    expect(secureStoreValues.get("refresh_token")).toBe("new-refresh");
    expect(onSessionClear).not.toHaveBeenCalled();
  });

  it("keeps newer tokens that are still being saved when the old refresh is rejected", async () => {
    storeTokens();
    const answer = deferred<void>();
    const refreshTokenWrite = deferred<void>();
    serveApi({
      refreshReply: async (config) => {
        await answer.promise;
        return reply(config, { message: "Rejected" }, 401);
      },
    });
    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementation(async (key, value) => {
        if (key === "refresh_token") await refreshTokenWrite.promise;
        secureStoreValues.set(key, value);
      });

    const request = client.apiClient.get("/api/v1/friends");
    await waitForCalls(() => requestsTo(REFRESH_PATH).length === 1);
    const save = saveTokens({
      access_token: "new-access",
      refresh_token: "new-refresh",
    });
    await waitForCalls(() =>
      jest
        .mocked(SecureStore.setItemAsync)
        .mock.calls.some(([key]) => key === "refresh_token"),
    );
    answer.resolve();
    await new Promise((resolve) =>
      jest.requireActual("timers").setImmediate(resolve),
    );
    refreshTokenWrite.resolve();
    await save;

    await expect(request).resolves.toMatchObject({ status: 200 });
    expect(secureStoreValues.get("access_token")).toBe("new-access");
    expect(secureStoreValues.get("refresh_token")).toBe("new-refresh");
    expect(onSessionClear).not.toHaveBeenCalled();
  });

  it("does not overwrite newer tokens with a refresh answer that arrives late", async () => {
    storeTokens();
    const answer = deferred<void>();
    serveApi({
      validAccess: "changed-access",
      refreshReply: async (config) => {
        await answer.promise;
        return reply(config, {
          access_token: "late-access",
          refresh_token: "late-refresh",
        });
      },
    });

    const request = client.apiClient.get("/api/v1/friends");
    await waitForCalls(() => requestsTo(REFRESH_PATH).length === 1);
    await saveTokens({
      access_token: "changed-access",
      refresh_token: "changed-refresh",
    });
    answer.resolve();

    await expect(request).resolves.toMatchObject({ status: 200 });
    expect(secureStoreValues.get("access_token")).toBe("changed-access");
    expect(secureStoreValues.get("refresh_token")).toBe("changed-refresh");
  });

  it("does not save a refresh answer that arrives after the user signed out", async () => {
    storeTokens();
    const answer = deferred<void>();
    serveApi({
      refreshReply: async (config) => {
        await answer.promise;
        return reply(config, {
          access_token: "late-access",
          refresh_token: "late-refresh",
        });
      },
    });

    const request = client.apiClient.get("/api/v1/friends");
    await waitForCalls(() => requestsTo(REFRESH_PATH).length === 1);
    await clearTokens();
    answer.resolve();

    await expect(request).rejects.toThrow(
      "Signed out during the token refresh",
    );
    expect(secureStoreValues.size).toBe(0);
    expect(onSessionClear).not.toHaveBeenCalled();
  });

  it("stays signed in when the refresh is rejected while an email or password change waits for its answer", async () => {
    storeTokens();
    const answer = deferred<{
      data: { access_token: string; refresh_token: string };
    }>();
    serveApi({
      validAccess: "changed-access",
      refreshReply: async (config) =>
        reply(config, { message: "Rejected" }, 401),
    });

    const change = saveTokensFrom(() => answer.promise);

    await expect(client.apiClient.get("/api/v1/friends")).rejects.toMatchObject(
      { response: { status: 401 } },
    );
    expect(secureStoreValues.get("refresh_token")).toBe("old-refresh");
    expect(onSessionClear).not.toHaveBeenCalled();

    answer.resolve({
      data: {
        access_token: "changed-access",
        refresh_token: "changed-refresh",
      },
    });
    await change;

    expect(secureStoreValues.get("refresh_token")).toBe("changed-refresh");
    await expect(
      client.apiClient.get("/api/v1/friends"),
    ).resolves.toMatchObject({ status: 200 });
  });

  it("signs out on the next request when the change fails and the session is over", async () => {
    storeTokens();
    const failure = deferred<never>();
    serveApi({
      refreshReply: async (config) =>
        reply(config, { message: "Rejected" }, 401),
    });

    const change = saveTokensFrom(() => failure.promise);
    await expect(client.apiClient.get("/api/v1/friends")).rejects.toThrow();
    expect(onSessionClear).not.toHaveBeenCalled();

    failure.reject(new Error("timeout"));
    await expect(change).rejects.toThrow("timeout");
    await expect(client.apiClient.get("/api/v1/friends")).rejects.toThrow();

    expect(secureStoreValues.size).toBe(0);
    expect(onSessionClear).toHaveBeenCalledTimes(1);
  });

  it("does not save the tokens of a change that is answered after the user signed out", async () => {
    storeTokens();
    const answer = deferred<{
      data: { access_token: string; refresh_token: string };
    }>();

    const change = saveTokensFrom(() => answer.promise);
    await clearTokens();
    answer.resolve({
      data: {
        access_token: "changed-access",
        refresh_token: "changed-refresh",
      },
    });
    await change;

    expect(secureStoreValues.size).toBe(0);
  });

  it("keeps the tokens of a newer sign-in when a change from the previous session is answered", async () => {
    storeTokens();
    const answer = deferred<{
      data: { access_token: string; refresh_token: string };
    }>();

    const change = saveTokensFrom(() => answer.promise);
    await clearTokens();
    await saveTokens({
      access_token: "other-access",
      refresh_token: "other-refresh",
    });
    answer.resolve({
      data: {
        access_token: "changed-access",
        refresh_token: "changed-refresh",
      },
    });
    await change;

    expect(secureStoreValues.get("access_token")).toBe("other-access");
    expect(secureStoreValues.get("refresh_token")).toBe("other-refresh");
  });

  it("recovers with the next refresh when only one of the new tokens could be saved", async () => {
    storeTokens();
    serveApi({
      validAccess: "latest-access",
      refreshReply: async (config) =>
        config.headers.Authorization === "Bearer new-refresh"
          ? reply(config, {
              access_token: "latest-access",
              refresh_token: "latest-refresh",
            })
          : reply(config, { message: "Revoked" }, 401),
    });
    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementationOnce(async (key, value) => {
        secureStoreValues.set(key, value);
      })
      .mockRejectedValueOnce(new Error("Keystore locked"));
    await expect(
      saveTokens({ access_token: "new-access", refresh_token: "new-refresh" }),
    ).rejects.toThrow("Keystore locked");

    await expect(
      client.apiClient.get("/api/v1/friends"),
    ).resolves.toMatchObject({ status: 200 });
    expect(secureStoreValues.get("access_token")).toBe("latest-access");
    expect(secureStoreValues.get("refresh_token")).toBe("latest-refresh");
    expect(onSessionClear).not.toHaveBeenCalled();
  });

  it("signs out without calling the server when no refresh token is stored", async () => {
    secureStoreValues.set("access_token", "old-access");
    serveApi();

    await expect(client.apiClient.get("/api/v1/friends")).rejects.toThrow(
      "No refresh token available",
    );
    expect(requestsTo(REFRESH_PATH)).toHaveLength(0);
    expect(secureStoreValues.has("access_token")).toBe(false);
    expect(onSessionClear).toHaveBeenCalledTimes(1);
  });

  it("rejects when the new tokens cannot be saved, without signing out", async () => {
    storeTokens();
    serveApi();
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Keystore locked"));

    await expect(client.apiClient.get("/api/v1/friends")).rejects.toThrow(
      "Keystore locked",
    );
    expect(onSessionClear).not.toHaveBeenCalled();
  });
});

describe("refreshAccessToken", () => {
  it("returns the new access token", async () => {
    storeTokens();
    serveApi();

    await expect(client.refreshAccessToken()).resolves.toBe("new-access");
  });

  it("returns the same promise to concurrent callers", async () => {
    storeTokens();
    serveApi();

    const first = client.refreshAccessToken();
    const second = client.refreshAccessToken();

    expect(second).toBe(first);
    await expect(first).resolves.toBe("new-access");
    expect(requestsTo(REFRESH_PATH)).toHaveLength(1);
  });

  it("starts a new refresh once the previous one has settled", async () => {
    storeTokens();
    serveApi();

    await client.refreshAccessToken();
    await client.refreshAccessToken();

    const refreshes = requestsTo(REFRESH_PATH);
    expect(refreshes.map(authorizationOf)).toEqual([
      "Bearer old-refresh",
      "Bearer new-refresh",
    ]);
  });

  it("starts a new refresh after a failed one", async () => {
    storeTokens();
    serveApi({ refreshReply: async (config) => reply(config, {}, 500) });
    await expect(client.refreshAccessToken()).rejects.toMatchObject({
      response: { status: 500 },
    });

    serveApi();

    await expect(client.refreshAccessToken()).resolves.toBe("new-access");
    expect(requestsTo(REFRESH_PATH)).toHaveLength(2);
  });

  it("only clears the tokens when no session-clear callback was registered", async () => {
    // A fresh copy of the module, on which setOnSessionClear was never called.
    let isolatedRefresh!: Promise<string>;
    let isolatedSecureStore!: typeof SecureStore;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module registry needs require
      isolatedSecureStore = require("expo-secure-store");
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module registry needs require
      const isolated: typeof ClientModule = require("@/lib/api/client");
      isolatedRefresh = isolated.refreshAccessToken();
    });

    await expect(isolatedRefresh).rejects.toThrow("No refresh token available");
    expect(isolatedSecureStore.deleteItemAsync).toHaveBeenCalledWith(
      "access_token",
    );
    expect(isolatedSecureStore.deleteItemAsync).toHaveBeenCalledWith(
      "refresh_token",
    );
    expect(onSessionClear).not.toHaveBeenCalled();
  });
});

/** Waits (on real microtasks, without timers) until `condition` holds. */
async function waitForCalls(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (condition()) return;
    await new Promise((resolve) =>
      jest.requireActual("timers").setImmediate(resolve),
    );
  }
  throw new Error("Condition was not met");
}
