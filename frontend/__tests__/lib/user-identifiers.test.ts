import { normalizeEmail, normalizeUsername } from "@/lib/user-identifiers";

describe("normalizeEmail", () => {
  it.each([
    ["jan@example.com", "jan@example.com"],
    ["  Jan.Kowalski@Example.COM  ", "jan.kowalski@example.com"],
    ["\tANNA@shmap.dev\n", "anna@shmap.dev"],
    ["", ""],
    ["   ", ""],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeEmail(input)).toBe(expected);
  });
});

describe("normalizeUsername", () => {
  it.each([
    ["anna", "anna"],
    ["  Anna_Nowak  ", "anna_nowak"],
    ["JAN.K-1", "jan.k-1"],
    ["", ""],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeUsername(input)).toBe(expected);
  });
});
