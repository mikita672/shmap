import { fireEvent, render, screen } from "@testing-library/react-native";

import { ActivityItem } from "@/components/friends/activity-item";

import { avatarPhotoUris, placeholderAvatarCount } from "./friends.helpers";

describe("ActivityItem", () => {
  it("shows the name, action and time and opens on press", async () => {
    const onPress = jest.fn();
    await render(
      <ActivityItem
        name="Anna Nowak"
        action="is now your friend"
        time="2d"
        avatarUrl="https://cdn.test/anna.jpg"
        onPress={onPress}
      />,
    );

    const item = screen.getByRole("button", {
      name: /Anna Nowak is now your friend/,
    });
    expect(item).toBeEnabled();
    expect(screen.getByText("2d")).toBeOnTheScreen();
    expect(avatarPhotoUris()).toEqual(["https://cdn.test/anna.jpg"]);

    await fireEvent.press(item);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is a disabled, non-button row without onPress", async () => {
    await render(
      <ActivityItem
        name="Anna Nowak"
        action="accepted your request"
        time="now"
      />,
    );

    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(screen.getByText(/accepted your request/)).toBeOnTheScreen();
    expect(placeholderAvatarCount()).toBe(1);
  });
});
