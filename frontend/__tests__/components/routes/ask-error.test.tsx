import { render, screen } from "@testing-library/react-native";

import { AskError, getAskErrorMessage } from "@/components/routes/ask-error";
import { axiosError, networkError } from "@/test/fixtures";

const NO_ANSWER =
  "No answer from the server. Check your connection and try again.";

describe("getAskErrorMessage", () => {
  it.each([
    ["no error", null, NO_ANSWER],
    ["a network error", networkError(), NO_ANSWER],
    ["a timeout", networkError("ECONNABORTED"), NO_ANSWER],
    [
      "an API error with a message",
      axiosError(429, { code: "RATE_LIMITED", message: "Too many requests" }),
      "Too many requests",
    ],
    [
      "an error without a message",
      new Error(""),
      "Couldn't get suggestions. Try again later",
    ],
  ])("maps %s", (_label, error, expected) => {
    expect(getAskErrorMessage(error)).toBe(expected);
  });
});

describe("AskError", () => {
  it("announces the message as a polite alert", async () => {
    await render(
      <AskError error={axiosError(503, { message: "AI is unavailable" })} />,
    );

    expect(screen.getByText("AI is unavailable")).toBeOnTheScreen();
    expect(screen.root).toHaveProp("accessibilityRole", "alert");
    expect(screen.root).toHaveProp("accessibilityLiveRegion", "polite");
  });
});
