import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshControl } from "@/components/ui/refresh-control";
import { publicProfileQueryOptions } from "@/hooks/usePublicProfile";
import { useRefreshByUser } from "@/hooks/useRefreshByUser";

export interface ProfileListNoteProps {
  username: string;
  children: ReactNode;
}

export function ProfileListNote({ username, children }: ProfileListNoteProps) {
  const queryClient = useQueryClient();
  const { isRefetchingByUser, refetchByUser } = useRefreshByUser(() =>
    queryClient.invalidateQueries({
      queryKey: publicProfileQueryOptions(username).queryKey,
    }),
  );

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="flex-grow justify-center px-6"
      refreshControl={
        <RefreshControl
          refreshing={isRefetchingByUser}
          onRefresh={refetchByUser}
          className="bg-action text-secondary"
          testID="profile-list-refresh"
        />
      }
    >
      {children}
    </ScrollView>
  );
}
