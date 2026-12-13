import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";

import { DateRow } from "@/components/routes/date-row";

const NOW = new Date(2026, 0, 15, 12, 0);

function dateButton(label: string) {
  return screen.getByRole("button", { name: new RegExp(`^Date, ${label}`) });
}

describe("DateRow", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("marks today's date", async () => {
    await render(<DateRow value="2026-01-15" onChange={jest.fn()} />);

    expect(dateButton("Today · 15 Jan 2026")).toBeEnabled();
    expect(screen.getByText("Today · 15 Jan 2026")).toBeOnTheScreen();
    expect(screen.getByText("Change")).toBeOnTheScreen();
  });

  it("opens the Android date dialog and reports the picked day", async () => {
    const onChange = jest.fn();
    await render(<DateRow value="2026-01-10" onChange={onChange} />);

    await fireEvent.press(dateButton("10 Jan 2026"));

    expect(DateTimePickerAndroid.open).toHaveBeenCalledWith({
      value: new Date(2026, 0, 10),
      mode: "date",
      maximumDate: NOW,
      onValueChange: expect.any(Function),
    });
    const [{ onValueChange }] = jest.mocked(DateTimePickerAndroid.open).mock
      .calls[0];
    onValueChange?.(
      { nativeEvent: { timestamp: 0, utcOffset: 0 } } as never,
      new Date(2026, 0, 12, 18, 30),
    );
    expect(onChange).toHaveBeenCalledWith("2026-01-12");
    expect(screen.queryByTestId("datetimepicker")).not.toBeOnTheScreen();
  });

  it("toggles an inline calendar on iOS", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const onChange = jest.fn();
    await render(<DateRow value="2026-01-10" onChange={onChange} />);
    expect(screen.queryByTestId("datetimepicker")).not.toBeOnTheScreen();

    await fireEvent.press(dateButton("10 Jan 2026"));

    const picker = screen.getByTestId("datetimepicker");
    expect(picker.props).toMatchObject({
      value: new Date(2026, 0, 10),
      mode: "date",
      display: "inline",
      maximumDate: NOW,
    });
    expect(DateTimePickerAndroid.open).not.toHaveBeenCalled();

    picker.props.onValueChange({}, new Date(2026, 0, 3));
    expect(onChange).toHaveBeenCalledWith("2026-01-03");

    await fireEvent.press(dateButton("10 Jan 2026"));
    expect(screen.queryByTestId("datetimepicker")).not.toBeOnTheScreen();
  });

  it("cannot be changed while disabled", async () => {
    await render(<DateRow value="2026-01-10" onChange={jest.fn()} disabled />);

    const button = dateButton("10 Jan 2026");
    expect(button).toBeDisabled();

    await fireEvent.press(button);
    expect(DateTimePickerAndroid.open).not.toHaveBeenCalled();
  });
});
