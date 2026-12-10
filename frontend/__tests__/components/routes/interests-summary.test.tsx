import { fireEvent, render, screen } from "@testing-library/react-native";

import { InterestsSummary } from "@/components/routes/interests-summary";
import { makeUser } from "@/test/fixtures";
import type { RouteInterestResponse } from "@/lib/types/api";

const interests: RouteInterestResponse[] = [
  { user: makeUser({ id: 2 }), categories: ["PARKS", "MUSEUMS"] },
  { user: makeUser({ id: 1 }), categories: ["MUSEUMS"] },
  { user: makeUser({ id: 3 }), categories: [] },
];

describe("InterestsSummary", () => {
  it("counts each category across members, most picked first", async () => {
    await render(<InterestsSummary interests={interests} memberCount={3} />);

    expect(screen.getByText("Interests")).toBeOnTheScreen();
    expect(screen.getByText("2 of 3 people picked")).toBeOnTheScreen();
    const chips = screen
      .getAllByRole("text")
      .filter((node) => /, \d$/.test(node.props.accessibilityLabel ?? ""))
      .map((node) => node.props.accessibilityLabel);
    expect(chips).toEqual(["Museums, 2", "Parks, 1"]);
  });

  it("counts picks without a member count", async () => {
    await render(<InterestsSummary interests={interests} />);

    expect(screen.getByText("2 picked")).toBeOnTheScreen();
  });

  it("uses the singular for one member", async () => {
    await render(
      <InterestsSummary interests={interests.slice(1, 2)} memberCount={1} />,
    );

    expect(screen.getByText("1 of 1 person picked")).toBeOnTheScreen();
  });

  it("shows no chips when nobody picked", async () => {
    await render(
      <InterestsSummary
        interests={[{ user: makeUser(), categories: [] }]}
        memberCount={2}
      />,
    );

    expect(screen.getByText("Nobody picked yet")).toBeOnTheScreen();
    expect(screen.queryByLabelText(/, \d$/)).not.toBeOnTheScreen();
  });

  it("offers to edit my interests when allowed", async () => {
    const onEdit = jest.fn();
    await render(<InterestsSummary interests={interests} onEdit={onEdit} />);

    await fireEvent.press(
      screen.getByRole("button", { name: "Edit my interests" }),
    );

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Edit mine")).toBeOnTheScreen();
  });

  it("hides the edit button when not allowed", async () => {
    await render(<InterestsSummary interests={interests} />);

    expect(
      screen.queryByRole("button", { name: "Edit my interests" }),
    ).not.toBeOnTheScreen();
  });
});
