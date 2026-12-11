import { screen, userEvent } from "@testing-library/react-native";

import { LoadError } from "@/components/ui/load-error";
import { renderWithProviders } from "@/test/utils";

describe("LoadError", () => {
  it("shows the message and retries on press", async () => {
    const onRetry = jest.fn();
    await renderWithProviders(
      <LoadError message="Couldn't load friends" onRetry={onRetry} />,
    );

    expect(screen.getByText("Couldn't load friends")).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Retry" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
