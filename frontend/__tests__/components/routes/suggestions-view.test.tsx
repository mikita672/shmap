import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Crypto from "expo-crypto";

import {
  SuggestionsView,
  type SuggestionsViewProps,
} from "@/components/routes/suggestions-view";
import { addRouteStop, suggestRoutePlaces } from "@/lib/api/routes";
import { getMe } from "@/lib/api/users";
import type { RouteResponse, RouteSuggestionsResponse } from "@/lib/types/api";
import {
  axiosError,
  axiosResponse,
  makeChat,
  makePlace,
  makeProfile,
  makeRoute,
  makeRouteStop,
  makeUser,
} from "@/test/fixtures";
import { LocationManager, mockPosition } from "@/test/mocks/maplibre";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";
import {
  makeCompletion,
  makeSuggestion,
  makeSuggestions,
} from "./routes.helpers";

jest.mock("@/lib/api/routes");
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));
jest.mock("@/lib/api/users");
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));

beforeEach(() => {
  jest.mocked(Crypto.randomUUID).mockReturnValue("client-1");
});

const me = makeProfile({ id: 1 });
const anna = makeUser({ id: 2, firstName: "Anna" });
const chat = makeChat({ type: "DIRECT", name: null, members: [anna] });

const museum = makeSuggestion({
  id: 701,
  category: "MUSEUMS",
  place: makePlace({ osmId: "N701", name: "National Museum" }),
});
const park = makeSuggestion({
  id: 702,
  category: "PARKS",
  place: makePlace({ osmId: "N702", name: "Łazienki Park" }),
});
const suggestionSet = makeSuggestions({ suggestions: [museum, park] });

const stop = makeRouteStop({ id: 401 });
const pickedRoute = makeRoute({
  id: 300,
  stops: [stop],
  canEdit: true,
  completion: null,
  interests: [
    { user: makeUser({ id: 1 }), categories: ["PARKS"] },
    { user: anna, categories: ["MUSEUMS"] },
  ],
});

function tenStops() {
  return Array.from({ length: 10 }, (_, index) =>
    makeRouteStop({ id: 500 + index }),
  );
}

interface RenderOptions extends Partial<SuggestionsViewProps> {
  profile?: boolean;
  cachedSuggestions?: RouteSuggestionsResponse | null;
}

function renderView({
  profile = true,
  cachedSuggestions,
  ...props
}: RenderOptions = {}) {
  const queryClient = createTestQueryClient();
  if (profile) {
    jest.mocked(getMe).mockResolvedValue(axiosResponse(me));
    queryClient.setQueryData(["users", "me"], me);
  } else {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
  }
  if (cachedSuggestions !== undefined) {
    queryClient.setQueryData(["routes", 300, "suggestions"], cachedSuggestions);
  }
  const callbacks = {
    onSelectSuggestion: jest.fn(),
    onAsked: jest.fn(),
    onClose: jest.fn(),
  };
  const view = renderWithProviders(
    <SuggestionsView
      route={pickedRoute}
      chat={chat}
      memberCount={2}
      selectedSuggestionId={null}
      {...callbacks}
      {...props}
    />,
    { queryClient },
  );
  return { view, ...callbacks };
}

function askButton(name: RegExp) {
  return screen.getByRole("button", { name });
}

async function askWithNote(note?: string) {
  await fireEvent.press(askButton(/Ask AI for places/));
  if (note !== undefined) {
    await fireEvent.changeText(screen.getByLabelText("Note (optional)"), note);
  }
  await fireEvent.press(screen.getByRole("button", { name: "Suggest" }));
}

