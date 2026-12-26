import { cssInterop } from "nativewind";
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
  useKeyboardState,
} from "react-native-keyboard-controller";

cssInterop(KeyboardAvoidingView, { className: "style" });
cssInterop(KeyboardAwareScrollView, {
  className: "style",
  contentContainerClassName: "contentContainerStyle",
});

export { KeyboardAvoidingView, KeyboardAwareScrollView, useKeyboardState };
