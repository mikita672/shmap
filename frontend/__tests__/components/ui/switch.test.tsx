import { fireEvent } from "@testing-library/react-native";

import { Switch } from "@/components/ui/switch";
import { renderWithProviders } from "@/test/utils";

import { getHost } from "./ui.helpers";

// The Android switch host is not exposed as an accessible "switch" role to queries, so it is
// found by its host type.
const nativeSwitch = () => getHost("AndroidSwitch");

const RUSSET = "hsl(22.74, 65.52%, 28.43%)";
const CAMEL = "hsl(30, 34%, 58%)";
const CORNSILK = "hsl(52, 93%, 93%)";
const LEMON_MERINGUE = "hsl(43, 81%, 88%)";
const LAUREL_GREEN = "hsl(74, 22%, 62%)";
const DARK_OLIVE_GREEN = "hsl(93.1, 15.03%, 37.84%)";

describe("Switch", () => {
  it.each([
    ["light", false, true, RUSSET, LAUREL_GREEN],
    ["light", false, false, CORNSILK, LAUREL_GREEN],
    ["dark", true, true, LEMON_MERINGUE, DARK_OLIVE_GREEN],
    ["dark", true, false, CAMEL, DARK_OLIVE_GREEN],
  ])(
    "in the %s theme, value %s, uses the brand thumb and track colours",
    async (_theme, isDark, value, thumb, trackOff) => {
      await renderWithProviders(<Switch value={value} />, { isDark });

      const host = nativeSwitch();
      expect(host).toHaveProp("on", value);
      expect(host).toHaveProp("thumbTintColor", thumb);
      expect(host).toHaveProp("trackColorForFalse", trackOff);
      expect(host).toHaveProp("trackColorForTrue", CAMEL);
    },
  );

  it("reports the new value when toggled", async () => {
    const onValueChange = jest.fn();
    await renderWithProviders(<Switch value onValueChange={onValueChange} />);

    await fireEvent(nativeSwitch(), "change", {
      nativeEvent: { value: false },
    });

    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it("can be disabled", async () => {
    await renderWithProviders(<Switch value={false} disabled />);

    expect(nativeSwitch()).toHaveProp("enabled", false);
    expect(nativeSwitch()).toBeDisabled();
  });

  it("forwards its testID to the native switch", async () => {
    await renderWithProviders(
      <Switch value testID="settings-private-switch" />,
    );

    expect(nativeSwitch()).toHaveProp("testID", "settings-private-switch");
  });
});
