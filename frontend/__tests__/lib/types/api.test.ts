import { AuthErrorCode, PlaceCategory } from "@/lib/types/api";

describe("AuthErrorCode", () => {
  it("maps every code to its own name, as the API sends it", () => {
    for (const [key, value] of Object.entries(AuthErrorCode)) {
      expect(value).toBe(key);
    }
  });

  it("contains the codes the app branches on", () => {
    expect(Object.values(AuthErrorCode)).toEqual(
      expect.arrayContaining([
        "INVALID_CREDENTIALS",
        "EMAIL_ALREADY_EXISTS",
        "USERNAME_ALREADY_EXISTS",
        "INVALID_OTP",
        "OTP_EXPIRED",
        "OTP_MAX_ATTEMPTS_EXCEEDED",
        "USER_NOT_FOUND",
        "PRIVATE_ACCOUNT",
        "NOT_FRIENDS",
        "ROUTE_FULL",
        "ROUTE_STOPS_CHANGED",
        "SUGGESTION_LIMIT_REACHED",
        "INVALID_REFRESH_TOKEN",
      ]),
    );
    expect(Object.keys(AuthErrorCode)).toHaveLength(29);
  });
});

describe("PlaceCategory", () => {
  it("maps every category to its own name", () => {
    for (const [key, value] of Object.entries(PlaceCategory)) {
      expect(value).toBe(key);
    }
  });

  it("has the eleven categories the backend knows", () => {
    expect(Object.values(PlaceCategory)).toEqual([
      "MUSEUMS",
      "LANDMARKS",
      "VIEWPOINTS",
      "PARKS",
      "FOOD",
      "CAFES",
      "NIGHTLIFE",
      "CULTURE",
      "FAMILY",
      "SHOPPING",
      "CHURCHES",
    ]);
  });
});
