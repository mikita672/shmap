import { useState } from "react";
import { FlatList, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PickerRow } from "@/components/chats/picker-row";
import { Button } from "@/components/ui/button";
import { GroupAvatar } from "@/components/ui/group-avatar";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { TitleHeader } from "@/components/ui/title-header";
import { useCreateGroup } from "@/hooks/useChatMutations";
import { useFriends } from "@/hooks/useFriends";
import { useProfile } from "@/hooks/useProfile";
import { cleanLine } from "@/lib/clean-text";
import { KeyboardAvoidingView } from "@/lib/keyboard";
import { parseMemberIds } from "@/lib/member-ids";
import { pickedFriends } from "@/lib/picked-friends";

export default function NewGroupDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { memberIds } = useLocalSearchParams<{ memberIds?: string }>();
  const [groupName, setGroupName] = useState("");
  const createGroup = useCreateGroup();

  const { data: me } = useProfile();
  const { data: friends } = useFriends();

  const picked = pickedFriends(friends, parseMemberIds(memberIds));
  const cleanedName = cleanLine(groupName);
  const canCreate =
    cleanedName.length > 0 && picked.length > 0 && !createGroup.isPending;

  const members = [
    {
      id: me?.id ?? 0,
      name: me ? `${me.firstName} ${me.lastName}`.trim() || me.username : "You",
      subtitle: "you",
      avatarUrl: me?.avatarUrl,
    },
    ...picked.map((friend) => ({
      id: friend.user.id,
      name: `${friend.user.firstName} ${friend.user.lastName}`.trim(),
      subtitle: `@${friend.user.username}`,
      avatarUrl: friend.user.avatarUrl,
    })),
  ];

  const handleCreate = () => {
    if (!canCreate) {
      return;
    }
    createGroup.mutate({
      name: cleanedName,
      memberIds: picked.map((friend) => friend.user.id),
    });
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      className="flex-1 bg-background"
      testID="screen-new-group-details"
    >
      <TitleHeader title="New group" />

      <FlatList
        data={members}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ItemSeparatorComponent={RowGap}
        contentContainerClassName="px-6 pb-6"
        ListHeaderComponent={
          <View className="gap-6 pb-6">
            <View className="items-center pt-2">
              <GroupAvatar size={96} />
            </View>

            <TextField
              label="Group name"
              testID="new-group-name"
              maxLength={50}
              value={groupName}
              onChangeText={setGroupName}
              returnKeyType="done"
              onSubmitEditing={handleCreate}
            />

            <Text
              role="heading"
              className="text-sm font-medium leading-5 tracking-[0.5px] text-secondary"
            >
              Members · {members.length}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <PickerRow
            name={item.name}
            subtitle={item.subtitle}
            avatarUrl={item.avatarUrl}
            showCheck={false}
          />
        )}
      />

      <View className="px-6 pt-4" style={{ paddingBottom: insets.bottom + 24 }}>
        <Button
          size="xl"
          disabled={!canCreate}
          onPress={handleCreate}
          testID="new-group-create"
        >
          <Text className="text-2xl">
            {createGroup.isPending ? "Creating…" : "Create group"}
          </Text>
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}

function RowGap() {
  return <View className="h-2" />;
}
