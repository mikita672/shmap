import { screen, userEvent } from "@testing-library/react-native";

import { SectionLabel } from "@/components/ui/section-label";
import { renderWithProviders } from "@/test/utils";

describe("SectionLabel", () => {
  it("shows the title as a heading on its own", async () => {
    await renderWithProviders(<SectionLabel title="Requests" />);

    expect(screen.getByRole("heading", { name: "Requests" })).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("shows a detail when there is no action", async () => {
    await renderWithProviders(
      <SectionLabel title="All friends" detail="12" className="mt-4" />,
    );

    expect(screen.getByText("12")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  it("shows an action button instead of the detail", async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <SectionLabel
        title="Requests"
        detail="3"
        action={{ label: "See all", onPress }}
      />,
    );

    expect(screen.queryByText("3")).not.toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "See all" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
