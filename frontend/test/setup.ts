/**
 * Global test setup (runs after the test framework is installed, before each test file).
 * Only native libraries are mocked here, with the mocks their authors publish where one
 * exists. App modules are never mocked globally.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories are hoisted above the imports, so they load their mocks with require. */
import { timeoutManager } from "@tanstack/react-query";
import { configure } from "@testing-library/react-native";
import axios from "axios";
import "react-native-gesture-handler/jestSetup";

import { resetExpoFetchMock } from "./mocks/expo-fetch";
import { resetExpoNotificationsMock } from "./mocks/expo-notifications";
import { resetMapLibreMock } from "./mocks/maplibre";
import { resetSecureStoreMock } from "./mocks/expo-secure-store";
import { rejectUnmockedRequest, unmockedNetworkError } from "./mocks/network";

// Reanimated 4: official Jest helpers (fake animation frames, getAnimatedStyle, ...).
require("react-native-reanimated").setUpTests();

// Official mocks published by the libraries.
jest.mock("react-native-worklets", () =>
  require("react-native-worklets/src/mock"),
);
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-keyboard-controller", () => ({
  ...require("react-native-keyboard-controller/jest"),
  ...require("./mocks/keyboard-controller"),
}));
jest.mock("@gorhom/bottom-sheet", () => require("@gorhom/bottom-sheet/mock"));

// Local mocks for native libraries that ship none (see test/mocks/*).
jest.mock("@maplibre/maplibre-react-native", () => require("./mocks/maplibre"));
jest.mock("expo-notifications", () => require("./mocks/expo-notifications"));
jest.mock("expo-secure-store", () => require("./mocks/expo-secure-store"));
jest.mock("expo-haptics", () => require("./mocks/expo-haptics"));
jest.mock("expo/fetch", () => require("./mocks/expo-fetch"));
jest.mock("@react-native-community/datetimepicker", () =>
  require("./mocks/datetimepicker"),
);
jest.mock("sonner-native", () => require("./mocks/sonner-native"));

// No real network in tests (see test/mocks/network.ts).
axios.defaults.adapter = rejectUnmockedRequest;
globalThis.fetch = jest.fn(async (input: unknown) => {
  throw unmockedNetworkError(`fetch ${String(input)}`);
}) as typeof fetch;

// Parallel runs on a loaded machine are slower than a developer laptop.
configure({ asyncUtilTimeout: 3000 });

// React Query schedules its garbage-collection, retry and refetch timers through
// timeoutManager. Hooks that set their own gcTime (30 min static maps, 24 h message sends)
// leave those timers pending after their components unmount, and pending real timers keep
// the Jest worker alive ("A worker process has failed to exit gracefully"). Track every
// React Query timer and clear the ones still pending when the test file ends. Timers are
// still created with the global functions at call time, so fake timers keep working.
type QueryTimer = { clear: (id: never) => void };
const pendingQueryTimers = new Map<unknown, QueryTimer>();

function trackQueryTimer<T>(id: T, clear: (id: T) => void): T {
  pendingQueryTimers.set(id, { clear: clear as (id: never) => void });
  return id;
}

function clearQueryTimer<T>(id: T, fallback: (id: T) => void) {
  const timer = pendingQueryTimers.get(id);
  pendingQueryTimers.delete(id);
  (timer?.clear ?? fallback)(id as never);
}

timeoutManager.setTimeoutProvider({
  setTimeout: (callback, delay) => {
    const clear = globalThis.clearTimeout;
    const id: ReturnType<typeof setTimeout> = globalThis.setTimeout(() => {
      pendingQueryTimers.delete(id);
      callback();
    }, delay);
    return trackQueryTimer(id, clear);
  },
  clearTimeout: (id) => clearQueryTimer(id, globalThis.clearTimeout),
  setInterval: (callback, delay) =>
    trackQueryTimer(
      globalThis.setInterval(callback, delay),
      globalThis.clearInterval,
    ),
  clearInterval: (id) => clearQueryTimer(id, globalThis.clearInterval),
});

afterAll(() => {
  for (const [id, timer] of pendingQueryTimers) timer.clear(id as never);
  pendingQueryTimers.clear();
});

beforeEach(() => {
  resetMapLibreMock();
  resetExpoNotificationsMock();
  resetSecureStoreMock();
  resetExpoFetchMock();
});
