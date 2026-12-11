import { fireEvent, render, screen } from "@testing-library/react-native";

import { MutualFriendsPreview } from "@/components/friends/mutual-friends-preview";
import { makeUser } from "@/test/fixtures";

import { avatarPhotoUris, placeholderAvatarCount } from "./friends.helpers";

const users = ["a", "b", "c", "d"].map((name, index) =>
  makeUser({
    id: index + 10,
    username: name,
    avatarUrl: `https://cdn.test/${name}.jpg`,
  }),
);

describe("MutualFriendsPreview", () => {
  it("shows at most three avatars and the plural label", async () => {
    await render(<MutualFriendsPreview count={5} users={users} />);

    expect(screen.getByText("5 mutual friends")).toBeOnTheScreen();
    expect(avatarPhotoUris()).toEqual([
      "https://cdn.test/a.jpg",
      "https://cdn.test/b.jpg",
      "https://cdn.test/c.jpg",
    ]);
  });

  it("shows placeholders while the users are not loaded", async () => {
    await render(<MutualFriendsPreview count={2} />);

    expect(screen.getByText("2 mutual friends")).toBeOnTheScreen();
    expect(avatarPhotoUris()).toEqual([]);
    expect(placeholderAvatarCount()).toBe(2);
  });

  it("shows a placeholder for a missing user and the singular label", async () => {
    await render(<MutualFriendsPreview count={3} users={users.slice(0, 2)} />);

    expect(screen.getByText("3 mutual friends")).toBeOnTheScreen();
    expect(avatarPhotoUris()).toHaveLength(2);
    expect(placeholderAvatarCount()).toBe(1);
  });

  it("uses the singular label for one mutual friend", async () => {
    await render(<MutualFriendsPreview count={1} users={users.slice(0, 1)} />);

    expect(screen.getByText("1 mutual friend")).toBeOnTheScreen();
  });

  it("is a button only when it has onPress", async () => {
    const onPress = jest.fn();
    const view = await render(<MutualFriendsPreview count={2} users={users} />);
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();

    await view.rerender(
      <MutualFriendsPreview count={2} users={users} onPress={onPress} />,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: /2 mutual friends/ }),
    );
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
