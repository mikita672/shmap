/**
 * Helpers shared by the tests of components/routes/* and app/route/[routeId]/*.
 */
import { act, fireEvent, screen } from "@testing-library/react-native";

import { FIXED_DATE, makePlace, makeUser } from "@/test/fixtures";
import { MaterialIcons, type MaterialIconName } from "@/lib/icons";
import type {
  RouteCompletionResponse,
  RouteSuggestionResponse,
  RouteSuggestionsResponse,
} from "@/lib/types/api";

/** The character @expo/vector-icons renders for a MaterialIcons name. */
export function materialGlyph(name: MaterialIconName): string {
  return toGlyph(MaterialIcons.glyphMap[name]);
}

function toGlyph(code: number | string): string {
  return typeof code === "number" ? String.fromCodePoint(code) : code;
}

export function makeSuggestion(
  overrides: Partial<RouteSuggestionResponse> = {},
): RouteSuggestionResponse {
  return {
    id: 700,
    place: makePlace({
      osmId: "N700",
      name: "National Museum",
      address: "Aleje Jerozolimskie 3, Warszawa",
      latitude: 52.2316,
      longitude: 21.0247,
    }),
    category: "MUSEUMS",
    reason: "Everyone picked museums",
    ...overrides,
  };
}

export function makeSuggestions(
  overrides: Partial<RouteSuggestionsResponse> = {},
): RouteSuggestionsResponse {
  return {
    suggestedBy: makeUser(),
    suggestedAt: FIXED_DATE,
    note: null,
    model: "test-model",
    suggestions: [makeSuggestion()],
    ...overrides,
  };
}

export function makeCompletion(
  overrides: Partial<RouteCompletionResponse> = {},
): RouteCompletionResponse {
  return {
    finishedOn: "2026-01-14",
    completedAt: FIXED_DATE,
    visibility: "FRIENDS",
    effectiveVisibility: "FRIENDS",
    participants: [makeUser()],
    ...overrides,
  };
}

/** The host Modal that components/ui/popup renders while visible. */
export function getModal() {
  const [modal] = screen.container.queryAll((node) => node.type === "Modal");
  if (!modal) throw new Error("No visible Modal");
  return modal;
}

/** Simulates the Android back button on the visible popup. */
export async function requestPopupClose() {
  await fireEvent(getModal(), "requestClose");
}

function refreshControlProps() {
  const [scrollView] = screen.container.queryAll(
    (node) => node.type === "RCTScrollView",
  );
  if (!scrollView) throw new Error("No scroll view");
  return scrollView.props.refreshControl.props;
}

/** The pull-to-refresh spinner state a list hands to its RefreshControl. */
export function isRefreshing(): boolean {
  return refreshControlProps().refreshing;
}

/**
 * Starts a pull to refresh, as the native RefreshControl does, without waiting for the
 * refresh to finish (so a test can look at the spinner while it runs).
 */
export async function pullToRefresh() {
  await act(() => {
    void refreshControlProps().onRefresh();
  });
}
