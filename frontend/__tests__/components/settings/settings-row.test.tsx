import { Platform } from "react-native";
import { act, screen, userEvent } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";

import { SettingsRow } from "@/components/settings/settings-row";
import { renderWithProviders } from "@/test/utils";

import { getHost, materialGlyph } from "../ui/ui.helpers";

describe("SettingsRow", () => {
  describe("link row", () => {
    it("is a button with the icon, label and a chevron", async () => {
      const onPress = jest.fn();
      await renderWithProviders(
        <SettingsRow icon="lock" label="Change password" onPress={onPress} />,
      );

      const row = screen.getByRole("button", { name: /Change password/ });
      expect(row).toHaveTextContent(
        `${materialGlyph("lock")}Change password${materialGlyph("chevron-right")}`,
      );
      await userEvent.setup().press(row);

      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it("shows a subtitle when given", async () => {
      await renderWithProviders(
        <SettingsRow
          variant="link"
          icon="map"
          label="Map data & licenses"
          subtitle="OpenStreetMap and more"
        />,
      );

      expect(screen.getByText("OpenStreetMap and more")).toBeOnTheScreen();
    });

    it("forwards its testID to the row", async () => {
      await renderWithProviders(
        <SettingsRow
          icon="lock"
          label="Change password"
          onPress={jest.fn()}
          testID="settings-change-password"
        />,
      );

      expect(
        screen.getByRole("button", { name: /Change password/ }),
      ).toHaveProp("testID", "settings-change-password");
    });
  });

  describe("switch row", () => {
    it("is a switch reporting its checked state", async () => {
      await renderWithProviders(
        <SettingsRow
          variant="switch"
          icon="lock"
          label="Private account"
          value
          onValueChange={jest.fn()}
        />,
      );

      const row = screen.getByRole("switch", { name: /Private account/ });
      expect(row).toBeChecked();
      expect(row).toBeEnabled();
      expect(getHost("AndroidSwitch")).toHaveProp("on", true);
    });

    it.each([
      [false, true],
      [true, false],
    ])("toggles from %s to %s with a light haptic tap", async (value, next) => {
      const onValueChange = jest.fn();
      await renderWithProviders(
        <SettingsRow
          variant="switch"
          icon="visibility-off"
          label="Hide friends list"
          subtitle="Only you can see it"
          value={value}
          onValueChange={onValueChange}
        />,
      );

      await userEvent
        .setup()
        .press(screen.getByRole("switch", { name: /Hide friends list/ }));

      expect(onValueChange).toHaveBeenCalledWith(next);
      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light,
      );
    });

    it("skips haptics on the web", async () => {
      jest.replaceProperty(Platform, "OS", "web");
      const onValueChange = jest.fn();
      await renderWithProviders(
        <SettingsRow
          variant="switch"
          icon="lock"
          label="Private account"
          value={false}
          onValueChange={onValueChange}
        />,
      );

      await userEvent
        .setup()
        .press(screen.getByRole("switch", { name: /Private account/ }));

      expect(onValueChange).toHaveBeenCalledWith(true);
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
    });

    it("still toggles when haptics fail", async () => {
      jest
        .mocked(Haptics.impactAsync)
        .mockRejectedValueOnce(new Error("no haptics"));
      const onValueChange = jest.fn();
      await renderWithProviders(
        <SettingsRow
          variant="switch"
          icon="lock"
          label="Private account"
          value={false}
          onValueChange={onValueChange}
        />,
      );

      await userEvent
        .setup()
        .press(screen.getByRole("switch", { name: /Private account/ }));
      await act(async () => {});

      expect(onValueChange).toHaveBeenCalledWith(true);
    });

    it("forwards its testID to the row", async () => {
      await renderWithProviders(
        <SettingsRow
          variant="switch"
          icon="lock"
          label="Private account"
          value
          onValueChange={jest.fn()}
          testID="settings-private-account"
        />,
      );

      expect(
        screen.getByRole("switch", { name: /Private account/ }),
      ).toHaveProp("testID", "settings-private-account");
    });

    it("cannot be toggled while disabled", async () => {
      const onValueChange = jest.fn();
      await renderWithProviders(
        <SettingsRow
          variant="switch"
          icon="lock"
          label="Private account"
          value={false}
          disabled
          onValueChange={onValueChange}
        />,
      );

      const row = screen.getByRole("switch", { name: /Private account/ });
      expect(row).toBeDisabled();
      expect(row).not.toBeChecked();
      await userEvent.setup().press(row);
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });
});
