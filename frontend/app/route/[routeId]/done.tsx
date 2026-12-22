import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PickerRow } from "@/components/chats/picker-row";
import { DateRow } from "@/components/routes/date-row";
import { VisibilityOption } from "@/components/routes/visibility-option";
import { Button } from "@/components/ui/button";
import { NoteCard } from "@/components/ui/note-card";
import { SectionLabel } from "@/components/ui/section-label";
import { Text } from "@/components/ui/text";
import { TitleHeader } from "@/components/ui/title-header";
import { chatQueryOptions } from "@/hooks/useChat";
import { useProfile } from "@/hooks/useProfile";
import { useRoute } from "@/hooks/useRoute";
import { useCompleteRoute } from "@/hooks/useRouteMutations";
import { endRouteProgress } from "@/hooks/useRouteProgress";
import { toLocalDateString } from "@/lib/local-date";
import { getParticipantCandidates } from "@/lib/route-participants";
import { VISIBILITY_OPTIONS } from "@/lib/route-format";
import { AuthErrorCode, type RouteVisibility } from "@/lib/types/api";
import { getErrorMessage, isErrorCode } from "@/lib/utils/error";

export default function DoneRouteScreen() {
  const insets = useSafeAreaInsets();
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const numericRouteId = Number(routeId);
  const { data: route, isPending, error, refetch } = useRoute(numericRouteId);
  const { data: chat } = useQuery({
    ...chatQueryOptions(route?.chatId ?? 0),
    enabled: route?.chatId != null,
  });
  const { data: me } = useProfile();
  const complete = useCompleteRoute(numericRouteId);
  const queryClient = useQueryClient();
  const completion = route?.completion ?? null;
  const isEditing = completion !== null;
  const [today] = useState(() => toLocalDateString(new Date()));
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [excludedOverride, setExcludedOverride] = useState<Set<number> | null>(
    null,
  );
  const [visibilityOverride, setVisibilityOverride] =
    useState<RouteVisibility | null>(null);
  const date = dateOverride ?? completion?.finishedOn ?? today;
  const visibility = visibilityOverride ?? completion?.visibility ?? "FRIENDS";

  const candidates =
    me && chat
      ? getParticipantCandidates(
          me,
          chat.members,
          route?.completion?.participants ?? [],
        )
      : [];
  const listedIds = new Set(completion?.participants.map((user) => user.id));
  const excludedIds =
    excludedOverride ??
    new Set(
      completion
        ? candidates
            .filter((candidate) => !listedIds.has(candidate.id))
            .map((candidate) => candidate.id)
        : [],
    );
  const participantIds = candidates
    .filter((candidate) => !excludedIds.has(candidate.id))
    .map((candidate) => candidate.id);

  const handleToggle = (userId: number) => {
    const next = new Set(excludedIds);
    if (next.has(userId)) {
      next.delete(userId);
    } else {
      next.add(userId);
    }
    setExcludedOverride(next);
  };

  const handleSubmit = () => {
    if (participantIds.length === 0 || complete.isPending) return;
    complete.mutate(
      { finishedOn: date, participantIds, visibility },
      {
        onSuccess: () => {
          if (!isEditing) endRouteProgress(queryClient, numericRouteId);
          router.back();
        },
      },
    );
  };

  if (!route) {
    return (
      <View testID="screen-route-done" className="flex-1 bg-background">
        <TitleHeader title="Mark as done" />
        {isPending ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" />
          </View>
        ) : isErrorCode(error, AuthErrorCode.ROUTE_NOT_FOUND) ? (
          <View className="flex-1 justify-center px-6">
            <NoteCard
              title="This route was deleted"
              description="Someone in the chat deleted it, or you're no longer in this chat"
            />
          </View>
        ) : (
          <View className="flex-1 items-center justify-center gap-4 px-6">
            <Text className="text-center">
              {getErrorMessage(error, "Couldn't load this route")}
            </Text>
            <Button testID="route-done-retry" onPress={() => refetch()}>
              <Text>Retry</Text>
            </Button>
          </View>
        )}
      </View>
    );
  }

  return (
    <View testID="screen-route-done" className="flex-1 bg-background">
      <TitleHeader title={isEditing ? "Edit details" : "Mark as done"} />

      <ScrollView contentContainerClassName="gap-4 px-6 pt-4">
        <DateRow
          testID="route-done-date"
          value={date}
          onChange={setDateOverride}
          disabled={complete.isPending}
        />

        {candidates.length > 0 && (
          <View className="gap-2">
            <SectionLabel
              title={`Who took part · ${candidates.length}`}
              detail={`${participantIds.length} selected`}
            />
            {candidates.map((candidate) => (
              <PickerRow
                key={candidate.id}
                testID={`route-done-participant-${candidate.id}`}
                name={candidate.name}
                subtitle={candidate.subtitle}
                avatarUrl={candidate.avatarUrl}
                selected={excludedIds.has(candidate.id) ? "off" : "on"}
                onPress={() => handleToggle(candidate.id)}
              />
            ))}
          </View>
        )}

        <View className="gap-2">
          <SectionLabel title="Who can see it" />
          {VISIBILITY_OPTIONS.map((option) => (
            <VisibilityOption
              key={option.value}
              testID={`route-done-${option.value.toLowerCase()}`}
              title={option.title}
              description={option.description}
              selected={visibility === option.value}
              disabled={complete.isPending}
              onPress={() => setVisibilityOverride(option.value)}
            />
          ))}
          <Text className="px-5 text-[13px] leading-4 text-secondary">
            Private accounts still show it only to their friends
          </Text>
        </View>
      </ScrollView>

      <View className="px-6 pt-4" style={{ paddingBottom: insets.bottom + 24 }}>
        <Button
          testID="route-done-submit"
          size="xl"
          disabled={participantIds.length === 0 || complete.isPending}
          onPress={handleSubmit}
        >
          <Text className="text-2xl">
            {complete.isPending
              ? "Saving…"
              : isEditing
                ? "Save"
                : "Mark as done"}
          </Text>
        </Button>
      </View>
    </View>
  );
}
