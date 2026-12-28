# Tests

Unit and component tests for the Shmap app, run by Jest with the `jest-expo` preset and
React Native Testing Library (RNTL) v14.

```sh
npm test                      # all projects
npm run test:coverage         # with coverage (text, HTML in coverage/, lcov)
npx jest __tests__/lib        # one folder
npx jest path/to/file.test.tsx --selectProjects android
```

`--selectProjects` takes a list, so put it after the test paths.

## Layout

- `__tests__/` mirrors the source tree: `components/chats/chat-row.tsx` is tested in
  `__tests__/components/chats/chat-row.test.tsx`. Tests cannot live in `app/`, because
  Expo Router treats every file there as a route. For route files, the folder names drop
  the brackets and parentheses: `app/(tabs)/friends/index.tsx` →
  `__tests__/app/tabs/friends/index.test.tsx`, `app/chat/[chatId]/info.tsx` →
  `__tests__/app/chat/chatId/info.test.tsx`.
- `test/` holds the shared setup, mocks, fixtures and helpers described below.

## Projects (jest.config.js)

| Project   | Files                   | Why                                                           |
| --------- | ----------------------- | ------------------------------------------------------------- |
| `android` | every `*.test.ts(x)`    | the main run; Android is the platform the app ships first     |
| `ios`     | only `*.ios.test.ts(x)` | iOS-only branches and `*.ios.tsx` files                       |
| `web`     | only `*.web.test.ts(x)` | `*.web.ts` files and `process.env.EXPO_OS === "web"` branches |

jest-expo compiles `process.env.EXPO_OS` to the project's platform, so a branch on it can
only be reached from the matching project. `Platform.OS` is read at runtime: switch it in
a test with `jest.replaceProperty(Platform, "OS", "ios")` instead of writing an iOS test file.

**Web project limits.** RNTL does not support react-native-web: its queries and
`fireEvent` call native modules, and react-native-web's `Pressable` needs a DOM. In
`*.web.test.tsx` files, render only trees without text, replace react-native-web's
Pressable with a host element, and call handlers through props:

```tsx
jest.mock("react-native-web/dist/exports/Pressable", () => {
  const React = jest.requireActual("react");
  return {
    __esModule: true,
    default: (props: object) => React.createElement("Pressable", props),
  };
});

const view = await renderWithProviders(<Thing />);
const [button] = view.root!.queryAll((node) => node.props.testID === "tab");
await act(() => button.props.onPress());
```

`view.root` is the top host element; `queryAll` searches only below it.

**Dynamic `import()`.** Jest runs files as CommonJS and rejects `import()` unless Node runs
with `--experimental-vm-modules`. Each project's transform adds a Jest-only Babel plugin
(`test/babel-dynamic-import.js`) that turns `import("x")` in app files into
`Promise.resolve().then(() => require("x"))`, as Metro does, so `jest.mock("x")` applies
(e.g. `components/place-actions.tsx` loads expo-clipboard this way). The app's
`babel.config.js` is unchanged. In test files themselves, use `require` inside
`jest.isolateModules` instead of `await import(...)`.

## Global mocks (test/setup.ts)

Only native libraries are mocked globally. App modules never are.

| Module                                    | Mock                                                     |
| ----------------------------------------- | -------------------------------------------------------- |
| react-native-reanimated                   | real library + `setUpTests()`                            |
| react-native-worklets                     | the library's `src/mock`                                 |
| react-native-gesture-handler              | `react-native-gesture-handler/jestSetup`                 |
| react-native-safe-area-context            | the library's `jest/mock` (zero insets, 320×640 frame)   |
| @react-native-async-storage/async-storage | the library's in-memory mock                             |
| react-native-keyboard-controller          | the library's `jest` mock                                |
| @gorhom/bottom-sheet                      | the library's `mock` (renders children)                  |
| @react-native-google-signin/google-signin | the library's native-module mock (JS API stays real)     |
| @maplibre/maplibre-react-native           | `test/mocks/maplibre.tsx`                                |
| expo-notifications                        | `test/mocks/expo-notifications.ts`                       |
| expo-secure-store                         | `test/mocks/expo-secure-store.ts` (in-memory)            |
| expo-haptics                              | `test/mocks/expo-haptics.ts`                             |
| expo/fetch                                | `test/mocks/expo-fetch.ts` (rejects until given a value) |
| @react-native-community/datetimepicker    | `test/mocks/datetimepicker.tsx`                          |
| sonner-native                             | `test/mocks/sonner-native.tsx` (`toast.*` are jest.fn)   |

Other Expo modules (expo-clipboard, expo-image-picker, expo-camera, expo-crypto, ...) load
with jest-expo's native-module stubs. Mock them per file when a test needs to control them,
e.g. `jest.mock("expo-clipboard")`.

