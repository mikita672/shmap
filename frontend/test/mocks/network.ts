/**
 * Tests must never reach the network. Every axios instance the app creates inherits
 * `axios.defaults.adapter`, which test/setup.ts points at `rejectUnmockedRequest`, so an
 * API call a test forgot to mock fails at once with a clear message instead of hanging.
 *
 * To answer requests in a test, mock the API module (e.g. jest.mock("@/lib/api/chats"))
 * or give the instance an adapter: `apiClient.defaults.adapter = jest.fn(...)`. For
 * instances that are not exported (refreshClient in lib/api/client.ts, photonClient in
 * lib/api/geocoding.ts), set `axios.defaults.adapter` before the module is first required.
 */
import type { InternalAxiosRequestConfig } from "axios";

export function unmockedNetworkError(description: string): Error {
  return new Error(
    `Unmocked network request in a test: ${description}. ` +
      "Mock the API module or give the HTTP client a test adapter.",
  );
}

export function rejectUnmockedRequest(
  config: InternalAxiosRequestConfig,
): Promise<never> {
  const method = (config.method ?? "get").toUpperCase();
  return Promise.reject(
    unmockedNetworkError(
      `${method} ${config.baseURL ?? ""}${config.url ?? ""}`,
    ),
  );
}
