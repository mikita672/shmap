import { useEffect, useState } from "react";
import { ActivityIndicator, View, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSharedValue } from "react-native-reanimated";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ReadOnlyBar } from "@/components/chats/read-only-bar";
import { NextStopCard } from "@/components/routes/next-stop-card";
import { OpenInMapsPopup } from "@/components/routes/open-in-maps-popup";
import {
  RouteActionsMenu,
  hasRouteActions,
} from "@/components/routes/route-actions-menu";
import { RouteCredit } from "@/components/routes/route-credit";
import { RouteHeader } from "@/components/routes/route-header";
import { RouteMap } from "@/components/routes/route-map";
import { RouteSheet } from "@/components/routes/route-sheet";
import { SuggestionsView } from "@/components/routes/suggestions-view";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { Text } from "@/components/ui/text";
import { TitleHeader } from "@/components/ui/title-header";
import { chatQueryOptions } from "@/hooks/useChat";
import { removeRouteFromFeed } from "@/hooks/useFeed";
import { useLocationPermission } from "@/hooks/useLocationPermission";
import { useMapSupport } from "@/hooks/useMapSupport";
import { useNearStop } from "@/hooks/useNearStop";
import { useOpenRouteInMaps } from "@/hooks/useOpenRouteInMaps";
import { useRoute } from "@/hooks/useRoute";
import {
  useRemoveStop,
  useReorderStops,
  useRetryPath,
  useSetTravelMode,
} from "@/hooks/useRouteMutations";
import { endRouteProgress, useRouteProgress } from "@/hooks/useRouteProgress";
import { useRouteSuggestions } from "@/hooks/useRouteSuggestions";
import { useStalePathRetry } from "@/hooks/useStalePathRetry";
import { getChatTitle } from "@/lib/chat-preview";
import { openStopInMaps } from "@/lib/map-apps";
import { MIN_STOPS_TO_FINISH } from "@/lib/route-format";
import { getNextStop } from "@/lib/route-progress";
import { saveGpx } from "@/lib/save-gpx";
import { AuthErrorCode, type RouteStopResponse } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export default function RouteScreen() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const sheetPosition = useSharedValue(height);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMapsPopupOpen, setIsMapsPopupOpen] = useState(false);
  const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<
    number | null
  >(null);
  const [menuKey, setMenuKey] = useState(0);
  const { data: route, isPending, error, refetch } = useRoute(Number(routeId));
  const { data: chat } = useQuery({
    ...chatQueryOptions(route?.chatId ?? 0),
    enabled: route?.chatId != null,
  });
  const setTravelMode = useSetTravelMode(Number(routeId));
  const retryPath = useRetryPath(Number(routeId));
  const removeStop = useRemoveStop(Number(routeId));
  const reorderStops = useReorderStops(Number(routeId));
  const { data: suggestions } = useRouteSuggestions(
    Number(routeId),
    route?.member === true,
  );
  const { data: locationEnabled } = useLocationPermission();
  const { data: mapSupport } = useMapSupport();
  const routeApps = mapSupport?.routeApps ?? [];
  const canOpenStop = mapSupport?.canOpenStop === true;
  const {
    passedStopIds,
    isPending: isProgressPending,
    start,
    passStop,
    end,
  } = useRouteProgress(Number(routeId));
  useStalePathRetry(route?.member ? route : undefined, () =>
    retryPath.mutate(),
  );
  const isDeleted = isErrorCode(error, AuthErrorCode.ROUTE_NOT_FOUND);
  const nextStop =
    route && !isDeleted && passedStopIds
      ? getNextStop(route.stops, passedStopIds)
      : null;
  const isNearNextStop = useNearStop(nextStop?.stop);
  const canOpenInMaps = !isDeleted && !!route && route.stops.length > 0;
  const isMapsPopupVisible = isMapsPopupOpen && canOpenInMaps;
  const { locatingApp, openRoute, cancelOpening } = useOpenRouteInMaps({
    isPopupVisible: isMapsPopupVisible,
    closePopup: () => setIsMapsPopupOpen(false),
  });
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isDeleted) return;
    void removeRouteFromFeed(queryClient, Number(routeId));
    endRouteProgress(queryClient, Number(routeId));
  }, [isDeleted, queryClient, routeId]);

  if (route && !isDeleted) {
    const canEditPlan = route.canEdit && route.completion === null;
    const canFinish = canEditPlan && route.stops.length >= MIN_STOPS_TO_FINISH;
    const isAfterLastStop = passedStopIds !== null && !nextStop;

    const openStop = (stop: RouteStopResponse) =>
      openStopInMaps(stop.place, route.travelMode);

    const goStopByStop = async () => {
      setIsMapsPopupOpen(false);
      const isOpened = await openStop(nextStop?.stop ?? route.stops[0]);
      if (isOpened && !nextStop) start();
    };

    const exportGpx = async () => {
      cancelOpening();
      await saveGpx(route);
      setIsMapsPopupOpen(false);
    };

    const leaveStop = () => {
      if (!passedStopIds || !nextStop) return;
      const stopId = nextStop.stop.id;
      const isLast = !getNextStop(route.stops, [...passedStopIds, stopId]);
      if (isLast && !canFinish) end();
      else passStop(stopId);
    };

    const openDone = () =>
      router.push({
        pathname: "/route/[routeId]/done",
        params: { routeId: String(route.id) },
      });

    return (
      <View testID="screen-route" className="flex-1 bg-background">
        <RouteMap
          route={route}
          sheetPosition={sheetPosition}
          selectedStopId={selectedStopId}
          onSelectStop={(stopId) => {
            setIsSuggestionsOpen(false);
            setSelectedSuggestionId(null);
            setSelectedStopId(stopId);
          }}
          suggestions={isSuggestionsOpen ? suggestions?.suggestions : undefined}
          selectedSuggestionId={selectedSuggestionId}
          onSelectSuggestion={setSelectedSuggestionId}
          fitKey={fitKey}
          locationEnabled={locationEnabled}
        />
        <RouteCredit sheetPosition={sheetPosition} />
        <RouteSheet
          route={route}
          animatedPosition={sheetPosition}
          selectedStopId={selectedStopId}
          onSelectStop={setSelectedStopId}
          onNavigateToStop={canOpenStop ? openStop : undefined}
          nextStopCard={
            nextStop || (isAfterLastStop && canFinish) ? (
              <NextStopCard
                nextStop={nextStop}
                stopCount={route.stops.length}
                isNearby={isNearNextStop}
                onNavigate={
                  nextStop && canOpenStop
                    ? () => openStop(nextStop.stop)
                    : undefined
                }
                onArrive={leaveStop}
                onSkip={leaveStop}
                onFinish={openDone}
                onEnd={end}
              />
            ) : undefined
          }
          onRemoveStop={
            canEditPlan
              ? (stopId) => {
                  setSelectedStopId(null);
                  removeStop.mutate(stopId);
                }
              : undefined
          }
          notice={
            !route.canEdit && chat?.type === "DIRECT" && chat.members[0] ? (
              <ReadOnlyBar
                firstName={chat.members[0].firstName}
                username={chat.members[0].username}
                note="You can still see this route."
                addFriendHint={`Add ${chat.members[0].firstName} as a friend again to plan it together.`}
                className="bg-transparent px-0 pb-0 pt-2"
              />
            ) : undefined
          }
          onReorderStops={
            canEditPlan ? (stopIds) => reorderStops.mutate(stopIds) : undefined
          }
          onAddPlace={
            canEditPlan
              ? () =>
                  router.push({
                    pathname: "/route/[routeId]/add-stop",
                    params: { routeId: String(route.id) },
                  })
              : undefined
          }
          onTravelModeChange={
            canEditPlan ? (mode) => setTravelMode.mutate(mode) : undefined
          }
          onRetryPath={route.member ? () => retryPath.mutate() : undefined}
          onEditCompletion={openDone}
          onOpenInMaps={
            canOpenInMaps ? () => setIsMapsPopupOpen(true) : undefined
          }
          suggestionCount={suggestions?.suggestions.length}
          onOpenSuggestions={
            route.member
              ? () => {
                  setSelectedStopId(null);
                  setIsSuggestionsOpen(true);
                  setFitKey((key) => key + 1);
                }
              : undefined
          }
          suggestionsView={
            isSuggestionsOpen ? (
              <SuggestionsView
                route={route}
                chat={chat}
                suggestions={suggestions}
                memberCount={chat ? chat.members.length + 1 : undefined}
                selectedSuggestionId={selectedSuggestionId}
                onSelectSuggestion={setSelectedSuggestionId}
                onAsked={() => setFitKey((key) => key + 1)}
                onClose={() => {
                  setSelectedSuggestionId(null);
                  setIsSuggestionsOpen(false);
                }}
              />
            ) : undefined
          }
        />
        <RouteHeader
          name={route.name}
          chatTitle={chat ? getChatTitle(chat) : undefined}
          onMore={
            hasRouteActions(route)
              ? () => {
                  setMenuKey((key) => key + 1);
                  setIsMenuOpen(true);
                }
              : undefined
          }
        />
        <RouteActionsMenu
          key={menuKey}
          route={route}
          chat={chat}
          visible={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          onDeleted={() => {
            end();
            router.back();
          }}
        />
        <OpenInMapsPopup
          route={route}
          apps={routeApps}
          nextStop={nextStop}
          visible={isMapsPopupVisible}
          locatingApp={locatingApp}
          onSelect={(app) => void openRoute(route, app)}
          onStopByStop={canOpenStop ? goStopByStop : undefined}
          stopByStopDisabled={isProgressPending}
          onExport={() => void exportGpx()}
          onClose={() => setIsMapsPopupOpen(false)}
        />
      </View>
    );
  }

  return (
    <View testID="screen-route" className="flex-1 bg-background">
      <TitleHeader title="Route" />

      {isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : isDeleted ? (
        <View className="flex-1 justify-center px-6">
          <NoteCard
            title="This route isn't available"
            description="It was deleted, or you can no longer see it"
          />
        </View>
      ) : (
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-center">
            {getErrorMessage(error, "Couldn't load this route")}
          </Text>
          <Button onPress={() => refetch()} testID="route-retry">
            <Text>Retry</Text>
          </Button>
        </View>
      )}
    </View>
  );
}
