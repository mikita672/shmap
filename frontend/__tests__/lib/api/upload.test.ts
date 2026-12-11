import { fetch } from "expo/fetch";
import { File } from "expo-file-system";

import { uploadFile } from "@/lib/api/upload";

// expo-file-system's File wraps a native file handle; here it only records its URI.
jest.mock("expo-file-system", () => ({
  File: jest.fn(function MockFile(this: { uri: string }, uri: string) {
    this.uri = uri;
  }),
}));

function respondWith(response: { ok: boolean; status: number }): void {
  jest
    .mocked(fetch)
    .mockResolvedValueOnce(response as Awaited<ReturnType<typeof fetch>>);
}

describe("uploadFile", () => {
  it("PUTs the local file to the upload URL with its content type", async () => {
    respondWith({ ok: true, status: 200 });

    await expect(
      uploadFile(
        "https://storage.test/upload?sig=1",
        "file:///cache/avatar.jpg",
        "image/jpeg",
      ),
    ).resolves.toBeUndefined();

    expect(File).toHaveBeenCalledWith("file:///cache/avatar.jpg");
    expect(fetch).toHaveBeenCalledWith("https://storage.test/upload?sig=1", {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: expect.objectContaining({ uri: "file:///cache/avatar.jpg" }),
    });
    const [, init] = jest.mocked(fetch).mock.calls[0];
    expect(init?.body).toBeInstanceOf(File);
  });

  it.each([403, 413, 500])(
    "throws when the storage answers %i",
    async (status) => {
      respondWith({ ok: false, status });

      await expect(
        uploadFile(
          "https://storage.test/upload",
          "file:///cache/a.jpg",
          "image/jpeg",
        ),
      ).rejects.toThrow(`Upload failed with status ${status}`);
    },
  );

  it("rejects when the request fails", async () => {
    jest
      .mocked(fetch)
      .mockRejectedValueOnce(new TypeError("Network request failed"));

    await expect(
      uploadFile(
        "https://storage.test/upload",
        "file:///cache/a.jpg",
        "image/jpeg",
      ),
    ).rejects.toThrow("Network request failed");
  });
});
