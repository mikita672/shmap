/**
 * Jest mock for @react-native-community/datetimepicker. The real module needs the native
 * 'RNCDatePicker' TurboModule at import time. The inline picker renders a host <View>
 * (testID "datetimepicker") that keeps its props, so tests can call `onChange` / read
 * `value`; the Android dialog API is a set of jest.fn()s.
 */
import React from "react";
import { View } from "react-native";

type PickerProps = Record<string, unknown> & { testID?: string };

export default function DateTimePicker(props: PickerProps) {
  return <View {...props} testID={props.testID ?? "datetimepicker"} />;
}

export const DateTimePickerAndroid = {
  open: jest.fn(),
  dismiss: jest.fn(),
};
