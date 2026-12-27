import {
  useReducedMotion,
  type EntryOrExitLayoutType,
} from "react-native-reanimated";

export function useEntering(animation: EntryOrExitLayoutType) {
  const reducedMotion = useReducedMotion();
  return reducedMotion ? undefined : animation;
}
