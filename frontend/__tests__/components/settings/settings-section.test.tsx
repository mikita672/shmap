import { screen } from "@testing-library/react-native";

import { SettingsSection } from "@/components/settings/settings-section";
import { Text } from "@/components/ui/text";
import { renderWithProviders } from "@/test/utils";

describe("SettingsSection", () => {
  it("shows the title above its rows", async () => {
    await renderWithProviders(
      <SettingsSection title="Privacy">
        <Text>Private account</Text>
      </SettingsSection>,
    );

    expect(screen.getByText("Privacy")).toBeOnTheScreen();
    expect(screen.getByText("Private account")).toBeOnTheScreen();
  });
});
