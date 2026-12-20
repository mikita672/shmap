import { cssInterop } from "nativewind";
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
} from "react-native-keyboard-controller";

cssInterop(KeyboardAvoidingView, { className: "style" });
cssInterop(KeyboardAwareScrollView, {
  className: "style",
  contentContainerClassName: "contentContainerStyle",
});

export { KeyboardAvoidingView, KeyboardAwareScrollView };
