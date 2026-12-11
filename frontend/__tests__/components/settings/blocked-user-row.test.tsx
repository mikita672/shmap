import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import { toast } from "sonner-native";

import { BlockedUserRow } from "@/components/settings/blocked-user-row";
import { unblockUser } from "@/lib/api/blocks";
import { axiosResponse, makeBlockedUser, makeUser } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";

jest.mock("@/lib/api/blocks");

const blocked = makeBlockedUser({
  user: makeUser({
    id: 7,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
  }),
});

describe("BlockedUserRow", () => {
  it("shows the blocked user's name and username", async () => {
    await renderWithProviders(<BlockedUserRow blocked={blocked} />);

    expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();
    expect(screen.getByText("@anna")).toBeOnTheScreen();
  });

  it("shows the verified tick for verified users", async () => {
    await renderWithProviders(
      <BlockedUserRow
        blocked={makeBlockedUser({ user: makeUser({ verified: true }) })}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Verified account" }),
    ).toBeOnTheScreen();
  });

  it("unblocks the user from the Unblock button", async () => {
    jest.mocked(unblockUser).mockResolvedValue(axiosResponse(undefined));
    await renderWithProviders(<BlockedUserRow blocked={blocked} />);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Unblock Anna Nowak" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Unblock Anna Nowak" }),
      ).toBeEnabled(),
    );

    expect(unblockUser).toHaveBeenCalledWith(7);
    expect(toast.success).toHaveBeenCalledWith("Anna unblocked");
  });

  it("disables the button while the unblock is in flight", async () => {
    let resolve!: () => void;
    jest.mocked(unblockUser).mockReturnValue(
      new Promise((done) => {
        resolve = () => done(axiosResponse(undefined));
      }),
    );
    await renderWithProviders(<BlockedUserRow blocked={blocked} />);
    const button = screen.getByRole("button", { name: "Unblock Anna Nowak" });

    await userEvent.setup().press(button);

    expect(button).toBeDisabled();
    await act(async () => resolve());
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Unblock Anna Nowak" }),
      ).toBeEnabled(),
    );
  });
});
