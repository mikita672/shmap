import { fetch } from "expo/fetch";

import { EventStreamError, readEventStream } from "@/lib/api/events";

/** A Response-like object whose body streams the given chunks, then ends or fails. */
function streamResponse(
  chunks: string[],
  {
    status = 200,
    failWith,
  }: { status?: number; failWith?: () => unknown } = {},
) {
  const encoder = new TextEncoder();
  let index = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(encoder.encode(chunks[index]));
        index += 1;
      } else if (failWith) {
        controller.error(failWith());
      } else {
        controller.close();
      }
    },
  });
  return { ok: status >= 200 && status < 300, status, body };
}

function respondWith(response: unknown): void {
  jest
    .mocked(fetch)
    .mockResolvedValueOnce(response as Awaited<ReturnType<typeof fetch>>);
}

describe("readEventStream", () => {
  it("opens the events endpoint with the token and the abort signal", async () => {
    respondWith(streamResponse([]));
    const controller = new AbortController();

    await readEventStream({
      token: "access-1",
      signal: controller.signal,
      onEvent: jest.fn(),
    });

    expect(fetch).toHaveBeenCalledWith("https://api.shmap.test/api/v1/events", {
      headers: {
        Accept: "text/event-stream",
        Authorization: "Bearer access-1",
      },
      signal: controller.signal,
    });
  });

  it("passes each server-sent event to onEvent", async () => {
    respondWith(
      streamResponse([
        'event: chat.message\nid: 10\ndata: {"chatId":7}\n\n',
        'event: chat.read\ndata: {"chatId":7,"messageId":10}\n\n',
      ]),
    );
    const onEvent = jest.fn();

    await readEventStream({ token: "t", onEvent });

    expect(onEvent.mock.calls).toEqual([
      [{ event: "chat.message", id: "10", data: '{"chatId":7}' }],
      [
        {
          event: "chat.read",
          id: undefined,
          data: '{"chatId":7,"messageId":10}',
        },
      ],
    ]);
  });

  it("joins an event split across chunks, and several events in one chunk", async () => {
    respondWith(
      streamResponse([
        "event: chat.mes",
        'sage\ndata: {"chat',
        'Id":1}\n',
        '\nevent: chat.added\ndata: {"chatId":2}\n\nevent: chat.changed\ndata: {"chatId":3}\n\n',
      ]),
    );
    const onEvent = jest.fn();

    await readEventStream({ token: "t", onEvent });

    expect(
      onEvent.mock.calls.map(([event]) => [event.event, event.data]),
    ).toEqual([
      ["chat.message", '{"chatId":1}'],
      ["chat.added", '{"chatId":2}'],
      ["chat.changed", '{"chatId":3}'],
    ]);
  });

  it("decodes multi-byte characters split between chunks", async () => {
    const bytes = new TextEncoder().encode('data: {"text":"zażółć"}\n\n');
    const splitAt = bytes.indexOf(0xc5) + 1; // inside the two bytes of "ż"
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, splitAt));
        controller.enqueue(bytes.slice(splitAt));
        controller.close();
      },
    });
    respondWith({ ok: true, status: 200, body });
    const onEvent = jest.fn();

    await readEventStream({ token: "t", onEvent });

    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ data: '{"text":"zażółć"}' }),
    );
  });

  it("passes comments (keep-alive pings) to onComment", async () => {
    respondWith(streamResponse([":ping\n\n", 'data: {"x":1}\n\n']));
    const onEvent = jest.fn();
    const onComment = jest.fn();

    await readEventStream({ token: "t", onEvent, onComment });

    expect(onComment).toHaveBeenCalledWith("ping");
    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("ignores comments when no onComment is given", async () => {
    respondWith(streamResponse([":ping\n\n"]));
    const onEvent = jest.fn();

    await expect(
      readEventStream({ token: "t", onEvent }),
    ).resolves.toBeUndefined();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it.each([401, 403, 500, 503])(
    "rejects with an EventStreamError for a %i response",
    async (status) => {
      respondWith(streamResponse([], { status }));
      const onEvent = jest.fn();

      const error = await readEventStream({ token: "t", onEvent }).catch(
        (e: unknown) => e,
      );

      expect(error).toBeInstanceOf(EventStreamError);
      expect(error).toMatchObject({
        name: "EventStreamError",
        status,
        message: `Event stream failed with status ${status}`,
      });
      expect(onEvent).not.toHaveBeenCalled();
    },
  );

  it("resolves without events when the response has no body", async () => {
    respondWith({ ok: true, status: 200, body: null });
    const onEvent = jest.fn();

    await expect(
      readEventStream({ token: "t", onEvent }),
    ).resolves.toBeUndefined();
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("rejects when the request itself fails", async () => {
    jest
      .mocked(fetch)
      .mockRejectedValueOnce(new TypeError("Network request failed"));

    await expect(
      readEventStream({ token: "t", onEvent: jest.fn() }),
    ).rejects.toThrow("Network request failed");
  });

  it("resolves quietly when the stream fails after the caller aborted", async () => {
    const controller = new AbortController();
    respondWith(
      streamResponse(['data: {"x":1}\n\n'], {
        failWith: () => {
          controller.abort();
          return new DOMException("The operation was aborted.", "AbortError");
        },
      }),
    );
    const onEvent = jest.fn();

    await expect(
      readEventStream({ token: "t", signal: controller.signal, onEvent }),
    ).resolves.toBeUndefined();
    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("rejects when the stream fails while the signal is not aborted", async () => {
    const controller = new AbortController();
    respondWith(
      streamResponse([], { failWith: () => new Error("connection reset") }),
    );

    await expect(
      readEventStream({
        token: "t",
        signal: controller.signal,
        onEvent: jest.fn(),
      }),
    ).rejects.toThrow("connection reset");
  });

  it("rejects when the stream fails and no signal was given", async () => {
    respondWith(
      streamResponse(['data: {"x":1}\n\n'], {
        failWith: () => new Error("reset"),
      }),
    );
    const onEvent = jest.fn();

    await expect(readEventStream({ token: "t", onEvent })).rejects.toThrow(
      "reset",
    );
    expect(onEvent).toHaveBeenCalledTimes(1);
  });
});
