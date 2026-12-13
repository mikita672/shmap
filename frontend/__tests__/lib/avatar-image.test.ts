import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { prepareAvatarImage } from "@/lib/avatar-image";

// The native image manipulator: each test describes the images it renders.
jest.mock("expo-image-manipulator", () => ({
  ...jest.requireActual("expo-image-manipulator"),
  ImageManipulator: { manipulate: jest.fn() },
}));

const PROCESSING_ERROR = "Couldn't process this photo. Try another one.";

interface FakeImage {
  width: number;
  height: number;
  saveAsync: jest.Mock;
  release: jest.Mock;
}

function fakeImage(
  width: number,
  height: number,
  savedUri = "file:///cache/avatar.jpg",
) {
  return {
    width,
    height,
    saveAsync: jest.fn(async () => ({ uri: savedUri, width, height })),
    release: jest.fn(),
  } satisfies FakeImage;
}

interface FakeContext {
  renderAsync: jest.Mock<Promise<FakeImage>, []>;
  resize: jest.Mock<FakeContext, [object]>;
  release: jest.Mock;
}

/** A manipulator context whose renders return the given images (or errors) in order. */
function fakeContext(...renders: (FakeImage | Error)[]): FakeContext {
  const context: FakeContext = {
    renderAsync: jest.fn(async () => {
      const next = renders.shift();
      if (!next || next instanceof Error)
        throw next ?? new Error("No more renders");
      return next;
    }),
    resize: jest.fn((_size: object) => context),
    release: jest.fn(),
  };
  jest
    .mocked(ImageManipulator.manipulate)
    .mockReturnValue(
      context as unknown as ReturnType<typeof ImageManipulator.manipulate>,
    );
  return context;
}

describe("prepareAvatarImage", () => {
  it("re-encodes a small photo as JPEG without resizing it", async () => {
    const image = fakeImage(480, 640);
    const context = fakeContext(image);

    await expect(prepareAvatarImage("file:///photo.png")).resolves.toEqual({
      uri: "file:///cache/avatar.jpg",
      contentType: "image/jpeg",
    });

    expect(ImageManipulator.manipulate).toHaveBeenCalledWith(
      "file:///photo.png",
    );
    expect(context.resize).not.toHaveBeenCalled();
    expect(image.saveAsync).toHaveBeenCalledWith({
      format: SaveFormat.JPEG,
      compress: 0.8,
    });
    expect(image.release).toHaveBeenCalledTimes(1);
    expect(context.release).toHaveBeenCalledTimes(1);
  });

  it("keeps a photo whose longer side is exactly 640 px", async () => {
    const context = fakeContext(fakeImage(640, 640));

    await prepareAvatarImage("file:///photo.jpg");

    expect(context.resize).not.toHaveBeenCalled();
  });

  it.each([
    ["a landscape photo", 1280, 960, { width: 640 }],
    ["a portrait photo", 960, 1280, { height: 640 }],
    ["a square photo", 1000, 1000, { width: 640 }],
    ["a photo 1 px too wide", 641, 10, { width: 640 }],
  ])(
    "shrinks %s to 640 px on its longer side",
    async (_, width, height, size) => {
      const original = fakeImage(width, height, "file:///cache/original.jpg");
      const resized = fakeImage(640, 480, "file:///cache/resized.jpg");
      const context = fakeContext(original, resized);

      await expect(prepareAvatarImage("file:///photo.jpg")).resolves.toEqual({
        uri: "file:///cache/resized.jpg",
        contentType: "image/jpeg",
      });

      expect(context.resize).toHaveBeenCalledWith(size);
      expect(original.saveAsync).not.toHaveBeenCalled();
      expect(resized.saveAsync).toHaveBeenCalledWith({
        format: SaveFormat.JPEG,
        compress: 0.8,
      });
      expect(original.release).toHaveBeenCalledTimes(1);
      expect(resized.release).toHaveBeenCalledTimes(1);
      expect(context.release).toHaveBeenCalledTimes(1);
    },
  );

  it("fails with a friendly message and the cause when the photo cannot be read", async () => {
    const cause = new Error("Unsupported image");
    const context = fakeContext(cause);

    const error = await prepareAvatarImage("file:///photo.heic").catch(
      (e: unknown) => e,
    );

    expect(error).toEqual(new Error(PROCESSING_ERROR));
    expect((error as Error).cause).toBe(cause);
    expect(context.release).toHaveBeenCalledTimes(1);
  });

  it("releases the first render when resizing fails", async () => {
    const original = fakeImage(4000, 3000);
    const context = fakeContext(original, new Error("Out of memory"));

    await expect(prepareAvatarImage("file:///photo.jpg")).rejects.toThrow(
      PROCESSING_ERROR,
    );

    expect(original.release).toHaveBeenCalledTimes(1);
    expect(context.release).toHaveBeenCalledTimes(1);
  });

  it("releases the renders when saving fails", async () => {
    const image = fakeImage(300, 300);
    image.saveAsync.mockRejectedValueOnce(new Error("Disk full"));
    const context = fakeContext(image);

    await expect(prepareAvatarImage("file:///photo.jpg")).rejects.toThrow(
      PROCESSING_ERROR,
    );

    expect(image.release).toHaveBeenCalledTimes(1);
    expect(context.release).toHaveBeenCalledTimes(1);
  });

  it("fails with the friendly message when the manipulator cannot open the photo", async () => {
    const cause = new Error("Invalid URI");
    jest.mocked(ImageManipulator.manipulate).mockImplementationOnce(() => {
      throw cause;
    });

    const error = await prepareAvatarImage("not-a-uri").catch(
      (e: unknown) => e,
    );

    expect(error).toEqual(new Error(PROCESSING_ERROR));
    expect((error as Error).cause).toBe(cause);
  });
});
