import { act, renderHook } from "@testing-library/react-native";
import {
  Platform,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { KeyboardEvents } from "react-native-keyboard-controller";

import { useStickToBottom } from "@/hooks/useStickToBottom";

type KeyboardEvent =
  | "keyboardWillShow"
  | "keyboardWillHide"
  | "keyboardDidShow"
  | "keyboardDidHide";

let keyboardListeners: Partial<Record<KeyboardEvent, () => void>> = {};
const removeKeyboardListener = jest.fn();

/** The list is inverted: offset 0 is the newest message at the bottom. */
function scrollEvent(offsetY: number, insetTop = 0) {
  return {
    nativeEvent: {
      contentOffset: { x: 0, y: offsetY },
      contentInset: { top: insetTop, bottom: 0, left: 0, right: 0 },
    },
  } as NativeSyntheticEvent<NativeScrollEvent>;
}

type Props = { latestSendAt: number; newestKey: string | undefined };

async function renderStick(
  initialProps: Props = { latestSendAt: 0, newestKey: "m1" },
) {
  const scrollToOffset = jest.fn();
  const listRef = {
    current: { scrollToOffset } as unknown as FlatList<string>,
  };
  const view = await renderHook(
    ({ latestSendAt, newestKey }: Props) =>
      useStickToBottom(listRef, latestSendAt, newestKey),
    { initialProps },
  );
  const scroll = (offsetY: number, insetTop?: number) =>
    act(() =>
      view.result.current.scrollHandlers.onScroll(
        scrollEvent(offsetY, insetTop),
      ),
    );
  const handler = (
    name: Exclude<keyof typeof view.result.current.scrollHandlers, "onScroll">,
  ) => act(() => view.result.current.scrollHandlers[name]());
  return { ...view, scrollToOffset, scroll, handler };
}

async function keyboard(event: KeyboardEvent) {
  await act(() => keyboardListeners[event]?.());
}

beforeEach(() => {
  keyboardListeners = {};
  jest
    .mocked(KeyboardEvents.addListener)
    .mockImplementation((name, listener) => {
      keyboardListeners[name as KeyboardEvent] = listener as () => void;
      return { remove: removeKeyboardListener } as never;
    });
});

describe("useStickToBottom", () => {
  it("starts at the bottom", async () => {
    const { result } = await renderStick();

    expect(result.current.isAtBottom).toBe(true);
  });

  describe("scrollToBottom", () => {
    it("scrolls to the newest message, animated by default", async () => {
      const { result, scrollToOffset } = await renderStick();

      await act(() => result.current.scrollToBottom());

      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: true,
      });
    });

    it("can jump without animation and marks the list as at the bottom", async () => {
      const { result, scrollToOffset, scroll, handler } = await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(500);
      expect(result.current.isAtBottom).toBe(false);

      await act(() => result.current.scrollToBottom(false));

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: false,
      });
    });

    it("scrolls past the top content inset on iOS", async () => {
      jest.replaceProperty(Platform, "OS", "ios");
      const { result, scrollToOffset } = await renderStick();

      await act(() => result.current.onContentInsetChange({ top: 24 }));
      await act(() => result.current.scrollToBottom());

      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: -24,
        animated: true,
      });
    });

    it("ignores the inset on Android", async () => {
      const { result, scrollToOffset } = await renderStick();

      await act(() => result.current.onContentInsetChange({ top: 24 }));
      await act(() => result.current.scrollToBottom());

      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: true,
      });
    });

    it("does nothing before the list is mounted", async () => {
      const listRef = { current: null };
      const { result } = await renderHook(() =>
        useStickToBottom(listRef, 0, undefined),
      );

      await act(() => result.current.scrollToBottom());

      expect(result.current.isAtBottom).toBe(true);
    });
  });

  describe("user scrolling", () => {
    it("leaves the bottom when the user drags the list up", async () => {
      const { result, scroll, handler, scrollToOffset } = await renderStick();

      await handler("onScrollBeginDrag");
      await scroll(300);

      expect(result.current.isAtBottom).toBe(false);
      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it("counts the content inset in the distance", async () => {
      const { result, scroll, handler } = await renderStick();

      await handler("onScrollBeginDrag");
      await scroll(20, 30);

      expect(result.current.isAtBottom).toBe(false);
    });

    it("is back at the bottom within 40 points of it", async () => {
      const { result, scroll, handler } = await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(300);

      await scroll(40);

      expect(result.current.isAtBottom).toBe(true);
    });

    it("stays where the user flung the list", async () => {
      const { result, scroll, handler, scrollToOffset } = await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(30);
      await handler("onScrollEndDrag");
      await handler("onMomentumScrollBegin");
      await scroll(400);

      await handler("onMomentumScrollEnd");

      expect(result.current.isAtBottom).toBe(false);
      expect(scrollToOffset).not.toHaveBeenCalled();
    });
  });

  describe("staying at the bottom", () => {
    it("snaps back when the list drifts up without the user", async () => {
      const { result, scroll, scrollToOffset } = await renderStick();

      await scroll(120);

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: false,
      });
    });

    it("does not snap back for tiny moves", async () => {
      const { scroll, scrollToOffset } = await renderStick();

      await scroll(1);

      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it("does not snap back when the list moves towards the bottom", async () => {
      const { scroll, scrollToOffset, handler } = await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(100);
      await handler("onScrollEndDrag");
      await scroll(30);
      scrollToOffset.mockClear();

      await scroll(20);

      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it("snaps back after a momentum scroll the user did not start", async () => {
      const { scroll, handler, scrollToOffset } = await renderStick();
      await handler("onMomentumScrollBegin");
      // The keyboard kept onScroll from snapping back while the list moved.
      await keyboard("keyboardWillShow");
      await scroll(10);
      await keyboard("keyboardDidShow");
      expect(scrollToOffset).not.toHaveBeenCalled();

      await handler("onMomentumScrollEnd");

      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: false,
      });
    });

    it("does not snap back after a momentum scroll that ended at the bottom", async () => {
      const { handler, scroll, scrollToOffset } = await renderStick();
      await scroll(1);

      await handler("onMomentumScrollBegin");
      await handler("onMomentumScrollEnd");

      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it("does not snap back after a momentum scroll away from the bottom", async () => {
      const { handler, scroll, scrollToOffset, result } = await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(300);
      await handler("onScrollEndDrag");
      await handler("onMomentumScrollBegin");
      await handler("onMomentumScrollEnd");
      expect(result.current.isAtBottom).toBe(false);

      await handler("onMomentumScrollBegin");
      await handler("onMomentumScrollEnd");

      expect(scrollToOffset).not.toHaveBeenCalled();
    });
  });

  describe("keyboard", () => {
    it("ignores scrolls caused by the keyboard moving", async () => {
      const { result, scroll, handler, scrollToOffset } = await renderStick();
      await handler("onScrollBeginDrag");
      await handler("onScrollEndDrag");
      await handler("onMomentumScrollEnd");

      await keyboard("keyboardWillShow");
      await scroll(300);

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it("does not snap back after a momentum scroll while the keyboard moves", async () => {
      const { scroll, handler, scrollToOffset } = await renderStick();
      await keyboard("keyboardWillHide");
      await scroll(300);

      await handler("onMomentumScrollEnd");

      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it.each(["keyboardDidShow", "keyboardDidHide"] as const)(
      "follows the list again after %s",
      async (event) => {
        const { scroll, scrollToOffset } = await renderStick();
        await keyboard("keyboardWillShow");
        await scroll(300);

        await keyboard(event);
        await scroll(600);

        expect(scrollToOffset).toHaveBeenCalledWith({
          offset: 0,
          animated: false,
        });
      },
    );

    it("cancels a pending sync when the keyboard starts moving", async () => {
      const { result, scroll } = await renderStick();
      await act(() => result.current.syncWithNextScroll());

      await keyboard("keyboardWillShow");
      await keyboard("keyboardDidShow");
      await scroll(300);

      expect(result.current.isAtBottom).toBe(true);
    });

    it("stops listening to the keyboard on unmount", async () => {
      const { unmount } = await renderStick();

      await unmount();

      expect(removeKeyboardListener).toHaveBeenCalledTimes(4);
    });
  });

  describe("syncWithNextScroll", () => {
    it("takes the next scroll position as is, without snapping back", async () => {
      const { result, scroll, scrollToOffset } = await renderStick();

      await act(() => result.current.syncWithNextScroll());
      await scroll(300);

      expect(result.current.isAtBottom).toBe(false);
      expect(scrollToOffset).not.toHaveBeenCalled();
    });

    it("applies to one scroll only", async () => {
      const { result, scroll, scrollToOffset } = await renderStick();
      await act(() => result.current.syncWithNextScroll());
      await scroll(1);

      await scroll(300);

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: false,
      });
    });

    it("is cancelled by a new newest message", async () => {
      const { result, scroll, rerender, scrollToOffset } = await renderStick();
      await act(() => result.current.syncWithNextScroll());

      await rerender({ latestSendAt: 0, newestKey: "m2" });
      await scroll(300);

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).toHaveBeenCalled();
    });

    it("is cancelled when the user starts dragging", async () => {
      const { result, scroll, handler, scrollToOffset } = await renderStick();
      await act(() => result.current.syncWithNextScroll());

      await handler("onScrollBeginDrag");
      await handler("onScrollEndDrag");
      await handler("onMomentumScrollEnd");
      await scroll(300);

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: false,
      });
    });
  });

  describe("sending", () => {
    it("returns to the bottom when the user sends a message", async () => {
      const { result, scroll, handler, rerender } = await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(300);
      expect(result.current.isAtBottom).toBe(false);

      await rerender({ latestSendAt: 1000, newestKey: "m1" });

      expect(result.current.isAtBottom).toBe(true);
    });

    it("treats the drag as over once the user sends", async () => {
      const { result, scroll, handler, rerender, scrollToOffset } =
        await renderStick();
      await handler("onScrollBeginDrag");
      await scroll(10);

      await rerender({ latestSendAt: 1000, newestKey: "m1" });
      await scroll(300);

      expect(result.current.isAtBottom).toBe(true);
      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 0,
        animated: false,
      });
    });

    it("does nothing for an older send time", async () => {
      const { result, scroll, handler, rerender } = await renderStick({
        latestSendAt: 1000,
        newestKey: "m1",
      });
      await handler("onScrollBeginDrag");
      await scroll(300);

      await rerender({ latestSendAt: 500, newestKey: "m1" });

      expect(result.current.isAtBottom).toBe(false);
    });
  });
});
