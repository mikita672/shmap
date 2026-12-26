import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { useSharedValue } from "react-native-reanimated";

import { RouteCredit } from "@/components/routes/route-credit";
import { getAnimatedStyle } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

const CREDIT = "© openrouteservice.org · © OpenStreetMap · © OpenMapTiles";

function Harness({ position }: { position: number }) {
  const sheetPosition = useSharedValue(position);
  return <RouteCredit sheetPosition={sheetPosition} />;
}

describe("RouteCredit", () => {
  it("sits just above the sheet", async () => {
    await render(<Harness position={500} />);

    expect(getAnimatedStyle(screen.root!)).toEqual({
      transform: [{ translateY: 500 - 18 - 6 }],
    });
  });

  it("opens the map data and licenses screen", async () => {
    await render(<Harness position={500} />);

    const link = screen.getByRole("link", { name: `Map data ${CREDIT}` });
    expect(link).toHaveProp("accessibilityHint", "Opens map data and licenses");
    expect(screen.getByText(CREDIT)).toBeOnTheScreen();

    await fireEvent.press(link);

    expect(router.push).toHaveBeenCalledWith("/map-data");
  });
});
