import {
  ImageManipulator,
  type ImageRef,
  SaveFormat,
} from "expo-image-manipulator";

const AVATAR_MAX_PX = 640;
const AVATAR_JPEG_QUALITY = 0.8;
const AVATAR_PROCESSING_ERROR = "Couldn't process this photo. Try another one.";

export interface PreparedAvatarImage {
  uri: string;
  contentType: "image/jpeg";
}

function longerSideWithin(width: number, height: number, max: number) {
  if (Math.max(width, height) <= max) {
    return null;
  }
  return width >= height ? { width: max } : { height: max };
}

export async function prepareAvatarImage(
  uri: string,
): Promise<PreparedAvatarImage> {
  try {
    return await renderAvatarJpeg(uri);
  } catch (error) {
    throw new Error(AVATAR_PROCESSING_ERROR, { cause: error });
  }
}

async function renderAvatarJpeg(uri: string): Promise<PreparedAvatarImage> {
  const context = ImageManipulator.manipulate(uri);
  const rendered: ImageRef[] = [];
  try {
    let image = await context.renderAsync();
    rendered.push(image);

    const size = longerSideWithin(image.width, image.height, AVATAR_MAX_PX);
    if (size) {
      image = await context.resize(size).renderAsync();
      rendered.push(image);
    }

    const result = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: AVATAR_JPEG_QUALITY,
    });
    return { uri: result.uri, contentType: "image/jpeg" };
  } finally {
    for (const ref of rendered) {
      ref.release();
    }
    context.release();
  }
}
