import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
  type ThemePreference,
} from "@/providers/ThemeProvider";

/**
 * nativewind's colour scheme is a process-wide observable fed by the native Appearance
 * module. This fake keeps the same contract per provider: `colorScheme` follows the
 * system scheme until setColorScheme picks "light" or "dark", and "system" follows the
 * system again. `mockSetColorScheme` records what the provider asked for.
 */
const mockSetColorScheme = jest.fn();
let mockSystemScheme: "light" | "dark" | undefined = "light";
jest.mock("nativewind", () => {
  const { useState } = jest.requireActual<typeof import("react")>("react");
  return {
    useColorScheme() {
      const [choice, setChoice] = useState<"light" | "dark" | "system">(
        "system",
      );
      return {
        colorScheme: choice === "system" ? mockSystemScheme : choice,
        setColorScheme(value: "light" | "dark" | "system") {
          mockSetColorScheme(value);
          setChoice(value);
        },
        toggleColorScheme: jest.fn(),
      };
    },
  };
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function renderTheme() {
  const view = await renderHook(useTheme, { wrapper: ThemeProvider });
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  return view;
}

beforeEach(async () => {
  mockSystemScheme = "light";
  await AsyncStorage.clear();
});

describe("ThemeProvider without a saved preference", () => {
  it("follows a light system scheme", async () => {
    const { result } = await renderTheme();

    expect(result.current).toMatchObject({
      themePreference: "auto",
      colorScheme: "light",
      isDark: false,
      isLoading: false,
    });
    expect(mockSetColorScheme).not.toHaveBeenCalled();
  });

  it("follows a dark system scheme", async () => {
    mockSystemScheme = "dark";

    const { result } = await renderTheme();

    expect(result.current).toMatchObject({
      themePreference: "auto",
      colorScheme: "dark",
      isDark: true,
    });
  });

  it("uses light when the system scheme is unknown", async () => {
    mockSystemScheme = undefined;

    const { result } = await renderTheme();

    expect(result.current).toMatchObject({
      colorScheme: "light",
      isDark: false,
    });
  });

  it("is loading until the saved preference has been read", async () => {
    const read = deferred<string | null>();
    jest
      .mocked(AsyncStorage.getItem)
      .mockImplementationOnce(() => read.promise);

    const { result } = await renderHook(useTheme, { wrapper: ThemeProvider });

    expect(result.current.isLoading).toBe(true);
    expect(AsyncStorage.getItem).toHaveBeenCalledWith(
      "@shmap:theme-preference",
    );

    await act(async () => read.resolve(null));

    expect(result.current.isLoading).toBe(false);
  });
});

describe("ThemeProvider with a saved preference", () => {
  it.each([
    { stored: "dark", system: "light", scheme: "dark", nativewind: "dark" },
    { stored: "light", system: "dark", scheme: "light", nativewind: "light" },
    { stored: "auto", system: "dark", scheme: "dark", nativewind: "system" },
  ] as const)(
    "applies $stored over a $system system scheme",
    async ({ stored, system, scheme, nativewind }) => {
      mockSystemScheme = system;
      await AsyncStorage.setItem(THEME_STORAGE_KEY, stored);

      const { result } = await renderTheme();

      expect(result.current).toMatchObject({
        themePreference: stored,
        colorScheme: scheme,
        isDark: scheme === "dark",
      });
      expect(mockSetColorScheme).toHaveBeenCalledWith(nativewind);
    },
  );

  it.each(["", "blue", "DARK", "system"])(
    "ignores the invalid saved value %j",
    async (stored) => {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, stored);

      const { result } = await renderTheme();

      expect(result.current.themePreference).toBe("auto");
      expect(mockSetColorScheme).not.toHaveBeenCalled();
    },
  );

  it("falls back to the system scheme and warns when storage cannot be read", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("disk I/O error");
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(failure);
    mockSystemScheme = "dark";

    const { result } = await renderTheme();

    expect(result.current).toMatchObject({
      themePreference: "auto",
      isDark: true,
    });
    expect(warn).toHaveBeenCalledWith(
      "Failed to load theme preference from storage",
      failure,
    );
  });

  it("keeps a choice the user made while the saved preference was loading", async () => {
    const read = deferred<string | null>();
    jest
      .mocked(AsyncStorage.getItem)
      .mockImplementationOnce(() => read.promise);
    const { result } = await renderHook(useTheme, { wrapper: ThemeProvider });

    await act(() => result.current.setThemePreference("dark"));
    await act(async () => read.resolve("light"));

    expect(result.current).toMatchObject({
      themePreference: "dark",
      isDark: true,
      isLoading: false,
    });
    expect(mockSetColorScheme.mock.calls).toEqual([["dark"]]);
  });

  it("does not apply a preference that loads after unmounting", async () => {
    const read = deferred<string | null>();
    jest
      .mocked(AsyncStorage.getItem)
      .mockImplementationOnce(() => read.promise);
    const error = jest.spyOn(console, "error");
    const { unmount } = await renderHook(useTheme, { wrapper: ThemeProvider });

    await unmount();
    await act(async () => read.resolve("dark"));

    expect(mockSetColorScheme).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("setThemePreference", () => {
  it.each([
    { preference: "dark", system: "light", scheme: "dark", nativewind: "dark" },
    {
      preference: "light",
      system: "dark",
      scheme: "light",
      nativewind: "light",
    },
    {
      preference: "auto",
      system: "dark",
      scheme: "dark",
      nativewind: "system",
    },
  ] as const)(
    "applies and saves $preference (system $system)",
    async ({ preference, system, scheme, nativewind }) => {
      mockSystemScheme = system;
      const { result } = await renderTheme();

      await act(() => result.current.setThemePreference(preference));

      expect(result.current).toMatchObject({
        themePreference: preference,
        colorScheme: scheme,
        isDark: scheme === "dark",
      });
      expect(mockSetColorScheme).toHaveBeenLastCalledWith(nativewind);
      await expect(AsyncStorage.getItem(THEME_STORAGE_KEY)).resolves.toBe(
        preference,
      );
    },
  );

  it("goes back to the system scheme when switching from dark to auto", async () => {
    const { result } = await renderTheme();

    await act(() => result.current.setThemePreference("dark"));
    expect(result.current.isDark).toBe(true);

    await act(() => result.current.setThemePreference("auto"));

    expect(result.current).toMatchObject({
      themePreference: "auto",
      isDark: false,
    });
  });

  it("applies the choice and warns when it cannot be saved", async () => {
    const { result } = await renderTheme();
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("disk full");
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(failure);

    await act(() =>
      result.current.setThemePreference("dark" satisfies ThemePreference),
    );

    expect(result.current.isDark).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      "Failed to save theme preference to storage",
      failure,
    );
  });
});

describe("useTheme", () => {
  it("throws outside a ThemeProvider", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(renderHook(useTheme)).rejects.toThrow(
      "useTheme must be used within a ThemeProvider",
    );
  });
});
