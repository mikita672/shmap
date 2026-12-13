import { enqueuePermissionRequest } from "@/lib/permission-queue";
import { flushPromises } from "@/test/utils";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("enqueuePermissionRequest", () => {
  it("resolves with the request's result", async () => {
    await expect(enqueuePermissionRequest(async () => "granted")).resolves.toBe(
      "granted",
    );
  });

  it("starts a request only after the previous one has finished", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const events: string[] = [];

    const firstResult = enqueuePermissionRequest(() => {
      events.push("first started");
      return first.promise;
    });
    const secondResult = enqueuePermissionRequest(() => {
      events.push("second started");
      return second.promise;
    });
    await flushPromises();

    expect(events).toEqual(["first started"]);

    first.resolve("location");
    await expect(firstResult).resolves.toBe("location");
    await flushPromises();

    expect(events).toEqual(["first started", "second started"]);

    second.resolve("notifications");
    await expect(secondResult).resolves.toBe("notifications");
  });

  it("runs queued requests in the order they were added", async () => {
    const order: number[] = [];
    const gates = [deferred<void>(), deferred<void>(), deferred<void>()];

    const results = gates.map((gate, index) =>
      enqueuePermissionRequest(async () => {
        order.push(index);
        await gate.promise;
        return index;
      }),
    );
    // Release them in reverse: each still waits for its predecessor.
    gates[2].resolve();
    gates[1].resolve();
    await flushPromises();
    expect(order).toEqual([0]);

    gates[0].resolve();

    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2]);
    expect(order).toEqual([0, 1, 2]);
  });

  it("rejects a failed request without blocking the next one", async () => {
    const failing = deferred<string>();
    const failed = enqueuePermissionRequest(() => failing.promise);
    const next = jest.fn(async () => "next");
    const nextResult = enqueuePermissionRequest(next);

    failing.reject(new Error("permission dialog crashed"));

    await expect(failed).rejects.toThrow("permission dialog crashed");
    await expect(nextResult).resolves.toBe("next");
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("rejects a request that throws synchronously and keeps the queue going", async () => {
    const failed = enqueuePermissionRequest((): Promise<string> => {
      throw new Error("sync failure");
    });

    await expect(failed).rejects.toThrow("sync failure");
    await expect(enqueuePermissionRequest(async () => "after")).resolves.toBe(
      "after",
    );
  });
});
