import { render, screen } from "@testing-library/react-native";

import { ProfileUnavailableCard } from "@/components/friends/profile-unavailable-card";

describe("ProfileUnavailableCard", () => {
  it("explains that the profile is not available", async () => {
    await render(<ProfileUnavailableCard className="mt-4" />);

    expect(screen.getByText("This profile isn't available")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "The account may have been deleted, or the link is broken",
      ),
    ).toBeOnTheScreen();
  });
});
