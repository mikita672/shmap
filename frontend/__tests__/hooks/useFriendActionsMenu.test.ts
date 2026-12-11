import { Keyboard } from "react-native";
import { act } from "@testing-library/react-native";

import type { FriendActionsPerson } from "@/components/friends/friend-actions-menu";
import { useFriendActionsMenu } from "@/hooks/useFriendActionsMenu";
import { makeUser } from "@/test/fixtures";
import { renderHookWithProviders } from "@/test/utils";

const anna: FriendActionsPerson = {
  user: makeUser(),
  isFriend: true,
  favorite: false,
  muted: false,
};
const ola: FriendActionsPerson = {
  user: makeUser({ id: 3, username: "ola", firstName: "Ola" }),
  isFriend: false,
  favorite: false,
  muted: false,
};

describe("useFriendActionsMenu", () => {
  it("starts closed with no person", async () => {
    const { result } = await renderHookWithProviders(() =>
      useFriendActionsMenu(),
    );

    expect(result.current).toMatchObject({
      key: 0,
      person: null,
      visible: false,
    });
  });

  it("opens the menu for a person and dismisses the keyboard", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    const { result } = await renderHookWithProviders(() =>
      useFriendActionsMenu(),
    );

    await act(() => result.current.open(anna));

    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({
      key: 1,
      person: anna,
      visible: true,
    });
  });

  it("closes the menu but keeps the person so the closing animation can still render it", async () => {
    const { result } = await renderHookWithProviders(() =>
      useFriendActionsMenu(),
    );
    await act(() => result.current.open(anna));

    await act(() => result.current.close());

    expect(result.current).toMatchObject({
      key: 1,
      person: anna,
      visible: false,
    });
  });

  it("gives every open a new key so the menu remounts fresh", async () => {
    const { result } = await renderHookWithProviders(() =>
      useFriendActionsMenu(),
    );

    await act(() => result.current.open(anna));
    await act(() => result.current.close());
    await act(() => result.current.open(ola));

    expect(result.current).toMatchObject({
      key: 2,
      person: ola,
      visible: true,
    });
  });
});
