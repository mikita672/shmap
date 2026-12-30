import {
  peekRouteFocus,
  setRouteFocus,
  takeRouteFocus,
} from "@/lib/route-focus";

describe("route focus", () => {
  afterEach(() => {
    // Drain any focus a test left behind.
    takeRouteFocus(300);
    takeRouteFocus(301);
  });

  it("returns null when no focus was set", () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh module state
      const fresh: typeof import("@/lib/route-focus") = require("@/lib/route-focus");
      expect(fresh.takeRouteFocus(300)).toBeNull();
    });
  });

  it("returns the point set for the same route once", () => {
    setRouteFocus(300, [21.0122, 52.2297]);

    expect(takeRouteFocus(300)).toEqual([21.0122, 52.2297]);
    expect(takeRouteFocus(300)).toBeNull();
  });

  it("can be looked at without using it up", () => {
    setRouteFocus(300, [21.0122, 52.2297]);

    expect(peekRouteFocus(300)).toEqual([21.0122, 52.2297]);
    expect(peekRouteFocus(300)).toEqual([21.0122, 52.2297]);
    expect(takeRouteFocus(300)).toEqual([21.0122, 52.2297]);
    expect(peekRouteFocus(300)).toBeNull();
  });

  it("keeps the focus when another route asks for it", () => {
    setRouteFocus(300, [21.0122, 52.2297]);

    expect(peekRouteFocus(301)).toBeNull();
    expect(takeRouteFocus(301)).toBeNull();
    expect(takeRouteFocus(300)).toEqual([21.0122, 52.2297]);
  });

  it("replaces an earlier focus with the latest one", () => {
    setRouteFocus(300, [21.0122, 52.2297]);
    setRouteFocus(301, [19.945, 50.0647]);

    expect(takeRouteFocus(300)).toBeNull();
    expect(takeRouteFocus(301)).toEqual([19.945, 50.0647]);
  });
});
