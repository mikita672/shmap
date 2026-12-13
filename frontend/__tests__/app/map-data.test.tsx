import React from "react";
import { fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";

import { renderWithProviders } from "@/test/utils";
import MapDataScreen from "@/app/map-data";
import { MAP_CREDIT_GROUPS } from "@/lib/map-credits";
import { MAP_STYLE_NOTICES } from "@/lib/map-style/notices";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("expo-web-browser");

const allCredits = MAP_CREDIT_GROUPS.flatMap((group) => group.credits);

describe("MapDataScreen", () => {
  it("introduces the open data the maps are built from", async () => {
    await renderWithProviders(<MapDataScreen />);

    expect(
      screen.getByRole("heading", { name: "Map data & licenses" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Shmap's maps are built from open data. Tap a row to read its license.",
      ),
    ).toBeOnTheScreen();
  });

  it("lists every credit group with a license link per credit", async () => {
    await renderWithProviders(<MapDataScreen />);

    for (const group of MAP_CREDIT_GROUPS) {
      expect(screen.getAllByText(group.title).length).toBeGreaterThan(0);
    }
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(allCredits.length);
    allCredits.forEach((credit, index) => {
      expect(within(links[index]).getByText(credit.name)).toBeOnTheScreen();
      expect(
        within(links[index]).getByText(`${credit.usage} · ${credit.license}`),
      ).toBeOnTheScreen();
    });
  });

  it("opens a credit's license page", async () => {
    jest
      .mocked(openBrowserAsync)
      .mockResolvedValue({ type: "opened" } as never);
    await renderWithProviders(<MapDataScreen />);
    const [first] = allCredits;

    await fireEvent.press(screen.getAllByRole("link")[0]);

    expect(openBrowserAsync).toHaveBeenCalledWith(
      first.url,
      expect.any(Object),
    );
  });

  it("shows the full text of every license notice", async () => {
    await renderWithProviders(<MapDataScreen />);

    expect(screen.getByText("License notices")).toBeOnTheScreen();
    for (const notice of MAP_STYLE_NOTICES) {
      expect(screen.getByText(notice.title)).toBeOnTheScreen();
      for (const paragraph of notice.paragraphs) {
        expect(screen.getAllByText(paragraph).length).toBeGreaterThan(0);
      }
    }
  });

  it("goes back with the header back button", async () => {
    await renderWithProviders(<MapDataScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
