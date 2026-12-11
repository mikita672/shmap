import { RefreshControl as NativeRefreshControl } from "react-native";

import { RefreshControl } from "@/components/ui/refresh-control";
import { renderWithProviders } from "@/test/utils";

// React Native's Jest mock of RefreshControl renders a prop-less host element and keeps
// the last mounted instance in `latestRef`, which is how the props sent to the native
// control can be checked.
function nativeProps() {
  const mock = NativeRefreshControl as unknown as {
    latestRef: { props: Record<string, unknown> } | null;
  };
  return mock.latestRef!.props;
}

describe("RefreshControl", () => {
  it("colours the spinner on both platforms when a spinner colour is set", async () => {
    await renderWithProviders(
      <RefreshControl refreshing={false} spinnerColor="#C4661F" />,
    );

    expect(nativeProps()).toMatchObject({
      colors: ["#C4661F"],
      tintColor: "#C4661F",
    });
  });

  it("keeps the platform spinner colours without a spinner colour", async () => {
    await renderWithProviders(<RefreshControl refreshing={false} />);

    expect(nativeProps().colors).toBeUndefined();
    expect(nativeProps().tintColor).toBeUndefined();
  });

  it("passes the refresh state and handler through", async () => {
    const onRefresh = jest.fn();
    await renderWithProviders(
      <RefreshControl
        refreshing
        onRefresh={onRefresh}
        progressBackgroundColor="#000"
      />,
    );

    expect(nativeProps()).toMatchObject({
      refreshing: true,
      onRefresh,
      progressBackgroundColor: "#000",
    });
  });

  it("lets explicit colours override the spinner colour", async () => {
    await renderWithProviders(
      <RefreshControl
        refreshing={false}
        spinnerColor="red"
        colors={["blue"]}
        tintColor="blue"
      />,
    );

    expect(nativeProps()).toMatchObject({
      colors: ["blue"],
      tintColor: "blue",
    });
  });
});
