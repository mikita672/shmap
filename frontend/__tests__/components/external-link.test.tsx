import { Text } from "react-native";
import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import {
  openBrowserAsync,
  WebBrowserPresentationStyle,
} from "expo-web-browser";

import { ExternalLink } from "@/components/external-link";
import { renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("expo-web-browser", () => ({
  ...jest.requireActual("expo-web-browser"),
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
}));

describe("ExternalLink (native)", () => {
  it("opens the page in the in-app browser instead of navigating", async () => {
    await renderWithProviders(
      <ExternalLink
        href="https://openstreetmap.org/copyright"
        accessibilityLabel="OSM"
      >
        <Text>OpenStreetMap</Text>
      </ExternalLink>,
    );
    const preventDefault = jest.fn();

    await fireEvent.press(screen.getByRole("link", { name: "OSM" }), {
      preventDefault,
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(openBrowserAsync).toHaveBeenCalledWith(
      "https://openstreetmap.org/copyright",
      {
        presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
      },
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it("renders its children and opens links in a new tab target", async () => {
    await renderWithProviders(
      <ExternalLink href="https://openfreemap.org/">
        <Text>OpenFreeMap</Text>
      </ExternalLink>,
    );

    expect(screen.getByText("OpenFreeMap")).toBeOnTheScreen();
    expect(screen.getByRole("link")).toHaveProp("target", "_blank");
  });
});
