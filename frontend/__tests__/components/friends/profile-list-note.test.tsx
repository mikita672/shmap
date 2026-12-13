import { act, screen, userEvent } from "@testing-library/react-native";
import { notifyManager } from "@tanstack/react-query";
import { Text } from "react-native";

import { ProfileListNote } from "@/components/friends/profile-list-note";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

import { getScrollView } from "./friends.helpers";

// Deliver React Query notifications as microtasks, so they flush inside act().
notifyManager.setScheduler(queueMicrotask);

describe("ProfileListNote", () => {
  it("shows its children", async () => {
    await renderWithProviders(
      <ProfileListNote username="anna">
        <Text>Private account</Text>
      </ProfileListNote>,
    );

    expect(screen.getByText("Private account")).toBeOnTheScreen();
    expect(getScrollView().props.refreshControl.props.refreshing).toBe(false);
  });

  it("refreshes the public profile on pull to refresh", async () => {
    const queryClient = createTestQueryClient();
    let finish!: () => void;
    const invalidate = jest
      .spyOn(queryClient, "invalidateQueries")
      .mockImplementation(
        () => new Promise<void>((resolve) => (finish = resolve)),
      );
    await renderWithProviders(
      <ProfileListNote username="anna">
        <Text>Private account</Text>
      </ProfileListNote>,
      { queryClient },
    );

    await userEvent.setup().pullToRefresh(getScrollView());

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["profiles", "anna"] });
    expect(getScrollView().props.refreshControl.props.refreshing).toBe(true);

    await act(async () => finish());
    expect(getScrollView().props.refreshControl.props.refreshing).toBe(false);
  });
});