describe("SuggestionsView", () => {
  describe("header and interests", () => {
    it("closes the suggestions", async () => {
      const { view, onClose } = renderView();
      await view;

      expect(screen.getByText("Suggestions")).toBeOnTheScreen();
      await fireEvent.press(
        screen.getByRole("button", { name: "Close suggestions" }),
      );

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("summarises the members' interests", async () => {
      const { view } = renderView();
      await view;

      expect(screen.getByText("2 of 2 people picked")).toBeOnTheScreen();
      expect(screen.getByLabelText("Museums, 1")).toBeOnTheScreen();
      expect(screen.getByLabelText("Parks, 1")).toBeOnTheScreen();
    });

    it("edits my interests, starting from my current picks", async () => {
      const { view } = renderView();
      await view;

      await fireEvent.press(
        screen.getByRole("button", { name: "Edit my interests" }),
      );

      expect(
        screen.getByText("What would you like to visit?"),
      ).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Parks" })).toBeSelected();
      expect(
        screen.getByRole("button", { name: "Museums" }),
      ).not.toBeSelected();

      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      expect(
        screen.queryByText("What would you like to visit?"),
      ).not.toBeOnTheScreen();
    });

    it("reopens the interests popup with fresh choices", async () => {
      const { view } = renderView();
      await view;

      await fireEvent.press(
        screen.getByRole("button", { name: "Edit my interests" }),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Museums" }));
      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Edit my interests" }),
      );

      expect(
        screen.getByRole("button", { name: "Museums" }),
      ).not.toBeSelected();
    });

    it("starts with no picks when I have none yet", async () => {
      const { view } = renderView({
        route: makeRoute({
          stops: [stop],
          interests: [{ user: anna, categories: ["MUSEUMS"] }],
        }),
      });
      await view;

      await fireEvent.press(
        screen.getByRole("button", { name: "Edit my interests" }),
      );

      expect(
        screen
          .getAllByRole("button")
          .filter((button) => button.props.accessibilityState?.selected),
      ).toHaveLength(0);
    });

    it("cannot edit interests before my profile is known", async () => {
      const { view } = renderView({ profile: false });
      await view;

      expect(
        screen.queryByRole("button", { name: "Edit my interests" }),
      ).not.toBeOnTheScreen();
    });
  });

  describe("asking AI", () => {
    it("asks to pick interests first when nobody has", async () => {
      const { view } = renderView({
        route: makeRoute({ stops: [stop], interests: [] }),
      });
      await view;

      await fireEvent.press(askButton(/Pick interests/));

      expect(
        screen.getByText("What would you like to visit?"),
      ).toBeOnTheScreen();
    });

    it("asks AI for places near the stops with the note and reports success", async () => {
      jest
        .mocked(suggestRoutePlaces)
        .mockResolvedValue(axiosResponse(suggestionSet));
      const { view, onAsked } = renderView();
      const { queryClient } = await view;

      await fireEvent.press(askButton(/Ask AI for places/));
      expect(
        screen.getByText(
          "New suggestions replace the current ones for you and Anna.",
        ),
      ).toBeOnTheScreen();
      await fireEvent.changeText(
        screen.getByLabelText("Note (optional)"),
        " cheap ",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Suggest" }));

      await waitFor(() => expect(onAsked).toHaveBeenCalledTimes(1));
      expect(suggestRoutePlaces).toHaveBeenCalledWith(300, { note: "cheap" });
      expect(LocationManager.getCurrentPosition).not.toHaveBeenCalled();
      expect(queryClient.getQueryData(["routes", 300, "suggestions"])).toEqual(
        suggestionSet,
      );
      expect(
        screen.queryByText(
          "New suggestions replace the current ones for you and Anna.",
        ),
      ).not.toBeOnTheScreen();
    });

    it("sends no note when none is typed", async () => {
      jest
        .mocked(suggestRoutePlaces)
        .mockResolvedValue(axiosResponse(suggestionSet));
      const { view } = renderView();
      await view;

      await askWithNote();

      await waitFor(() =>
        expect(suggestRoutePlaces).toHaveBeenCalledWith(300, {
          note: undefined,
        }),
      );
    });

    it("reopens the ask popup with an empty note", async () => {
      const { view } = renderView();
      await view;

      await fireEvent.press(askButton(/Ask AI for places/));
      await fireEvent.changeText(
        screen.getByLabelText("Note (optional)"),
        "cheap",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      await fireEvent.press(askButton(/Ask AI for places/));

      expect(screen.getByText("0/200")).toBeOnTheScreen();
    });

    it("shows that AI is working", async () => {
      jest.mocked(suggestRoutePlaces).mockReturnValue(new Promise(() => {}));
      const { view } = renderView();
      await view;

      await askWithNote();

      expect(
        await screen.findByText("This can take up to half a minute"),
      ).toBeOnTheScreen();
      expect(askButton(/Finding places…/)).toBeBusy();
    });

    it("shows why asking failed", async () => {
      jest
        .mocked(suggestRoutePlaces)
        .mockRejectedValue(
          axiosError(429, { message: "Try again in an hour" }),
        );
      const { view, onAsked } = renderView();
      await view;

      await askWithNote();

      expect(await screen.findByText("Try again in an hour")).toBeOnTheScreen();
      expect(onAsked).not.toHaveBeenCalled();
      expect(askButton(/Ask AI for places/)).toBeEnabled();
    });

    it("asks near my location for a route without stops", async () => {
      LocationManager.getCurrentPosition.mockResolvedValue(
        mockPosition(21.5, 52.5),
      );
      jest
        .mocked(suggestRoutePlaces)
        .mockResolvedValue(axiosResponse(suggestionSet));
      const { view, onAsked } = renderView({
        route: { ...pickedRoute, stops: [] },
      });
      await view;

      await askWithNote("rainy day");

      await waitFor(() => expect(onAsked).toHaveBeenCalled());
      expect(suggestRoutePlaces).toHaveBeenCalledWith(300, {
        note: "rainy day",
        near: { latitude: 52.5, longitude: 21.5 },
      });
    });

    it("shows a busy button while finding my location", async () => {
      LocationManager.getCurrentPosition.mockReturnValue(new Promise(() => {}));
      const { view } = renderView({ route: { ...pickedRoute, stops: [] } });
      await view;

      await askWithNote();

      expect(
        await screen.findByRole("button", { name: /Finding places…/ }),
      ).toBeBusy();
      expect(
        screen.queryByText("This can take up to half a minute"),
      ).not.toBeOnTheScreen();
      expect(suggestRoutePlaces).not.toHaveBeenCalled();
    });

    it("explains that AI needs a place or my location", async () => {
      LocationManager.requestPermissions.mockResolvedValue(false);
      const { view } = renderView({ route: { ...pickedRoute, stops: [] } });
      await view;

      await askWithNote();

      expect(
        await screen.findByText(
          "Add a place first or allow location, so AI knows where to look.",
        ),
      ).toBeOnTheScreen();
      expect(suggestRoutePlaces).not.toHaveBeenCalled();
    });

    it("replaces an earlier error with the location hint", async () => {
      jest
        .mocked(suggestRoutePlaces)
        .mockRejectedValue(axiosError(503, { message: "AI is unavailable" }));
      const { view } = renderView({ route: { ...pickedRoute, stops: [] } });
      await view;
      await askWithNote();
      expect(await screen.findByText("AI is unavailable")).toBeOnTheScreen();

      LocationManager.requestPermissions.mockResolvedValue(false);
      await askWithNote();

      expect(
        await screen.findByText(
          "Add a place first or allow location, so AI knows where to look.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("AI is unavailable")).not.toBeOnTheScreen();
    });

    it("cannot ask for a full route", async () => {
      const { view } = renderView({
        route: { ...pickedRoute, stops: tenStops() },
      });
      await view;

      expect(askButton(/Route is full · 10 stops/)).toBeDisabled();
    });

    it.each([
      ["a viewer", { ...pickedRoute, canEdit: false }],
      ["a finished route", { ...pickedRoute, completion: makeCompletion() }],
    ])("is read-only for %s", async (_label, route: RouteResponse) => {
      const { view } = renderView({ route, suggestions: suggestionSet });
      await view;

      expect(
        screen.getByText(
          "You can see these suggestions, but you can't ask for new ones or add them to this route.",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /Ask AI/ }),
      ).not.toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "Edit my interests" }),
      ).not.toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /to the route$/ }),
      ).not.toBeOnTheScreen();
    });
  });

  describe("suggestion list", () => {
    it("lists the suggestions with who asked and the place credit", async () => {
      const { view, onSelectSuggestion } = renderView({
        suggestions: suggestionSet,
      });
      await view;

      expect(screen.getByText("AI suggestions")).toBeOnTheScreen();
      expect(screen.getByText("National Museum")).toBeOnTheScreen();
      expect(screen.getByText("Łazienki Park")).toBeOnTheScreen();
      expect(
        screen.getByText("Places © OpenStreetMap contributors"),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByText("Łazienki Park"));

      expect(onSelectSuggestion).toHaveBeenCalledWith(702);
    });

    it("adds a suggestion to the route and drops it from the list", async () => {
      const updated = makeRoute({
        id: 300,
        stops: [stop, makeRouteStop({ id: 402 })],
      });
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(updated));
      const { view } = renderView({
        suggestions: suggestionSet,
        cachedSuggestions: suggestionSet,
      });
      const { queryClient } = await view;

      await fireEvent.press(
        screen.getByRole("button", {
          name: "Add National Museum to the route",
        }),
      );

      await waitFor(() =>
        expect(
          queryClient.getQueryData<RouteSuggestionsResponse>([
            "routes",
            300,
            "suggestions",
          ])?.suggestions,
        ).toEqual([park]),
      );
      expect(addRouteStop).toHaveBeenCalledWith(300, museum.place, "client-1");
      expect(queryClient.getQueryData(["routes", 300])).toEqual(updated);
    });

    it("leaves an empty suggestions cache alone after adding", async () => {
      jest.mocked(addRouteStop).mockResolvedValue(axiosResponse(makeRoute()));
      const { view } = renderView({ suggestions: suggestionSet });
      const { queryClient } = await view;

      await fireEvent.press(
        screen.getByRole("button", {
          name: "Add National Museum to the route",
        }),
      );

      await waitFor(() =>
        expect(queryClient.getQueryData(["routes", 300])).toBeDefined(),
      );
      expect(
        queryClient.getQueryData(["routes", 300, "suggestions"]),
      ).toBeUndefined();
    });

    it("marks the suggestion being added and blocks the others", async () => {
      jest.mocked(addRouteStop).mockReturnValue(new Promise(() => {}));
      const { view } = renderView({ suggestions: suggestionSet });
      await view;

      await fireEvent.press(
        screen.getByRole("button", {
          name: "Add National Museum to the route",
        }),
      );

      const adding = await screen.findByRole("button", {
        name: "Add National Museum to the route",
        busy: true,
      });
      expect(adding).toBeDisabled();
      const other = screen.getByRole("button", {
        name: "Add Łazienki Park to the route",
      });
      expect(other).not.toBeBusy();
      expect(other).toBeDisabled();
    });

    it("cannot add to a full route", async () => {
      const { view } = renderView({
        route: { ...pickedRoute, stops: tenStops() },
        suggestions: suggestionSet,
      });
      await view;

      expect(
        screen.getByRole("button", {
          name: "Add National Museum to the route",
        }),
      ).toBeDisabled();
    });
  });

  describe("empty states", () => {
    it("shows nothing extra while the suggestions load", async () => {
      const { view } = renderView({ suggestions: undefined });
      await view;

      expect(screen.queryByText("No suggestions yet")).not.toBeOnTheScreen();
      expect(screen.queryByText("All suggestions added")).not.toBeOnTheScreen();
    });

    it.each([
      ["an editor", pickedRoute, "Ask AI again for more places."],
      [
        "a viewer",
        { ...pickedRoute, canEdit: false },
        "Everything AI suggested is on the route now.",
      ],
    ])(
      "tells %s that every suggestion was added",
      async (_label, route, description) => {
        const { view } = renderView({
          route,
          suggestions: makeSuggestions({ suggestions: [] }),
        });
        await view;

        expect(screen.getByText("All suggestions added")).toBeOnTheScreen();
        expect(screen.getByText(description)).toBeOnTheScreen();
        expect(screen.queryByText("AI suggestions")).not.toBeOnTheScreen();
      },
    );

    it.each([
      [
        "a viewer",
        { ...pickedRoute, canEdit: false },
        "Nobody has asked AI for places on this route yet.",
      ],
      [
        "an editor when nobody picked",
        { ...pickedRoute, interests: [] },
        "Pick what you'd like to visit. AI then suggests real places near this route from everyone's picks.",
      ],
      [
        "an editor",
        pickedRoute,
        "Ask AI for up to 8 real places near this route, based on everyone's picks.",
      ],
    ])(
      "explains to %s that nobody asked yet",
      async (_label, route, description) => {
        const { view } = renderView({ route, suggestions: null });
        await view;

        expect(screen.getByText("No suggestions yet")).toBeOnTheScreen();
        expect(screen.getByText(description)).toBeOnTheScreen();
      },
    );
  });

  describe("selected suggestion", () => {
    it("shows its details and goes back to the list", async () => {
      const { view, onSelectSuggestion } = renderView({
        suggestions: suggestionSet,
        selectedSuggestionId: 702,
      });
      await view;

      expect(screen.getByText("Why AI picked it")).toBeOnTheScreen();
      expect(screen.queryByText("National Museum")).not.toBeOnTheScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Back to suggestions" }),
      );

      expect(onSelectSuggestion).toHaveBeenCalledWith(null);
    });

    it("adds the selected suggestion", async () => {
      let resolveAdd!: (value: unknown) => void;
      jest
        .mocked(addRouteStop)
        .mockReturnValue(
          new Promise((resolve) => (resolveAdd = resolve)) as never,
        );
      const { view } = renderView({
        suggestions: suggestionSet,
        selectedSuggestionId: 702,
      });
      await view;

      await fireEvent.press(
        screen.getByRole("button", { name: /Add to route/ }),
      );

      expect(
        await screen.findByRole("button", { name: /Adding…/ }),
      ).toBeDisabled();
      expect(addRouteStop).toHaveBeenCalledWith(300, park.place, "client-1");
      await act(async () => resolveAdd(axiosResponse(makeRoute())));
    });

    it("shows a full route in the details", async () => {
      const { view } = renderView({
        route: { ...pickedRoute, stops: tenStops() },
        suggestions: suggestionSet,
        selectedSuggestionId: 701,
      });
      await view;

      expect(
        screen.getByRole("button", { name: "Route is full · 10 stops" }),
      ).toBeDisabled();
    });

    it("offers no adding to viewers", async () => {
      const { view } = renderView({
        route: { ...pickedRoute, canEdit: false },
        suggestions: suggestionSet,
        selectedSuggestionId: 701,
      });
      await view;

      expect(screen.getByText("Why AI picked it")).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: /Add to route/ }),
      ).not.toBeOnTheScreen();
    });

    it("shows the list when the selected suggestion is gone", async () => {
      const { view } = renderView({
        suggestions: suggestionSet,
        selectedSuggestionId: 999,
      });
      await view;

      expect(screen.getByText("AI suggestions")).toBeOnTheScreen();
    });
  });
});
