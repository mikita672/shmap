/**
 * Global test setup (runs after the test framework is installed, before each test file).
 * Only native libraries are mocked here, with the mocks their authors publish where one
 * exists. App modules are never mocked globally.
 */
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
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-keyboard-controller", () =>
  require("react-native-keyboard-controller/jest"),
);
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

beforeEach(() => {
  resetMapLibreMock();
  resetExpoNotificationsMock();
  resetSecureStoreMock();
  resetExpoFetchMock();
});
