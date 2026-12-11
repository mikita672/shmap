import type * as ConfigModule from "@/lib/config";

function loadConfig(): typeof ConfigModule {
  let config!: typeof ConfigModule;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module registry needs require
    config = require("@/lib/config");
  });
  return config;
}

describe("API_BASE_URL", () => {
  const original = process.env.EXPO_PUBLIC_API_URL;

  afterEach(() => {
    process.env.EXPO_PUBLIC_API_URL = original;
  });

  it("is read from EXPO_PUBLIC_API_URL", () => {
    process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";

    expect(loadConfig().API_BASE_URL).toBe("https://api.example.test");
  });

  it("throws at import time when EXPO_PUBLIC_API_URL is missing", () => {
    delete process.env.EXPO_PUBLIC_API_URL;

    expect(loadConfig).toThrow(
      "EXPO_PUBLIC_API_URL environment variable is missing.",
    );
  });

  it("throws at import time when EXPO_PUBLIC_API_URL is empty", () => {
    process.env.EXPO_PUBLIC_API_URL = "";

    expect(loadConfig).toThrow(
      "EXPO_PUBLIC_API_URL environment variable is missing.",
    );
  });
});
