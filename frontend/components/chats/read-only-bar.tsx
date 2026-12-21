import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { PillButton } from "@/components/ui/pill-button";
import { Text } from "@/components/ui/text";
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useSendFriendRequest,
} from "@/hooks/useFriendRequestMutations";
import { publicProfileQueryOptions } from "@/hooks/usePublicProfile";
import { cn } from "@/lib/utils";

export interface ReadOnlyBarProps {
  firstName: string;
  username?: string;
  note?: string;
  addFriendHint?: string;
  className?: string;
}

export function ReadOnlyBar({
  firstName,
  username,
  note = "You can still read this chat.",
  addFriendHint = `Add ${firstName} as a friend again to send messages.`,
  className,
}: ReadOnlyBarProps) {
  const { data: profile } = useQuery({
    ...publicProfileQueryOptions(username ?? ""),
    refetchOnMount: "always",
  });
  const send = useSendFriendRequest();
  const accept = useAcceptFriendRequest();
  const cancel = useCancelFriendRequest();
  const disabled = send.isPending || accept.isPending || cancel.isPending;

  function renderPill() {
    if (!profile) return null;

    switch (profile.relationship) {
      case "NONE":
        return (
          <PillButton
            variant="tonal"
            label="Add friend"
            disabled={disabled}
            onPress={() => send.mutate(profile.user.id)}
            testID="read-only-add"
          />
        );
      case "REQUESTED":
        return (
          <PillButton
            variant="tonal"
            label="Requested"
            disabled={disabled}
            accessibilityHint="Cancels your friend request"
            onPress={() => cancel.mutate(profile.requestId)}
            testID="read-only-requested"
          />
        );
      case "INCOMING":
        return (
          <PillButton
            variant="tonal"
            label="Accept"
            disabled={disabled}
            onPress={() => accept.mutate(profile.requestId)}
            testID="read-only-accept"
          />
        );
      case "FRIENDS":
      case "SELF":
        return null;
      default:
        return profile satisfies never;
    }
  }

  const pill = renderPill();

  return (
    <View
      testID="read-only-bar"
      className={cn("bg-background px-[26px] pb-3 pt-2", className)}
    >
      <View className="items-center gap-3 rounded-[28px] bg-action px-6 py-4">
        <View className="items-center gap-1">
          <Text className="text-center text-base font-medium leading-6 text-action-foreground">
            You&apos;re no longer friends
          </Text>
          <Text className="text-center text-sm leading-5 text-secondary">
            {pill ? `${note} ${addFriendHint}` : note}
          </Text>
        </View>
        {pill}
      </View>
    </View>
  );
}
