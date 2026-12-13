import { render, screen } from "@testing-library/react-native";

import { RoutePin } from "@/components/routes/route-pin";

describe("RoutePin", () => {
  it("shows the stop number in a small pin by default", async () => {
    await render(<RoutePin number={3} />);

    const number = screen.getByText("3");
    expect(number.props.className).toContain("text-[13px]");
    expect(screen.root?.props.className).toContain("h-7 w-7");
  });

  it("shows a larger pin when selected", async () => {
    await render(<RoutePin number={12} selected />);

    const number = screen.getByText("12");
    expect(number.props.className).toContain("text-base");
    expect(screen.root?.props.className).toContain("h-10 w-10");
  });
});
