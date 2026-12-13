import React from "react";
import { act } from "@testing-library/react-native";
import { openBrowserAsync } from "expo-web-browser";

import { ExternalLink } from "@/components/external-link";
import { renderWithProviders } from "@/test/utils";

// RNTL cannot render react-native-web's Pressable (see test/README.md "Web project
// limits"), so expo-router's Link is a host element that keeps its props.
jest.mock("expo-router", () => {
  const ReactActual = jest.requireActual<typeof React>("react");
  return {
    Link: (props: object) => ReactActual.createElement("Link", props),
  };
});
jest.mock("expo-web-browser", () => ({
  ...jest.requireActual("expo-web-browser"),
  openBrowserAsync: jest.fn(),
}));

describe("ExternalLink (web)", () => {
  it("lets the browser open the link in a new tab", async () => {
    const view = await renderWithProviders(
      <ExternalLink href="https://openstreetmap.org/copyright" />,
    );
    const link = view.root!;
    const preventDefault = jest.fn();

    await act(() => link.props.onPress({ preventDefault }));

    expect(link.type).toBe("Link");
    expect(link.props.href).toBe("https://openstreetmap.org/copyright");
    expect(link.props.target).toBe("_blank");
    expect(preventDefault).not.toHaveBeenCalled();
    expect(openBrowserAsync).not.toHaveBeenCalled();
  });
});
