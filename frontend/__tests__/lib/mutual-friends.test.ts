import {
  mutualFriendsLabel,
  mutualFriendsSubtitle,
} from "@/lib/mutual-friends";
import { makeUser } from "@/test/fixtures";

describe("mutualFriendsLabel", () => {
  it.each([
    [0, "0 mutual friends"],
    [1, "1 mutual friend"],
    [2, "2 mutual friends"],
    [12, "12 mutual friends"],
  ])("labels %i as %j", (count, expected) => {
    expect(mutualFriendsLabel(count)).toBe(expected);
  });
});

describe("mutualFriendsSubtitle", () => {
  const user = makeUser({ username: "anna" });

  it.each([0, -1])("shows the username when the count is %i", (count) => {
    expect(mutualFriendsSubtitle({ user, mutualFriendsCount: count })).toBe(
      "@anna",
    );
  });

  it.each([
    [1, "1 mutual friend"],
    [3, "3 mutual friends"],
  ])("shows the mutual friends label for %i", (count, expected) => {
    expect(mutualFriendsSubtitle({ user, mutualFriendsCount: count })).toBe(
      expected,
    );
  });
});
