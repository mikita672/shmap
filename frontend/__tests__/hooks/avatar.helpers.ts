/**
 * Device-module mocks for the avatar upload flow (useUploadAvatar → lib/avatar-image →
 * expo-image-manipulator, and the temporary expo-file-system File):
 *
 *   jest.mock("expo-image-manipulator", () => require("./avatar.helpers").imageManipulatorMock);
 *   jest.mock("expo-file-system", () => require("./avatar.helpers").fileSystemMock);
 *   beforeEach(() => { mockProcessedImage(); mockTemporaryFile(); });
 */
import type { ImagePickerAsset } from "expo-image-picker";

export const imageManipulatorMock = {
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
};

export const fileSystemMock = { File: jest.fn() };

export const PROCESSED_URI = "file:///cache/ImageManipulator/avatar.jpg";

export function makeAsset(
  overrides: Partial<ImagePickerAsset> = {},
): ImagePickerAsset {
  return {
    uri: "file:///picker/IMG_0001.HEIC",
    width: 3024,
    height: 4032,
    mimeType: "image/heic",
    ...overrides,
  } as ImagePickerAsset;
}

/** The manipulator renders a 640 px image and saves it as JPEG at PROCESSED_URI. */
export function mockProcessedImage() {
  const image = {
    width: 480,
    height: 640,
    saveAsync: jest.fn(async () => ({
      uri: PROCESSED_URI,
      width: 480,
      height: 640,
    })),
    release: jest.fn(),
  };
  const context = {
    renderAsync: jest.fn(async () => image),
    resize: jest.fn(),
    release: jest.fn(),
  };
  context.resize.mockReturnValue(context);
  imageManipulatorMock.ImageManipulator.manipulate.mockReturnValue(context);
  return { context, image };
}

/** The manipulator cannot decode the picked file. */
export function mockUnreadableImage(
  error = new Error("Unsupported image format"),
) {
  const context = {
    renderAsync: jest.fn(async () => {
      throw error;
    }),
    resize: jest.fn(),
    release: jest.fn(),
  };
  imageManipulatorMock.ImageManipulator.manipulate.mockReturnValue(context);
  return { context };
}

export interface TemporaryFileOptions {
  size?: number;
  exists?: boolean;
  deleteError?: Error;
}

/** Every `new File(uri)` returns a fake file with the given size; returns its delete mock. */
export function mockTemporaryFile({
  size = 48_000,
  exists = true,
  deleteError,
}: TemporaryFileOptions = {}) {
  const remove = jest.fn(() => {
    if (deleteError) throw deleteError;
  });
  fileSystemMock.File.mockImplementation((uri: string) => ({
    uri,
    size,
    exists,
    delete: remove,
  }));
  return { delete: remove };
}
