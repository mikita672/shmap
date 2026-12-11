import { act, screen, userEvent } from "@testing-library/react-native";
import {
  openBrowserAsync,
  WebBrowserPresentationStyle,
} from "expo-web-browser";

import { CreditRow } from "@/components/settings/credit-row";
import type { MapCredit } from "@/lib/map-credits";
import { renderWithProviders } from "@/test/utils";

jest.mock("expo-web-browser", () => ({
  ...jest.requireActual("expo-web-browser"),
  openBrowserAsync: jest.fn(),
}));

const credit: MapCredit = {
  name: "OpenStreetMap",
  usage: "Map data",
  license: "ODbL 1.0",
  url: "https://www.openstreetmap.org/copyright",
};

describe("CreditRow", () => {
  it("shows the credit name, usage and license as a link", async () => {
    await renderWithProviders(<CreditRow credit={credit} />);

    const link = screen.getByRole("link");
    expect(link).toHaveTextContent(/OpenStreetMap/);
    expect(screen.getByText("Map data · ODbL 1.0")).toBeOnTheScreen();
    expect(link).toHaveProp("accessibilityHint", "Opens the license page");
  });

  it("opens the license page in the in-app browser", async () => {
    jest
      .mocked(openBrowserAsync)
      .mockResolvedValue({ type: "opened" } as never);
    await renderWithProviders(<CreditRow credit={credit} />);

    await userEvent.setup().press(screen.getByRole("link"));

    expect(openBrowserAsync).toHaveBeenCalledWith(
      "https://www.openstreetmap.org/copyright",
      {
        presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
      },
    );
  });

  it("ignores a browser that fails to open", async () => {
    jest.mocked(openBrowserAsync).mockRejectedValue(new Error("no browser"));
    await renderWithProviders(<CreditRow credit={credit} />);

    await userEvent.setup().press(screen.getByRole("link"));
    await act(async () => {});

    expect(openBrowserAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link")).toBeOnTheScreen();
  });
});
