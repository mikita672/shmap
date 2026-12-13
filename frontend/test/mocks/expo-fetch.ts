/**
 * Jest mock for expo/fetch (native streaming fetch used by lib/api/events.ts and
 * lib/api/upload.ts). `fetch` rejects until a test gives it a result, e.g.
 * `jest.mocked(fetch).mockResolvedValueOnce(response)`.
 */
import { unmockedNetworkError } from "./network";

export const fetch = jest.fn();

export function resetExpoFetchMock(): void {
  fetch.mockImplementation(async (url: unknown) => {
    throw unmockedNetworkError(`fetch ${String(url)}`);
  });
}
