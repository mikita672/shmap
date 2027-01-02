import { processColor } from "react-native";

import appConfig from "@/app.json";
import { BRAND_COLORS, TAB_COLORS } from "@/lib/theme-colors";

declare const __dirname: string;

const { readFileSync } = jest.requireActual<{
  readFileSync: (file: string, encoding: "utf8") => string;
}>("node:fs");

const css = readFileSync(`${__dirname}/../../global.css`, "utf8");

/** The color variables of one theme block, written like the colors in lib/theme-colors.ts. */
function readVariables(selector: string) {
  const start = css.indexOf(`  ${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  const declarations = block.matchAll(
    /(--[\w-]+):\s*([\d.]+) ([\d.]+%) ([\d.]+%);/g,
  );
  return new Map(
    Array.from(declarations, ([, name, hue, saturation, lightness]) => [
      name,
      `hsl(${hue}, ${saturation}, ${lightness})`,
    ]),
  );
}

const variables = {
  light: readVariables(":root"),
  dark: readVariables(".dark:root"),
};

const TAB_VARIABLES: Record<keyof typeof TAB_COLORS.light.default, string> = {
  background: "--background",
  border: "--border",
  icon: "--tab-icon",
  iconActive: "--tab-icon-active",
  bubble: "--tab-bubble",
  label: "--tab-icon",
  labelActive: "--heading",
};

describe("theme colors", () => {
  it.each(["light", "dark"] as const)(
    "paints the default %s tab bar with its variables from global.css",
    (theme) => {
      const expected = Object.fromEntries(
        Object.entries(TAB_VARIABLES).map(([role, variable]) => [
          role,
          variables[theme].get(variable),
        ]),
      );

      expect(TAB_COLORS[theme].default).toEqual(expected);
    },
  );

  it.each(Object.entries(BRAND_COLORS))(
    "%s is still used in global.css",
    (_name, color) => {
      const used = [...variables.light.values(), ...variables.dark.values()];

      expect(new Set(used)).toContain(color);
    },
  );

  it("gives the notification icon in app.json the Dark Olive Green", () => {
    const [, options] = appConfig.expo.plugins.find(
      ([name]) => name === "expo-notifications",
    ) as [string, { color: string }];

    expect(processColor(options.color)).toBe(
      processColor(BRAND_COLORS.DARK_OLIVE_GREEN),
    );
  });
});
