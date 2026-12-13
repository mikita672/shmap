import { fireEvent, screen } from "@testing-library/react-native";

import { Avatar } from "@/components/ui/avatar";
import { renderWithProviders } from "@/test/utils";

import { queryAllHosts } from "./ui.helpers";

const PHOTO = "https://cdn.shmap.test/avatars/anna.jpg";

function photo() {
  return queryAllHosts("ViewManagerAdapter_ExpoImage");
}

function placeholderIcon() {
  return queryAllHosts("RNSVGSvgViewAndroid");
}

describe("Avatar", () => {
  it("shows the photo when a uri is given", async () => {
    await renderWithProviders(<Avatar uri={PHOTO} testID="avatar" />);

    const [image] = photo();
    expect(image).toHaveProp("source", [{ uri: PHOTO }]);
    expect(image).toHaveProp("contentFit", "cover");
    expect(image).toHaveProp("transition", { duration: 200 });
    expect(placeholderIcon()).toHaveLength(0);
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["an empty string", ""],
  ])("shows the account icon when the uri is %s", async (_label, uri) => {
    await renderWithProviders(<Avatar uri={uri} />);

    expect(photo()).toHaveLength(0);
    expect(placeholderIcon()).toHaveLength(1);
  });

  it.each([
    [undefined, 48, 45],
    [96, 96, 90],
    [40, 40, 37.5],
  ])(
    "sizes the circle to %s and the icon to 45/48 of it",
    async (size, expectedSize, iconSize) => {
      await renderWithProviders(<Avatar size={size} testID="avatar" />);

      expect(screen.getByTestId("avatar")).toHaveStyle({
        width: expectedSize,
        height: expectedSize,
      });
      expect(placeholderIcon()[0]).toHaveProp("width", iconSize);
    },
  );

  it("merges a custom style and passes other view props through", async () => {
    await renderWithProviders(
      <Avatar
        tone="surface"
        testID="avatar"
        accessibilityLabel="Anna's photo"
        style={{ marginTop: 4 }}
      />,
    );

    const avatar = screen.getByLabelText("Anna's photo");
    expect(avatar).toBe(screen.getByTestId("avatar"));
    expect(avatar).toHaveStyle({ width: 48, height: 48, marginTop: 4 });
  });

  it("falls back to the account icon when the photo fails to load", async () => {
    await renderWithProviders(<Avatar uri={PHOTO} />);

    await fireEvent(photo()[0], "error", { nativeEvent: { error: "404" } });

    expect(photo()).toHaveLength(0);
    expect(placeholderIcon()).toHaveLength(1);
  });

  it("tries again when a different photo replaces the one that failed", async () => {
    const view = await renderWithProviders(<Avatar uri={PHOTO} />);
    await fireEvent(photo()[0], "error", { nativeEvent: { error: "404" } });

    const next = "https://cdn.shmap.test/avatars/anna-2.jpg";
    await view.rerender(<Avatar uri={next} />);

    expect(photo()[0]).toHaveProp("source", [{ uri: next }]);
  });
});
