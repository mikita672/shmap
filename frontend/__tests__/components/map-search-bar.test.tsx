import React, { useState } from "react";
import { Keyboard } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";

import { MapSearchBar } from "@/components/map-search-bar";
import {
  searchPlaces,
  type PhotonFeature,
  type SearchPlace,
} from "@/lib/api/geocoding";
import { getMe } from "@/lib/api/users";
import {
  axiosError,
  axiosResponse,
  makeProfile,
  networkError,
} from "@/test/fixtures";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/geocoding", () => ({
  ...jest.requireActual("@/lib/api/geocoding"),
  searchPlaces: jest.fn(),
}));
jest.mock("@/lib/api/users");

const HISTORY_KEY = "@search-history/places";

function feature(
  name: string | undefined,
  properties: Partial<PhotonFeature["properties"]> = {},
  coordinates: [number, number] = [21.0067, 52.2319],
): PhotonFeature {
  return {
    geometry: { coordinates },
    properties: {
      osm_id: 1,
      osm_type: "N",
      osm_key: "amenity",
      osm_value: "cafe",
      name,
      ...properties,
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

type Props = Partial<React.ComponentProps<typeof MapSearchBar>> & {
  initialQuery?: string;
};

/** Keeps the query in state like PlaceMap does, and records what the bar reports. */
function Harness({ initialQuery = "", onQueryChange, ...props }: Props) {
  const [query, setQuery] = useState(initialQuery);
  return (
    <MapSearchBar
      onPlaceSelect={jest.fn()}
      {...props}
      query={query}
      onQueryChange={(text) => {
        onQueryChange?.(text);
        setQuery(text);
      }}
    />
  );
}

const input = () => screen.getByPlaceholderText("Search places...");

async function focus() {
  await fireEvent(input(), "focus");
}

async function type(text: string) {
  await fireEvent.changeText(input(), text);
}

/** Runs timers due soon: React Query delivers results through a setTimeout(0) batch. */
async function flush() {
  await act(async () => {
    jest.advanceTimersByTime(10);
  });
}

/** Past the 350 ms geocoding debounce, and lets the request resolve. */
async function debounce() {
  await act(async () => {
    jest.advanceTimersByTime(400);
  });
  await flush();
}

/**
 * Presses the keyboard search key without waiting for the search: the handler waits for
 * it, and the test needs to act while it is in flight.
 */
async function startSubmit(): Promise<{ done: Promise<void> }> {
  let done: Promise<void> = Promise.resolve();
  await act(async () => {
    done = input().props.onSubmitEditing();
  });
  // Wrapped, because an async function would wait for a returned promise.
  return { done };
}

async function seedHistory(places: SearchPlace[]) {
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(places));
}

/** The history saved in storage, once the pending writes have finished. */
async function storedHistory() {
  await act(async () => {});
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  return raw === null ? null : JSON.parse(raw);
}

const historyPlace = (
  id: string,
  name: string,
  displayName = `${name}, Warszawa`,
): SearchPlace => ({
  id,
  name,
  displayName,
  latitude: 52.23,
  longitude: 21.01,
});

describe("MapSearchBar", () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    jest
      .mocked(getMe)
      .mockResolvedValue(axiosResponse(makeProfile({ avatarUrl: null })));
    jest.mocked(searchPlaces).mockResolvedValue([]);
  });

  describe("leading button", () => {
    it("opens the profile from the avatar with a haptic tap", async () => {
      await renderWithProviders(<Harness />);

      await fireEvent.press(
        screen.getByRole("button", { name: "Open profile and settings" }),
      );

      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light,
      );
      expect(router.push).toHaveBeenCalledWith("/profile");
    });

    it("calls onAvatarPress instead of opening the profile when given", async () => {
      const onAvatarPress = jest.fn();
      await renderWithProviders(<Harness onAvatarPress={onAvatarPress} />);

      await fireEvent.press(
        screen.getByRole("button", { name: "Open profile and settings" }),
      );

      expect(onAvatarPress).toHaveBeenCalledTimes(1);
      expect(router.push).not.toHaveBeenCalled();
    });

    it("shows the user's avatar photo once the profile loads", async () => {
      jest
        .mocked(getMe)
        .mockResolvedValue(
          axiosResponse(makeProfile({ avatarUrl: "https://cdn.test/a.jpg" })),
        );
      await renderWithProviders(<Harness />);

      const avatar = screen.getByRole("button", {
        name: "Open profile and settings",
      });
      await waitFor(() =>
        expect(
          avatar.queryAll(
            (node) => node.type === "ViewManagerAdapter_ExpoImage",
          ),
        ).toHaveLength(1),
      );
    });

    it("goes back from the back button", async () => {
      await renderWithProviders(<Harness leading="back" />);

      expect(
        screen.queryByRole("button", { name: "Open profile and settings" }),
      ).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Go back" }));

      expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it("matches the button size to the measured search field", async () => {
      await renderWithProviders(<Harness leading="back" />);
      const button = screen.getByRole("button", { name: "Go back" });
      const field = input().parent!.parent!;
      expect(button).toHaveStyle({ width: 48, height: 48 });

      await fireEvent.layout(field, { width: 280, height: 0 });
      expect(button).toHaveStyle({ width: 48, height: 48 });

      await fireEvent.layout(field, { width: 280, height: 55.6 });
      expect(screen.getByRole("button", { name: "Go back" })).toHaveStyle({
        width: 56,
        height: 56,
      });

      await fireEvent.layout(field, { width: 280, height: 56 });
      expect(screen.getByRole("button", { name: "Go back" })).toHaveStyle({
        width: 56,
        height: 56,
      });
    });
  });

  describe("results", () => {
    it("searches near the map center after the user stops typing", async () => {
      const onQueryChange = jest.fn();
      jest.mocked(searchPlaces).mockResolvedValue([
        feature("Cafe Nowy Swiat", {
          street: "Nowy Świat",
          housenumber: "1",
          city: "Warszawa",
        }),
        feature("Warszawa", {
          osm_id: 2,
          osm_key: "place",
          osm_value: "city",
        }),
      ]);
      await renderWithProviders(
        <Harness
          onQueryChange={onQueryChange}
          mapCenter={{ lat: 52.2, lon: 21.0 }}
        />,
      );

      await focus();
      await type("cafe");
      expect(onQueryChange).toHaveBeenCalledWith("cafe");
      expect(searchPlaces).not.toHaveBeenCalled();
      await debounce();

      expect(searchPlaces).toHaveBeenCalledWith({
        query: "cafe",
        lat: 52.2,
        lon: 21.0,
      });
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();
      expect(screen.getByText("Nowy Świat 1, Warszawa")).toBeOnTheScreen();
      // A place whose address is only its own name gets no second line.
      expect(screen.getAllByText("Warszawa")).toHaveLength(1);
    });

    it("selects a result: fills the query, closes the list and remembers the place", async () => {
      const onPlaceSelect = jest.fn();
      const dismiss = jest.spyOn(Keyboard, "dismiss");
      jest
        .mocked(searchPlaces)
        .mockResolvedValue([feature("Cafe Nowy Swiat", { city: "Warszawa" })]);
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);

      await focus();
      await type("cafe");
      await debounce();
      await fireEvent.press(await screen.findByText("Cafe Nowy Swiat"));

      expect(onPlaceSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "N1",
          name: "Cafe Nowy Swiat",
          displayName: "Warszawa",
        }),
      );
      expect(dismiss).toHaveBeenCalled();
      expect(input()).toHaveDisplayValue("Cafe Nowy Swiat");
      expect(screen.queryByLabelText("Dismiss search")).toBeNull();
      // While not focused, the query is drawn as a one-line overlay over the input, hidden
      // from screen readers (the input already holds the value).
      expect(screen.queryByText("Cafe Nowy Swiat")).toBeNull();
      expect(
        screen.getByText("Cafe Nowy Swiat", { includeHiddenElements: true }),
      ).toBeOnTheScreen();
      expect(await storedHistory()).toEqual([
        expect.objectContaining({ id: "N1", name: "Cafe Nowy Swiat" }),
      ]);
    });

    it("says so when nothing is found", async () => {
      await renderWithProviders(<Harness />);

      await focus();
      await type("zzzz");
      await debounce();

      expect(await screen.findByText("No results found")).toBeOnTheScreen();
    });

    it.each([
      {
        failure: "the backend is unavailable",
        error: axiosError(503, {
          status: 503,
          code: "PLACE_SEARCH_UNAVAILABLE",
          message: "Place search is unavailable right now. Try again later",
        }),
        message: "Place search is unavailable right now. Try again later",
      },
      {
        failure: "the request never reaches the backend",
        error: networkError(),
        message:
          "Unable to connect to the server. Please check your internet connection.",
      },
      {
        failure: "the search fails without a message",
        error: new Error(),
        message: "Couldn't search places. Try again later",
      },
    ])("says so when $failure", async ({ error, message }) => {
      jest.mocked(searchPlaces).mockRejectedValue(error);
      await renderWithProviders(<Harness />);

      await focus();
      await type("cafe");
      await debounce();

      expect(await screen.findByText(message)).toBeOnTheScreen();
      expect(screen.queryByText("No results found")).toBeNull();
    });

    it("hides the last answer while the user types another query", async () => {
      jest.mocked(searchPlaces).mockRejectedValueOnce(networkError());
      await renderWithProviders(<Harness />);

      await focus();
      await type("cafe");
      await debounce();
      expect(screen.getByText(/Unable to connect/)).toBeOnTheScreen();

      await type("museum");
      expect(screen.queryByText(/Unable to connect/)).toBeNull();
      expect(screen.queryByText("No results found")).toBeNull();

      await debounce();
      expect(searchPlaces).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: "museum" }),
      );
      expect(screen.getByText("No results found")).toBeOnTheScreen();
    });

    it("keeps the spinner while retrying and shows the error after the last try", async () => {
      const queryClient = createTestQueryClient();
      queryClient.setQueryDefaults(["geocoding"], { retry: 2 });
      jest.mocked(searchPlaces).mockRejectedValue(networkError());
      await renderWithProviders(<Harness />, { queryClient });
      const spinners = () =>
        screen.container.queryAll((node) => node.type === "ActivityIndicator");

      await focus();
      await type("cafe");
      await debounce();
      expect(searchPlaces).toHaveBeenCalledTimes(1);

      // React Query waits 1 s, then 2 s, between tries.
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      await flush();
      expect(searchPlaces).toHaveBeenCalledTimes(2);
      expect(spinners()).toHaveLength(1);
      expect(screen.queryByText(/Unable to connect/)).toBeNull();
      expect(screen.queryByText("No results found")).toBeNull();

      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      await flush();
      expect(searchPlaces).toHaveBeenCalledTimes(3);
      expect(spinners()).toHaveLength(0);
      expect(screen.getByText(/Unable to connect/)).toBeOnTheScreen();
    });

    it("shows a spinner instead of the clear button while searching", async () => {
      const request = deferred<PhotonFeature[]>();
      jest.mocked(searchPlaces).mockReturnValue(request.promise);
      await renderWithProviders(<Harness />);

      await focus();
      await type("cafe");
      expect(
        screen.getByRole("button", { name: "Clear search" }),
      ).toBeOnTheScreen();
      await debounce();

      expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
      expect(
        screen.container.queryAll((node) => node.type === "ActivityIndicator"),
      ).toHaveLength(1);
      expect(screen.queryByText("No results found")).toBeNull();

      await act(async () => request.resolve([]));
      await flush();
      expect(
        screen.getByRole("button", { name: "Clear search" }),
      ).toBeOnTheScreen();
    });

    it("does not search for a single character", async () => {
      await renderWithProviders(<Harness />);

      await focus();
      await type("c");
      await debounce();

      expect(searchPlaces).not.toHaveBeenCalled();
      expect(screen.queryByText("No results found")).toBeNull();
      // The tap-outside layer is there while the field is focused.
      expect(screen.getByLabelText("Dismiss search")).toBeOnTheScreen();
    });
  });

  describe("clear and dismiss", () => {
    it("clears the query, keeps the field focused and reports it", async () => {
      const onQueryChange = jest.fn();
      const onClear = jest.fn();
      await renderWithProviders(
        <Harness
          initialQuery="cafe"
          onQueryChange={onQueryChange}
          onClear={onClear}
        />,
      );

      await fireEvent.press(
        screen.getByRole("button", { name: "Clear search" }),
      );

      expect(onQueryChange).toHaveBeenCalledWith("");
      expect(onClear).toHaveBeenCalledTimes(1);
      expect(input()).toHaveDisplayValue("");
      expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    });

    it("clears without an onClear handler", async () => {
      await renderWithProviders(<Harness initialQuery="cafe" />);

      await fireEvent.press(
        screen.getByRole("button", { name: "Clear search" }),
      );

      expect(input()).toHaveDisplayValue("");
    });

    it("closes the list when the user taps outside", async () => {
      const dismiss = jest.spyOn(Keyboard, "dismiss");
      jest.mocked(searchPlaces).mockResolvedValue([feature("Cafe Nowy Swiat")]);
      await renderWithProviders(<Harness />);
      await focus();
      await type("cafe");
      await debounce();
      expect(await screen.findByText("Cafe Nowy Swiat")).toBeOnTheScreen();

      await fireEvent.press(screen.getByLabelText("Dismiss search"));

      expect(dismiss).toHaveBeenCalled();
      expect(screen.queryByLabelText("Dismiss search")).toBeNull();
      // Only the one-line overlay of the query is left.
      expect(
        screen.getByText("cafe", { includeHiddenElements: true }),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Cafe Nowy Swiat")).toBeNull();
    });
  });

  describe("search on submit", () => {
    it("opens the first result right away and hides the keyboard a moment later", async () => {
      const onPlaceSelect = jest.fn();
      const dismiss = jest.spyOn(Keyboard, "dismiss");
      jest
        .mocked(searchPlaces)
        .mockResolvedValue([
          feature("Kraków", { osm_id: 7 }),
          feature("Krakowskie Przedmieście", { osm_id: 8 }),
        ]);
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);

      await focus();
      await type("kraków");
      await fireEvent(input(), "submitEditing");
      await waitFor(() => expect(onPlaceSelect).toHaveBeenCalledTimes(1));

      expect(onPlaceSelect).toHaveBeenCalledWith(
        expect.objectContaining({ id: "N7", name: "Kraków" }),
      );
      expect(input()).toHaveDisplayValue("Kraków");
      expect(dismiss).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(dismiss).toHaveBeenCalled();
    });

    it("does nothing when the search fails", async () => {
      const onPlaceSelect = jest.fn();
      jest.mocked(searchPlaces).mockRejectedValue(new Error("offline"));
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);

      await focus();
      await type("kraków");
      await fireEvent(input(), "submitEditing");
      await act(async () => {});

      expect(onPlaceSelect).not.toHaveBeenCalled();
      expect(input()).toHaveDisplayValue("kraków");
    });

    it("does nothing when nothing is found or the query is too short", async () => {
      const onPlaceSelect = jest.fn();
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);

      await focus();
      await type("zzzz");
      await fireEvent(input(), "submitEditing");
      await type("z");
      await fireEvent(input(), "submitEditing");
      await act(async () => {});

      expect(searchPlaces).toHaveBeenCalledTimes(1);
      expect(onPlaceSelect).not.toHaveBeenCalled();
    });

    it("ignores the answer when the user typed more in the meantime", async () => {
      const onPlaceSelect = jest.fn();
      const request = deferred<PhotonFeature[]>();
      jest.mocked(searchPlaces).mockReturnValueOnce(request.promise);
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);

      await focus();
      await type("krak");
      const submit = await startSubmit();
      await type("kraków");
      await act(async () => {
        request.resolve([feature("Krakowiak")]);
        await submit.done;
      });

      expect(onPlaceSelect).not.toHaveBeenCalled();
      expect(input()).toHaveDisplayValue("kraków");
    });

    it("ignores the answer when the user closed the search in the meantime", async () => {
      const onPlaceSelect = jest.fn();
      const request = deferred<PhotonFeature[]>();
      jest.mocked(searchPlaces).mockReturnValueOnce(request.promise);
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);

      await focus();
      await type("krak");
      const submit = await startSubmit();
      await fireEvent.press(screen.getByLabelText("Dismiss search"));
      await act(async () => {
        request.resolve([feature("Krakowiak")]);
        await submit.done;
      });

      expect(onPlaceSelect).not.toHaveBeenCalled();
    });
  });

  describe("recent searches", () => {
    it("lists recent places while the query is shorter than two characters", async () => {
      await seedHistory([
        historyPlace("N1", "Cafe Nowy Swiat"),
        historyPlace("N2", "Łazienki", "Łazienki"),
      ]);
      await renderWithProviders(<Harness />);

      await focus();

      expect(await screen.findByText("Recent")).toBeOnTheScreen();
      expect(screen.getByText("Cafe Nowy Swiat")).toBeOnTheScreen();
      expect(screen.getByText("Cafe Nowy Swiat, Warszawa")).toBeOnTheScreen();
      expect(screen.getAllByText("Łazienki")).toHaveLength(1);

      await type("ca");
      expect(screen.queryByText("Recent")).toBeNull();
    });

    it("does not show the list before the field is focused", async () => {
      await seedHistory([historyPlace("N1", "Cafe Nowy Swiat")]);
      await renderWithProviders(<Harness />);
      await act(async () => {});

      expect(screen.queryByText("Recent")).toBeNull();
    });

    it("opens a recent place", async () => {
      const onPlaceSelect = jest.fn();
      await seedHistory([historyPlace("N1", "Cafe Nowy Swiat")]);
      await renderWithProviders(<Harness onPlaceSelect={onPlaceSelect} />);
      await focus();

      await fireEvent.press(await screen.findByText("Cafe Nowy Swiat"));

      expect(onPlaceSelect).toHaveBeenCalledWith(
        historyPlace("N1", "Cafe Nowy Swiat"),
      );
      expect(input()).toHaveDisplayValue("Cafe Nowy Swiat");
    });

    it("removes one place from the history", async () => {
      await seedHistory([
        historyPlace("N1", "Cafe Nowy Swiat"),
        historyPlace("N2", "Łazienki"),
      ]);
      await renderWithProviders(<Harness />);
      await focus();

      await fireEvent.press(
        await screen.findByRole("button", {
          name: "Remove Cafe Nowy Swiat from history",
        }),
      );

      expect(screen.queryByText("Cafe Nowy Swiat")).toBeNull();
      expect(screen.getByText("Łazienki")).toBeOnTheScreen();
      expect(await storedHistory()).toEqual([historyPlace("N2", "Łazienki")]);
    });

    it("clears the whole history", async () => {
      await seedHistory([
        historyPlace("N1", "Cafe Nowy Swiat"),
        historyPlace("N2", "Łazienki"),
      ]);
      await renderWithProviders(<Harness />);
      await focus();

      await fireEvent.press(await screen.findByText("Clear"));

      expect(screen.queryByText("Recent")).toBeNull();
      expect(screen.queryByText("Łazienki")).toBeNull();
      expect(await storedHistory()).toBeNull();
    });
  });
});
