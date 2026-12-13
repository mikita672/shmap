import { cn } from "@/lib/utils";

describe("cn", () => {
  it("joins class names", () => {
    expect(cn("flex-row", "items-center")).toBe("flex-row items-center");
  });

  it("drops falsy values and applies conditional objects", () => {
    const hidden = false;
    expect(
      cn("p-2", hidden && "opacity-40", null, undefined, "", {
        "bg-action": true,
        "text-secondary": false,
      }),
    ).toBe("p-2 bg-action");
  });

  it("lets a later Tailwind class override a conflicting earlier one", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
    expect(cn("text-sm", ["text-base"])).toBe("text-base");
  });

  it("returns an empty string without classes", () => {
    expect(cn()).toBe("");
  });
});
