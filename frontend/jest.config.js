/**
 * Jest configuration for the Shmap mobile app (Expo SDK 58, React Native 0.88).
 *
 * Projects
 * - android: the main project. Every `*.test.ts(x)` file under `__tests__/` runs here,
 *   because Android is the platform the app ships and is tested on first.
 * - ios: only `*.ios.test.ts(x)` files. jest-expo compiles `process.env.EXPO_OS` and
 *   resolves `*.ios.tsx` files per platform, so iOS-only branches and files can only be
 *   reached from an iOS project.
 * - web: only `*.web.test.ts(x)` files, for the few `*.web.ts` files and
 *   `process.env.EXPO_OS === "web"` branches. React Native Testing Library does not
 *   support react-native-web, so these tests have limits (see test/README.md).
 * Coverage from all three projects is merged into one report.
 *
 * Conventions, shared mocks and helpers: test/README.md.
 */

const path = require("path");

// npm nests expo-modules-core inside expo/node_modules, where jest-expo's setup cannot
// find it. Point every import at that single copy so jest-expo's native-module mocks
// apply to the same instance the expo packages use.
const expoModulesCoreDir = path.dirname(
  require.resolve("expo-modules-core/package.json", {
    paths: [path.dirname(require.resolve("expo/package.json"))],
  }),
);

const transformIgnorePatterns = [
  // jest-expo's list, plus the ESM-only packages this app uses.
  "/node_modules/(?!(\\.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|@gorhom|@maplibre|@rn-primitives|nativewind|sonner-native|@tanstack|eventsource-parser))",
  "/node_modules/react-native-reanimated/plugin/",
  "/node_modules/@react-native/babel-preset/",
];

/**
 * jest-expo's babel-jest transform for one platform (same caller options as its preset),
 * plus a Jest-only plugin that lets app code use dynamic import() (see
 * test/babel-dynamic-import.js). The app's babel.config.js is not changed.
 */
function transformFor(platform) {
  return {
    "\\.[jt]sx?$": [
      "babel-jest",
      {
        caller: { name: "metro", bundler: "jest", platform },
        plugins: [require.resolve("./test/babel-dynamic-import")],
      },
    ],
  };
}

/** Options shared by every platform project. */
const shared = {
  setupFiles: ["<rootDir>/test/setup-env.ts"],
  setupFilesAfterEnv: [
    // Official mock of the Google Sign-In native module (the package exports map hides it).
    "<rootDir>/node_modules/@react-native-google-signin/google-signin/jest/build/jest/setup.js",
    "<rootDir>/test/setup.ts",
  ],
  // Reanimated 4: resolve its JS (web) implementation, and the Worklets one, instead of native files.
  resolver: "react-native-reanimated/jest/resolver",
  moduleNameMapper: {
    "\\.css$": "<rootDir>/test/mocks/style-mock.js",
    "^expo-modules-core$": expoModulesCoreDir,
    "^expo-modules-core/(.*)$": `${expoModulesCoreDir}/$1`,
  },
  transformIgnorePatterns,
  // Recorded calls are cleared, and spies / jest.replaceProperty restored, before each test.
  clearMocks: true,
  restoreMocks: true,
};

/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      ...shared,
      displayName: "android",
      preset: "jest-expo/android",
      transform: transformFor("android"),
      testMatch: ["<rootDir>/__tests__/**/*.test.[jt]s?(x)"],
      testPathIgnorePatterns: [
        "/node_modules/",
        "\\.(ios|web)\\.test\\.[jt]sx?$",
      ],
    },
    {
      ...shared,
      displayName: "ios",
      preset: "jest-expo/ios",
      transform: transformFor("ios"),
      testMatch: ["<rootDir>/__tests__/**/*.ios.test.[jt]s?(x)"],
    },
    {
      ...shared,
      displayName: "web",
      preset: "jest-expo/web",
      transform: transformFor("web"),
      setupFiles: [...shared.setupFiles, "<rootDir>/test/setup-web.ts"],
      testMatch: ["<rootDir>/__tests__/**/*.web.test.[jt]s?(x)"],
    },
  ],

  // Screen renders are slow when several test workers share the CPU.
  testTimeout: 15000,

  // Every first-party JS/TS file of the app, whether a test imports it or not.
  collectCoverageFrom: [
    "app/**/*.{js,jsx,ts,tsx}",
    "components/**/*.{js,jsx,ts,tsx}",
    "hooks/**/*.{js,jsx,ts,tsx}",
    "lib/**/*.{js,jsx,ts,tsx}",
    "providers/**/*.{js,jsx,ts,tsx}",
    "modules/*/src/**/*.{js,jsx,ts,tsx}",
    "!**/*.d.ts",
  ],
  coverageDirectory: "coverage",
  coverageReporters: ["text", "text-summary", "html", "lcov"],
  coverageThreshold: {
    global: {
      statements: 100,
      branches: 100,
      functions: 100,
      lines: 100,
    },
  },
};
