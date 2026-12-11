import {
  PROFILE_LIMITS,
  isValidUsername,
  mapServerProfileErrors,
  validateProfile,
  validateProfileField,
  type EditableProfile,
} from "@/lib/validation/profile";

const valid: EditableProfile = {
  firstName: "Anna",
  lastName: "Nowak",
  username: "anna.nowak",
  email: "anna@example.com",
  bio: "",
};

describe("PROFILE_LIMITS", () => {
  it("matches the backend limits", () => {
    expect(PROFILE_LIMITS).toEqual({
      nameMaxLength: 50,
      usernameMinLength: 3,
      usernameMaxLength: 30,
      bioMaxLength: 160,
      emailMaxLength: 254,
    });
  });
});

describe("isValidUsername", () => {
  it.each([
    ["abc", true],
    ["a".repeat(30), true],
    ["Anna_Nowak.1-2", true],
    ["ab", false],
    ["a".repeat(31), false],
    ["anna nowak", false],
    ["anna@", false],
    ["żaba", false],
    ["", false],
  ])("returns %s for %j", (value, expected) => {
    expect(isValidUsername(value)).toBe(expected);
  });
});

describe("validateProfileField", () => {
  it.each([
    ["firstName", "", "First name is required"],
    ["firstName", "   ", "First name is required"],
    ["firstName", "a".repeat(51), "First name must be at most 50 characters"],
    ["firstName", ` ${"a".repeat(50)} `, undefined],
    ["firstName", "Żaneta", undefined],
    ["lastName", "", "Last name is required"],
    ["lastName", "a".repeat(51), "Last name must be at most 50 characters"],
    ["lastName", "a".repeat(50), undefined],
    ["username", "", "Username is required"],
    ["username", "ab", "Username must be between 3 and 30 characters"],
    [
      "username",
      "a".repeat(31),
      "Username must be between 3 and 30 characters",
    ],
    [
      "username",
      "anna nowak",
      "Username can only contain letters, numbers, underscores, dots, or hyphens",
    ],
    ["username", "  anna  ", undefined],
    ["email", "", "Email is required"],
    [
      "email",
      `${"a".repeat(243)}@example.com`,
      "Email must be at most 254 characters",
    ],
    ["email", `${"a".repeat(242)}@example.com`, undefined],
    ["email", "anna", "Please provide a valid email address"],
    ["email", "anna@example", "Please provide a valid email address"],
    ["email", "an na@example.com", "Please provide a valid email address"],
    ["email", " anna@example.com ", undefined],
    ["bio", "", undefined],
    ["bio", "a".repeat(160), undefined],
    ["bio", "a".repeat(161), "Bio must be at most 160 characters"],
    ["bio", ` ${"a".repeat(160)} `, undefined],
  ] as const)("%s %j → %j", (field, value, expected) => {
    expect(validateProfileField(field, value)).toBe(expected);
  });
});

describe("validateProfile", () => {
  it("returns no errors for a valid profile", () => {
    expect(validateProfile(valid)).toEqual({});
  });

  it("returns an error for every invalid field", () => {
    expect(
      validateProfile({
        firstName: "",
        lastName: "a".repeat(51),
        username: "a b",
        email: "nope",
        bio: "a".repeat(161),
      }),
    ).toEqual({
      firstName: "First name is required",
      lastName: "Last name must be at most 50 characters",
      username:
        "Username can only contain letters, numbers, underscores, dots, or hyphens",
      email: "Please provide a valid email address",
      bio: "Bio must be at most 160 characters",
    });
  });
});

describe("mapServerProfileErrors", () => {
  it("returns no errors without field errors", () => {
    expect(mapServerProfileErrors(undefined)).toEqual({});
    expect(mapServerProfileErrors({})).toEqual({});
  });

  it("maps the server's field names to the form fields", () => {
    expect(
      mapServerProfileErrors({
        firstname: "First name is too long",
        lastname: "Last name is required",
        username: "Username is taken",
        email: "Email is taken",
        bio: "Bio is too long",
      }),
    ).toEqual({
      firstName: "First name is too long",
      lastName: "Last name is required",
      username: "Username is taken",
      email: "Email is taken",
      bio: "Bio is too long",
    });
  });

  it("also accepts camel-case name fields", () => {
    expect(
      mapServerProfileErrors({ firstName: "Required", lastName: "Too long" }),
    ).toEqual({ firstName: "Required", lastName: "Too long" });
  });

  it("drops fields the form does not have", () => {
    expect(
      mapServerProfileErrors({
        password: "Too short",
        avatar: "Too big",
        bio: "Too long",
      }),
    ).toEqual({ bio: "Too long" });
  });
});
