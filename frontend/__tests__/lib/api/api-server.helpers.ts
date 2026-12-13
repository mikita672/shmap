/**
 * A fake API server for the thin lib/api/* wrappers: it replaces apiClient's adapter for
 * every test of the file, so requests run through the real axios instance and its
 * interceptors, and records what each request would have sent.
 */
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

import { apiClient } from "@/lib/api/client";

export type FakeServer = jest.Mock<
  Promise<AxiosResponse>,
  [InternalAxiosRequestConfig]
>;

export function reply(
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

/** Installs the fake adapter before each test; by default it answers 200 with no body. */
export function installFakeApiServer(): FakeServer {
  const server: FakeServer = jest.fn();
  let original: typeof apiClient.defaults.adapter;

  beforeEach(() => {
    original = apiClient.defaults.adapter;
    apiClient.defaults.adapter = server;
    server.mockImplementation(async (config) => reply(config, null));
  });

  afterEach(() => {
    apiClient.defaults.adapter = original;
  });

  return server;
}

/** Answers the next request with `data` (and `status`). */
export function respondOnce(
  server: FakeServer,
  data: unknown,
  status = 200,
): void {
  server.mockImplementationOnce(async (config) => reply(config, data, status));
}

export interface SentRequest {
  method: string;
  /** Full URL with base URL and serialized query parameters. */
  uri: string;
  body: unknown;
  timeout: number | undefined;
  contentType: unknown;
}

export function sentRequests(server: FakeServer): SentRequest[] {
  return server.mock.calls.map(([config]) => ({
    method: (config.method ?? "get").toUpperCase(),
    uri: apiClient.getUri(config),
    body:
      typeof config.data === "string" ? JSON.parse(config.data) : config.data,
    timeout: config.timeout,
    contentType: config.headers["Content-Type"],
  }));
}

export function lastRequest(server: FakeServer): SentRequest {
  const requests = sentRequests(server);
  if (requests.length === 0) {
    throw new Error("No request was sent");
  }
  return requests[requests.length - 1];
}
