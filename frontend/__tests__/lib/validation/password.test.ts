import {
  PASSWORD_LIMITS,
  validateNewPassword,
  validatePasswordChange,
} from "@/lib/validation/password";

const LENGTH_ERROR = "Password must be between 8 and 72 characters";

describe("validateNewPassword", () => {
  it("allows 8 to 72 characters and at most 72 UTF-8 bytes", () => {
    expect(PASSWORD_LIMITS).toEqual({
      minLength: 8,
      maxLength: 72,
      maxBytes: 72,
    });
  });

  it.each([
    ["8 characters", "a".repeat(8)],
    ["72 characters", "a".repeat(72)],
    ["Polish letters within 72 bytes", "zażółćgęśląjaźń"],
  ])("accepts %s", (_, password) => {
    expect(validateNewPassword(password)).toBeUndefined();
  });

  it.each([
    ["an empty password", ""],
    ["7 characters", "a".repeat(7)],
    ["73 characters", "a".repeat(73)],
  ])("rejects %s with the length message", (_, password) => {
    expect(validateNewPassword(password)).toBe(LENGTH_ERROR);
  });

  it.each([
    // 37 two-byte letters: 37 characters, 74 bytes.
    ["two-byte letters over 72 bytes", "ż".repeat(37)],
    // 4 emoji are 8 UTF-16 units but 16 bytes; 19 of them are 76 bytes.
    ["emoji over 72 bytes", "😀".repeat(19)],
  ])("rejects %s as too long", (_, password) => {
    expect(validateNewPassword(password)).toBe("Password is too long");
  });

  it("accepts exactly 72 bytes", () => {
    expect(validateNewPassword("ż".repeat(36))).toBeUndefined();
  });

  it("counts UTF-16 units for the length, like the backend", () => {
    // 4 emoji are 8 UTF-16 code units, so they pass the minimum length.
    expect(validateNewPassword("😀".repeat(4))).toBeUndefined();
    expect(validateNewPassword("😀".repeat(3))).toBe(LENGTH_ERROR);
  });
});

describe("validatePasswordChange", () => {
  const valid = {
    currentPassword: "old-password",
    newPassword: "new-password",
    confirmPassword: "new-password",
  };

  it("returns no errors for a valid change", () => {
    expect(validatePasswordChange(valid)).toEqual({});
  });

  it("requires the current password", () => {
    expect(validatePasswordChange({ ...valid, currentPassword: "" })).toEqual({
      currentPassword: "Current password is required",
    });
  });

  it("requires the new password", () => {
    expect(
      validatePasswordChange({
        ...valid,
        newPassword: "",
        confirmPassword: "",
      }),
    ).toEqual({ newPassword: "New password is required" });
  });

  it("reports the length of a short new password", () => {
    expect(
      validatePasswordChange({
        ...valid,
        newPassword: "short",
        confirmPassword: "short",
      }),
    ).toEqual({ newPassword: LENGTH_ERROR });
  });

  it("reports a new password over the byte limit", () => {
    const long = "ż".repeat(40);
    expect(
      validatePasswordChange({
        ...valid,
        newPassword: long,
        confirmPassword: long,
      }),
    ).toEqual({ newPassword: "Password is too long" });
  });

  it("requires the new password to differ from the current one", () => {
    expect(
      validatePasswordChange({
        currentPassword: "same-password",
        newPassword: "same-password",
        confirmPassword: "same-password",
      }),
    ).toEqual({
      newPassword: "New password must be different from the current password",
    });
  });

  it("requires the confirmation to match", () => {
    expect(
      validatePasswordChange({ ...valid, confirmPassword: "new-passwort" }),
    ).toEqual({
      confirmPassword: "Passwords do not match",
    });
  });

  it("reports every problem at once", () => {
    expect(
      validatePasswordChange({
        currentPassword: "",
        newPassword: "short",
        confirmPassword: "",
      }),
    ).toEqual({
      currentPassword: "Current password is required",
      newPassword: LENGTH_ERROR,
      confirmPassword: "Passwords do not match",
    });
  });
});