Each mock with state has a reset function that `test/setup.ts` calls before every test.
`clearMocks` clears recorded calls and `restoreMocks` undoes `jest.spyOn` and
`jest.replaceProperty` before every test. Implementations you set with `mockReturnValue` /
`mockImplementation` stay for the rest of the file, so set them in `beforeEach` or use the
`...Once` variants. Calls made while a module is first imported (e.g. `LogManager.onLog`
at the top of `app/_layout.tsx`) are cleared before the first test runs: import such modules
inside the test with `jest.isolateModules`, or record the call in `beforeAll`.

React Query's own timers (garbage collection, retries, refetch intervals) go through a
tracking provider in `test/setup.ts`, and the ones still pending are cleared when each test
file ends. Hooks that set their own `gcTime` (static maps 30 min, sends 24 h) would
otherwise keep the Jest worker alive.

**No network.** Every axios instance inherits an adapter that rejects with
"Unmocked network request in a test", and `fetch` / `expo/fetch` reject the same way.
Mock the API module (`jest.mock("@/lib/api/chats")`) or give the client an adapter
(`apiClient.defaults.adapter = jest.fn(...)`). For axios instances a module does not export,
set `axios.defaults.adapter` before that module is first required.

## Helpers

- `test/utils.tsx`
  - `renderWithProviders(ui, { queryClient?, isDark?, theme?, auth?, gestureRoot? })` and
    `renderHookWithProviders(hook, ...)` wrap in React Query, `ThemeContext` and
    `AuthContext`. They return RNTL's result plus `queryClient`, `theme` and `auth`
    (the context values, with `jest.fn()` actions). Pass `gestureRoot: true` for components
    with a `GestureDetector`: Gesture Handler throws outside of `GestureHandlerRootView`.
  - `createTestQueryClient()`: no retries, no garbage collection.
  - `getAnimatedStyle(element)`: Reanimated's helper with a usable TypeScript type.
  - `flushPromises()`.
- `test/fixtures.ts`: `makeUser`, `makeProfile`, `makeFriend`, `makeChat`, `makeRoute`,
  `makeTextMessage`, ... for every main API type, plus `axiosResponse(data)`,
  `axiosError(status, data)` and `networkError()`.
- `test/mocks/expo-router.tsx`: opt-in mock for screens and hooks that navigate.
  `jest.mock("expo-router", () => require("@/test/mocks/expo-router"))`, then assert on
  `router.push` etc. and set params with `jest.mocked(useLocalSearchParams).mockReturnValue(...)`.
- `test/router.ts`: `renderRouter` for layouts, guards and redirects with the real
  expo-router. Use it instead of `expo-router/testing-library` (see the file for why).
  `const view = await renderRouter(...); expect(view).toHavePathname("/login")`.
  It switches the test to fake timers. Write a layout with settings the way a route file
  exports it: `{ default: Layout, unstable_settings: { anchor: "index" } }`.

## RNTL v14

`render`, `rerender`, `unmount`, `renderHook`, `act` and `fireEvent` are async: always
`await` them. Prefer `screen.getByRole` / `getByText` / `getByLabelText` and
`userEvent.setup()` (with `jest.useFakeTimers()`) for presses and typing. Assert with the
built-in matchers (`toBeOnTheScreen`, `toHaveTextContent`, `toBeDisabled`, ...).

`fireEvent.press` awaits the promise the handler returns. To act while a handler is still
running, don't await that press until the test has released it (e.g. with a deferred
promise the mocked API resolves later).

## Gotchas

- React Query re-renders a hook only for result fields that were read. Read
  `result.current.data` (etc.) before triggering the change you `waitFor`.
- `createTestQueryClient()` turns retries off, but a hook with its own `retry` function
  still retries with the default delay (1 s, 2 s). Use fake timers or set
  `retryDelay: 0` with `queryClient.setDefaultOptions` / `setQueryDefaults`.
- React Query delivers observer updates in a zero-delay `setTimeout`. If a test ends right
  after a mutation, that update can land outside `act` ("not wrapped in act"): let it run
  with `await act(() => new Promise((r) => setTimeout(r, 0)))`, or call
  `notifyManager.setScheduler(queueMicrotask)` in the file.
- Jest's fake timers also fake `queueMicrotask`; pass `doNotFake: ["queueMicrotask"]` when
  the code under test relies on real microtask ordering.
- The AsyncStorage mock keeps its data between tests: call `AsyncStorage.clear()` in
  `beforeEach` where a test depends on an empty store.
- `process.env` is captured by `expo/virtual/env`: change keys in place
  (`process.env.X = "..."`, restore in `afterEach`), never reassign `process.env`.
- nativewind's `setColorScheme` throws in Jest; use `colorScheme.set("dark")` from
  `nativewind` instead.
- `AppState.currentState` is a `jest.fn` in the React Native preset (replace it with
  `Object.defineProperty`); `Constants.expoConfig` is a getter (mock `expo-constants` in the
  file).
- `jest.replaceProperty(globalThis, "__DEV__", false)` reaches production-only branches.
- Node types are not part of the typecheck: no `node:fs` or `__dirname` in tests.
- A branch that no input allowed by the types and real callers can reach is left
  uncovered and documented. Don't cast impossible values just to reach it.
