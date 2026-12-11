import { render, screen } from "@testing-library/react-native";

import { RouteLayers } from "@/components/routes/route-layers";
import { makeReadyPath, makeRoute } from "@/test/fixtures";

describe("RouteLayers on iOS", () => {
  it("draws the path without an Android annotations layer to go under", async () => {
    await render(<RouteLayers route={makeRoute({ path: makeReadyPath() })} />);

    expect(
      screen.getByTestId("maplibre.Layer.route-path-casing").props.beforeId,
    ).toBeUndefined();
    expect(
      screen.getByTestId("maplibre.Layer.route-path-line").props.beforeId,
    ).toBeUndefined();
  });
});
