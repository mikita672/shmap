import { Dimensions } from "react-native";
import { screen, userEvent } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AchievementPopup } from "@/components/profile/achievement-popup";
import { renderWithProviders } from "@/test/utils";

import { materialGlyph, pressPopupBackdrop } from "../ui/ui.helpers";
import { makeSeries } from "./achievements.helpers";

describe("AchievementPopup", () => {
  it("shows the series name, description and every level", async () => {
    await renderWithProviders(
      <AchievementPopup series={makeSeries()} visible onClose={jest.fn()} />,
    );

    expect(screen.getByText("Routes")).toBeOnTheScreen();
    expect(
      screen.getByText("Routes you finish with friends"),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("route"))).toBeOnTheScreen();
    expect(
      screen.getByLabelText("1 route, Earned on 15 Jan 2026"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("10 routes, 4 of 10")).toBeOnTheScreen();
    expect(screen.getByLabelText("50 routes, Locked")).toBeOnTheScreen();
  });

  it("is empty without a series", async () => {
    await renderWithProviders(
      <AchievementPopup series={null} visible onClose={jest.fn()} />,
    );

    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText("Routes")).not.toBeOnTheScreen();
  });

  it("renders nothing while hidden", async () => {
    await renderWithProviders(
      <AchievementPopup
        series={makeSeries()}
        visible={false}
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByText("Routes")).not.toBeOnTheScreen();
  });

  it("closes from the Close button and the backdrop", async () => {
    const onClose = jest.fn();
    await renderWithProviders(
      <AchievementPopup series={makeSeries()} visible onClose={onClose} />,
    );

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Close" }));
    await pressPopupBackdrop();

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("fits between the safe-area insets with a 24 px margin", async () => {
    const { height } = Dimensions.get("window");
    await renderWithProviders(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 320, height },
          insets: { top: 30, bottom: 20, left: 0, right: 0 },
        }}
      >
        <AchievementPopup series={makeSeries()} visible onClose={jest.fn()} />
      </SafeAreaProvider>,
    );

    const card = screen.getByRole("button", { name: "Close" }).parent!.parent;
    expect(card).toHaveStyle({ maxHeight: height - 30 - 20 - 48 });
  });
});
