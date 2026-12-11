import { screen } from "@testing-library/react-native";

import { Separator } from "@/components/ui/separator";
import { renderWithProviders } from "@/test/utils";

describe("Separator", () => {
  it("is a decorative horizontal line by default", async () => {
    await renderWithProviders(<Separator testID="line" />);

    const line = screen.getByTestId("line", { includeHiddenElements: true });
    expect(line).toHaveProp("aria-orientation", "horizontal");
    expect(line).toHaveProp("role", "presentation");
    expect(line).toHaveProp("aria-hidden", true);
    expect(line.props.className).toContain("h-[1px] w-full");
  });

  it("draws a vertical line", async () => {
    await renderWithProviders(
      <Separator testID="line" orientation="vertical" />,
    );

    const line = screen.getByTestId("line", { includeHiddenElements: true });
    expect(line).toHaveProp("aria-orientation", "vertical");
    expect(line.props.className).toContain("h-full w-[1px]");
  });

  it("is announced as a separator when not decorative", async () => {
    await renderWithProviders(
      <Separator testID="line" decorative={false} className="my-2" />,
    );

    const line = screen.getByTestId("line");
    expect(line).toHaveProp("role", "separator");
    expect(line).toHaveProp("aria-hidden", false);
  });
});
