import { screen } from "@testing-library/react-native";

import { Badge } from "@/components/ui/badge";
import { renderWithProviders } from "@/test/utils";

describe("Badge", () => {
  it.each([0, -1])("renders nothing for a count of %i", async (count) => {
    await renderWithProviders(<Badge count={count} />);

    expect(screen.toJSON()).toBeNull();
  });

  it.each([
    [1, "1"],
    [42, "42"],
    [99, "99"],
    [100, "99+"],
    [1234, "99+"],
  ])("shows %i as %s", async (count, text) => {
    await renderWithProviders(<Badge count={count} />);

    expect(screen.getByText(text)).toBeOnTheScreen();
  });
});
