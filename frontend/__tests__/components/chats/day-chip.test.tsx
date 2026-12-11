import { screen } from "@testing-library/react-native";

import { DayChip } from "@/components/chats/day-chip";
import { renderWithProviders } from "@/test/utils";

describe("DayChip", () => {
  it.each(["Today", "Yesterday", "12 Jan 2025"])(
    "shows the day label %p",
    async (label) => {
      await renderWithProviders(<DayChip label={label} />);

      expect(screen.getByText(label)).toBeOnTheScreen();
    },
  );
});
