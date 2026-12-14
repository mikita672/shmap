import { buildProfileStats } from "@/lib/profile-stats";

describe("buildProfileStats", () => {
  it("shows routes, distance and friends in that order", () => {
    const onRoutesPress = jest.fn();
    const onFriendsPress = jest.fn();

    expect(
      buildProfileStats({
        routesCount: 4,
        distanceMeters: 12_500,
        friendsCount: 7,
        onRoutesPress,
        onFriendsPress,
      }),
    ).toEqual([
      { key: "routes", value: "4", label: "routes", onPress: onRoutesPress },
      {
        key: "distance",
        value: "12.5 km",
        label: "distance",
        onPress: onRoutesPress,
      },
      { key: "friends", value: "7", label: "friends", onPress: onFriendsPress },
    ]);
  });

  it("uses singular labels for one route and one friend", () => {
    const stats = buildProfileStats({
      routesCount: 1,
      distanceMeters: 0,
      friendsCount: 1,
    });

    expect(stats.map(({ value, label }) => `${value} ${label}`)).toEqual([
      "1 route",
      "0 km distance",
      "1 friend",
    ]);
  });

  it("uses plural labels for zero", () => {
    const stats = buildProfileStats({
      routesCount: 0,
      distanceMeters: null,
      friendsCount: 0,
    });

    expect(stats.map(({ label }) => label)).toEqual(["routes", "friends"]);
  });

  it("leaves out the stats the viewer may not see", () => {
    expect(
      buildProfileStats({
        routesCount: null,
        distanceMeters: null,
        friendsCount: 3,
      }),
    ).toEqual([
      { key: "friends", value: "3", label: "friends", onPress: undefined },
    ]);
    expect(
      buildProfileStats({
        routesCount: null,
        distanceMeters: null,
        friendsCount: null,
      }),
    ).toEqual([]);
  });

  it("leaves the stats without a press handler when none is given", () => {
    const stats = buildProfileStats({
      routesCount: 2,
      distanceMeters: 900,
      friendsCount: 5,
    });

    expect(stats.every((stat) => stat.onPress === undefined)).toBe(true);
    expect(stats[1].value).toBe("900 m");
  });
});
