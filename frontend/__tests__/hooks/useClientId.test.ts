import { renderHook } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";

import { useClientId } from "@/hooks/useClientId";

jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));

let uuid = 0;
beforeEach(() => {
  uuid = 0;
  jest.mocked(Crypto.randomUUID).mockImplementation(() => `client-${++uuid}`);
});

describe("useClientId", () => {
  it("gives the same payload the same key", async () => {
    const { result } = await renderHook(() => useClientId());

    const first = result.current.clientIdFor({ name: "Walk" });
    const second = result.current.clientIdFor({ name: "Walk" });

    expect(first).toBe("client-1");
    expect(second).toBe("client-1");
    expect(Crypto.randomUUID).toHaveBeenCalledTimes(1);
  });

  it("ignores key order and undefined fields", async () => {
    const { result } = await renderHook(() => useClientId());

    const first = result.current.clientIdFor({ name: "Walk", mode: "WALKING" });
    const second = result.current.clientIdFor({
      mode: "WALKING",
      name: "Walk",
      message: undefined,
    });

    expect(second).toBe(first);
  });

  it("gives a changed payload a new key", async () => {
    const { result } = await renderHook(() => useClientId());

    const first = result.current.clientIdFor({ name: "Walk" });
    const second = result.current.clientIdFor({ name: "Evening walk" });

    expect(first).toBe("client-1");
    expect(second).toBe("client-2");
  });

  it("remembers only the last payload", async () => {
    const { result } = await renderHook(() => useClientId());

    result.current.clientIdFor({ name: "Walk" });
    result.current.clientIdFor({ name: "Evening walk" });

    expect(result.current.clientIdFor({ name: "Walk" })).toBe("client-3");
  });

  it("gives the same payload a new key after a reset", async () => {
    const { result } = await renderHook(() => useClientId());

    const first = result.current.clientIdFor({ name: "Walk" });
    result.current.reset();
    const second = result.current.clientIdFor({ name: "Walk" });

    expect(first).toBe("client-1");
    expect(second).toBe("client-2");
  });

  it("keeps the key across renders", async () => {
    const { result, rerender } = await renderHook(() => useClientId());

    const first = result.current.clientIdFor({ name: "Walk" });
    await rerender({});

    expect(result.current.clientIdFor({ name: "Walk" })).toBe(first);
  });

  it("keeps a separate key in each hook", async () => {
    const { result } = await renderHook(() => ({
      route: useClientId(),
      stop: useClientId(),
    }));

    const route = result.current.route.clientIdFor({ name: "Walk" });
    const stop = result.current.stop.clientIdFor({ name: "Walk" });

    expect(route).toBe("client-1");
    expect(stop).toBe("client-2");
  });
});
