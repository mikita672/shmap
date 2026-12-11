import { AVATAR_LIMITS, validateAvatar } from "@/lib/validation/avatar";

const MB = 1024 * 1024;

describe("validateAvatar", () => {
  it("allows avatars up to 5 MB", () => {
    expect(AVATAR_LIMITS.maxSizeBytes).toBe(5 * MB);
  });

  it.each(["image/jpeg", "image/png", "image/webp"])(
    "accepts %s",
    (contentType) => {
      expect(validateAvatar(contentType, 200_000)).toBeUndefined();
    },
  );

  it.each([
    "image/gif",
    "image/heic",
    "image/jpg",
    "IMAGE/JPEG",
    "application/pdf",
    "",
  ])("rejects the content type %j", (contentType) => {
    expect(validateAvatar(contentType, 200_000)).toBe(
      "Avatar must be a JPEG, PNG or WebP image",
    );
  });

  it("checks the content type before the size", () => {
    expect(validateAvatar("image/gif", 0)).toBe(
      "Avatar must be a JPEG, PNG or WebP image",
    );
  });

  it.each([0, -1])("rejects an image of %i bytes as unreadable", (size) => {
    expect(validateAvatar("image/png", size)).toBe(
      "Couldn't read the selected image",
    );
  });

  it.each([
    [1, undefined],
    [5 * MB, undefined],
    [5 * MB + 1, "Avatar must be at most 5 MB"],
  ])("for %i bytes returns %j", (size, expected) => {
    expect(validateAvatar("image/jpeg", size)).toBe(expected);
  });
});
