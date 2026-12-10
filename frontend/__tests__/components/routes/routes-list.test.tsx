import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { RoutesList } from "@/components/routes/routes-list";
import type { RouteSummaryResponse } from "@/lib/types/api";
import { makeRouteSummary } from "@/test/fixtures";
import { isRefreshing, pullToRefresh } from "./routes.helpers";

const NOW = new Date(2026, 0, 15, 12, 0).getTime();

function headings() {
  return screen.getAllByRole("heading").map((heading) => ({
    title: heading.props.children,
    spaced: heading.parent?.props.className.includes("mt-4"),
  }));
}

describe("RoutesList", () => {
  it("invites starting the first route", async () => {
    const onNewRoute = jest.fn();
    await render(
      <RoutesList
        routes={[]}
        now={NOW}
        onOpenRoute={jest.fn()}
        onRefresh={jest.fn(async () => {})}
        onNewRoute={onNewRoute}
      />,
    );

    expect(screen.getByText("No routes yet")).toBeOnTheScreen();
    expect(
      screen.getByText("Plan one together: everyone in the chat can add places"),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /Start shared route/ }),
    );

    expect(onNewRoute).toHaveBeenCalledTimes(1);
  });

  it("disables the start button when routes cannot be created", async () => {
    await render(
      <RoutesList
        routes={[]}
        now={NOW}
        onOpenRoute={jest.fn()}
        onRefresh={jest.fn(async () => {})}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Start shared route/ }),
    ).toBeDisabled();
  });

  it("splits planned and done routes, newest done first", async () => {
    const routes: RouteSummaryResponse[] = [
      makeRouteSummary({ id: 1, name: "Done early", finishedOn: "2026-01-02" }),
      makeRouteSummary({ id: 2, name: "Planned one", finishedOn: null }),
      makeRouteSummary({ id: 3, name: "Done late", finishedOn: "2026-01-12" }),
      makeRouteSummary({ id: 4, name: "Planned two", finishedOn: null }),
    ];
    await render(
      <RoutesList
        routes={routes}
        now={NOW}
        onOpenRoute={jest.fn()}
        onRefresh={jest.fn(async () => {})}
      />,
    );

    expect(headings()).toEqual([
      { title: "Planned · 2", spaced: false },
      { title: "Done · 2", spaced: true },
    ]);
    expect(
      screen.getAllByRole("button", { name: /^Open route / }).map(
        (row) => row.props.accessibilityLabel,
      ),
    ).toEqual([
      "Open route Planned one",
      "Open route Planned two",
      "Open route Done late",
      "Open route Done early",
    ]);
  });

  it("puts a done route without a date last", async () => {
    const routes = [
      makeRouteSummary({
        id: 1,
        name: "No date",
        finishedOn: undefined as unknown as string,
      }),
      makeRouteSummary({ id: 2, name: "Dated", finishedOn: "2026-01-12" }),
      makeRouteSummary({
        id: 3,
        name: "Also no date",
        finishedOn: undefined as unknown as string,
      }),
    ];
    await render(
      <RoutesList
        routes={routes}
        now={NOW}
        onOpenRoute={jest.fn()}
        onRefresh={jest.fn(async () => {})}
      />,
    );

    expect(
      screen.getAllByRole("button", { name: /^Open route / })[0].props
        .accessibilityLabel,
    ).toBe("Open route Dated");
  });

  it("shows only the sections that have routes", async () => {
    await render(
      <RoutesList
        routes={[makeRouteSummary({ finishedOn: "2026-01-12" })]}
        now={NOW}
        onOpenRoute={jest.fn()}
        onRefresh={jest.fn(async () => {})}
      />,
    );

    expect(headings()).toEqual([{ title: "Done · 1", spaced: false }]);
  });

  it("opens a pressed route", async () => {
    const onOpenRoute = jest.fn();
    await render(
      <RoutesList
        routes={[makeRouteSummary({ id: 7, name: "Old Town walk" })]}
        now={NOW}
        onOpenRoute={onOpenRoute}
        onRefresh={jest.fn(async () => {})}
      />,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Open route Old Town walk" }),
    );

    expect(onOpenRoute).toHaveBeenCalledWith(7);
  });

  it("refreshes on pull and shows the spinner until done", async () => {
    let finish!: () => void;
    const onRefresh = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    await render(
      <RoutesList
        routes={[makeRouteSummary()]}
        now={NOW}
        onOpenRoute={jest.fn()}
        onRefresh={onRefresh}
      />,
    );
    expect(isRefreshing()).toBe(false);

    await pullToRefresh();

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(isRefreshing()).toBe(true);
    await act(async () => finish());
    expect(isRefreshing()).toBe(false);
  });
});
