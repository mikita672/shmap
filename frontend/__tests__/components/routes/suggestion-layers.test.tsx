import { fireEvent, screen } from "@testing-library/react-native";

import { SuggestionLayers } from "@/components/routes/suggestion-layers";
import { makePlace } from "@/test/fixtures";
import { renderWithProviders } from "@/test/utils";
import { makeSuggestion, materialGlyph } from "./routes.helpers";

const suggestions = [
  makeSuggestion({ id: 1, category: "MUSEUMS" }),
  makeSuggestion({
    id: 2,
    category: "CAFES",
    place: makePlace({ latitude: 52.1, longitude: 21.2 }),
  }),
];

describe("SuggestionLayers", () => {
  it("puts one centered pin per suggestion at its place", async () => {
    await renderWithProviders(<SuggestionLayers suggestions={suggestions} />);

    const second = screen.getByTestId("maplibre.ViewAnnotation.suggestion-2");
    expect(second.props.lngLat).toEqual([21.2, 52.1]);
    expect(second.props.anchor).toBe("center");
    expect(
      screen.getByTestId("maplibre.ViewAnnotation.suggestion-1"),
    ).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("museum"))).toBeOnTheScreen();
    expect(screen.getByText(materialGlyph("local-cafe"))).toBeOnTheScreen();
  });

  it("enlarges only the selected suggestion's pin", async () => {
    await renderWithProviders(
      <SuggestionLayers suggestions={suggestions} selectedSuggestionId={2} />,
    );

    expect(screen.getByText(materialGlyph("local-cafe"))).toHaveStyle({
      fontSize: 24,
    });
    expect(screen.getByText(materialGlyph("museum"))).toHaveStyle({
      fontSize: 18,
    });
  });

  it("reports the pressed suggestion", async () => {
    const onPressSuggestion = jest.fn();
    await renderWithProviders(
      <SuggestionLayers
        suggestions={suggestions}
        onPressSuggestion={onPressSuggestion}
      />,
    );

    await fireEvent.press(
      screen.getByTestId("maplibre.ViewAnnotation.suggestion-2"),
    );

    expect(onPressSuggestion).toHaveBeenCalledWith(2);
  });

  it("leaves pins without a press handler when nothing listens", async () => {
    await renderWithProviders(<SuggestionLayers suggestions={suggestions} />);

    expect(
      screen.getByTestId("maplibre.ViewAnnotation.suggestion-1").props.onPress,
    ).toBeUndefined();
  });

  it("renders nothing without suggestions", async () => {
    await renderWithProviders(<SuggestionLayers suggestions={[]} />);

    expect(screen.toJSON()).toBeNull();
  });
});
