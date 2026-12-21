import { fireEvent, render, screen } from "@testing-library/react-native";

import { ProfileStats } from "@/components/friends/profile-stats";

describe("ProfileStats", () => {
  it("shows each stat value and label", async () => {
    await render(
      <ProfileStats
        stats={[
          { key: "routes", value: "4", label: "routes" },
          { key: "distance", value: "12.5 km", label: "distance" },
          { key: "friends", value: "1", label: "friend" },
        ]}
      />,
    );

    expect(screen.getByText("4")).toBeOnTheScreen();
    expect(screen.getByText("routes")).toBeOnTheScreen();
    expect(screen.getByText("12.5 km")).toBeOnTheScreen();
    expect(screen.getByText("distance")).toBeOnTheScreen();
    expect(screen.getByText("friend")).toBeOnTheScreen();
  });

  it("makes only stats with onPress pressable", async () => {
    const onRoutes = jest.fn();
    await render(
      <ProfileStats
        stats={[
          { key: "routes", value: "4", label: "routes", onPress: onRoutes },
          { key: "friends", value: "3", label: "friends" },
        ]}
      />,
    );

    expect(screen.getAllByRole("button")).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: /routes/ }));
    expect(onRoutes).toHaveBeenCalledTimes(1);
  });

  it("gives each stat a testID built from the list's testID and the stat key", async () => {
    await render(
      <ProfileStats
        testID="stats"
        stats={[
          { key: "routes", value: "4", label: "routes" },
          { key: "friends", value: "3", label: "friends" },
        ]}
      />,
    );

    expect(screen.getByTestId("stats-routes")).toHaveTextContent(/4/);
    expect(screen.getByTestId("stats-friends")).toHaveTextContent(/3/);
  });

  it("renders nothing but the container for an empty list", async () => {
    await render(<ProfileStats stats={[]} />);

    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(screen.queryByText(/./)).not.toBeOnTheScreen();
  });
});
