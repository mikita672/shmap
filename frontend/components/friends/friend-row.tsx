import { useState } from "react";
import { Pressable, View } from "react-native";
import { VerifiedPopup } from "@/components/profile/verified-popup";
import { Avatar } from "@/components/ui/avatar";
import { PillButton } from "@/components/ui/pill-button";
import { RoundButton } from "@/components/ui/round-button";
import { Text } from "@/components/ui/text";
import { VerifiedTick } from "@/components/ui/verified-tick";
import { MaterialIcons, type MaterialIconName } from "@/lib/icons";
import { cn } from "@/lib/utils";

const MIN_TOUCH_TARGET = 48;

type FriendRowTrailingProps =
  | { variant: "actions"; onMessage?: () => void; onMore: () => void }
  | { variant: "request"; onAccept: () => void; onDecline: () => void }
  | { variant: "sent"; label?: string; onCancel: () => void }
  | { variant: "suggestion"; onAdd: () => void; onDismiss: () => void }
  | { variant: "add"; onAdd: () => void }
  | { variant: "accept"; onAccept: () => void }
  | { variant: "unblock"; onUnblock: () => void }
  | { variant: "friends" }
  | { variant: "plain" };

export type FriendRowProps = FriendRowTrailingProps & {
  name: string;
  subtitle: string;
  avatarUrl?: string | null;
  verified?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
};

export function FriendRow({
  name,
  subtitle,
  avatarUrl,
  verified = false,
  disabled = false,
  onPress,
  onLongPress,
  testID,
  ...trailing
}: FriendRowProps) {
  const [verifiedPopupVisible, setVerifiedPopupVisible] = useState(false);

  return (
    <View className="h-16 flex-row items-center gap-3 rounded-full bg-action pl-2 pr-3">
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={!onPress && !onLongPress}
        accessibilityRole={onPress ? "button" : undefined}
        testID={testID}
        className="flex-1 flex-row items-center gap-3 active:opacity-80"
      >
        <Avatar uri={avatarUrl} tone="surface" />
        <View className="flex-1">
          <View className="flex-row items-center gap-1">
            <Text
              numberOfLines={1}
              className="shrink text-base leading-6 tracking-[0.5px] text-action-foreground"
            >
              {name}
            </Text>
            {verified && (
              <VerifiedTick
                size={16}
                onPress={() => setVerifiedPopupVisible(true)}
                testID={testID && `${testID}-verified`}
              />
            )}
          </View>
          <Text
            numberOfLines={1}
            className="text-sm leading-5 tracking-[0.5px] text-secondary"
          >
            {subtitle}
          </Text>
        </View>
      </Pressable>

      <FriendRowTrailing
        {...trailing}
        name={name}
        disabled={disabled}
        testID={testID}
      />

      {verified && (
        <VerifiedPopup
          visible={verifiedPopupVisible}
          fullName={name}
          onClose={() => setVerifiedPopupVisible(false)}
        />
      )}
    </View>
  );
}

function FriendRowTrailing(
  props: FriendRowTrailingProps & {
    name: string;
    disabled: boolean;
    testID?: string;
  },
) {
  switch (props.variant) {
    case "actions":
      return (
        <View className="flex-row items-center gap-2">
          <RoundButton
            icon="chat-bubble-outline"
            variant="tonal"
            accessibilityLabel={`Message ${props.name}`}
            disabled={props.disabled || !props.onMessage}
            testID={props.testID && `${props.testID}-message`}
            onPress={props.onMessage}
          />
          <RowIconButton
            icon="more-vert"
            size={24}
            accessibilityLabel={`More actions for ${props.name}`}
            disabled={props.disabled}
            testID={props.testID && `${props.testID}-more`}
            onPress={props.onMore}
          />
        </View>
      );
    case "request":
      return (
        <View className="flex-row items-center gap-2">
          <RoundButton
            icon="check"
            variant="filled"
            accessibilityLabel={`Accept ${props.name}`}
            disabled={props.disabled}
            testID={props.testID && `${props.testID}-accept`}
            onPress={props.onAccept}
          />
          <RoundButton
            icon="close"
            variant="tonal"
            accessibilityLabel={`Decline ${props.name}`}
            disabled={props.disabled}
            testID={props.testID && `${props.testID}-decline`}
            onPress={props.onDecline}
          />
        </View>
      );
    case "sent":
      return (
        <PillButton
          label={props.label ?? "Cancel"}
          variant="tonal"
          accessibilityLabel={`Cancel request to ${props.name}`}
          disabled={props.disabled}
          testID={props.testID && `${props.testID}-cancel`}
          onPress={props.onCancel}
        />
      );
    case "suggestion":
      return (
        <View className="flex-row items-center gap-2">
          <PillButton
            label="Add"
            accessibilityLabel={`Add ${props.name}`}
            disabled={props.disabled}
            testID={props.testID && `${props.testID}-add`}
            onPress={props.onAdd}
          />
          <RowIconButton
            icon="close"
            size={20}
            accessibilityLabel={`Dismiss ${props.name}`}
            disabled={props.disabled}
            testID={props.testID && `${props.testID}-dismiss`}
            onPress={props.onDismiss}
          />
        </View>
      );
    case "add":
      return (
        <PillButton
          label="Add"
          accessibilityLabel={`Add ${props.name}`}
          disabled={props.disabled}
          testID={props.testID && `${props.testID}-add`}
          onPress={props.onAdd}
        />
      );
    case "accept":
      return (
        <PillButton
          label="Accept"
          accessibilityLabel={`Accept ${props.name}`}
          disabled={props.disabled}
          testID={props.testID && `${props.testID}-accept`}
          onPress={props.onAccept}
        />
      );
    case "unblock":
      return (
        <PillButton
          label="Unblock"
          variant="tonal"
          accessibilityLabel={`Unblock ${props.name}`}
          disabled={props.disabled}
          testID={props.testID && `${props.testID}-unblock`}
          onPress={props.onUnblock}
        />
      );
    case "friends":
      return (
        <Text className="px-4 text-sm font-medium leading-5 tracking-[0.5px] text-secondary">
          Friends
        </Text>
      );
    case "plain":
      return null;
    default:
      return props satisfies never;
  }
}

interface RowIconButtonProps {
  icon: MaterialIconName;
  size: number;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
  testID?: string;
}

function RowIconButton({
  icon,
  size,
  accessibilityLabel,
  disabled,
  onPress,
  testID,
}: RowIconButtonProps) {
  const verticalSlop = (MIN_TOUCH_TARGET - size) / 2;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: verticalSlop, bottom: verticalSlop, left: 4, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      className={cn("active:opacity-60", disabled && "opacity-50")}
    >
      <MaterialIcons name={icon} size={size} className="text-secondary" />
    </Pressable>
  );
}
