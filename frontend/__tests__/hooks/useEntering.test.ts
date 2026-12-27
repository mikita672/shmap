import { renderHook } from "@testing-library/react-native";
import { FadeIn, useReducedMotion } from "react-native-reanimated";

import { useEntering } from "@/hooks/useEntering";

jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useReducedMotion: jest.fn(),
}));

const FADE = FadeIn.duration(200);
const mockedUseReducedMotion = jest.mocked(useReducedMotion);

describe("useEntering", () => {
  it("returns the animation when the system animations are on", async () => {
    mockedUseReducedMotion.mockReturnValue(false);

    const { result } = await renderHook(() => useEntering(FADE));

    expect(result.current).toBe(FADE);
  });

  it("returns nothing when the user turned the system animations off", async () => {
    mockedUseReducedMotion.mockReturnValue(true);

    const { result } = await renderHook(() => useEntering(FADE));

    expect(result.current).toBeUndefined();
  });
});
