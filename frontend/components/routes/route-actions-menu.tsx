import { useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { router } from "expo-router";
import { Button } from "@/components/ui/button";
import { ConfirmCard } from "@/components/ui/confirm-card";
import { Popup } from "@/components/ui/popup";
import { PopupForm } from "@/components/ui/popup-form";
import { RoundButton } from "@/components/ui/round-button";
import { Separator } from "@/components/ui/separator";
import { SheetItem } from "@/components/ui/sheet-item";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useEntering } from "@/hooks/useEntering";
import { useProfile } from "@/hooks/useProfile";
import {
  useDeleteRoute,
  useRenameRoute,
  useReopenRoute,
} from "@/hooks/useRouteMutations";
import { cleanLine } from "@/lib/clean-text";
import { MaterialIcons } from "@/lib/icons";
import {
  MIN_STOPS_TO_FINISH,
  formatDoneMeta,
  formatStopCount,
  joinMeta,
} from "@/lib/route-format";
import type { ChatResponse, RouteResponse } from "@/lib/types/api";
import { cn } from "@/lib/utils";

const STEP_ENTERING = FadeIn.duration(200);
const MAX_NAME_LENGTH = 50;

type MenuStep = "menu" | "rename" | "delete" | "reopen";

export function hasRouteActions(route: RouteResponse) {
  return route.canEdit || route.chatId !== null;
}

export interface RouteActionsMenuProps {
  route: RouteResponse;
  chat?: ChatResponse;
  visible: boolean;
  onClose: () => void;
  onDeleted: () => void;
}

export function RouteActionsMenu({
  route,
  chat,
  visible,
  onClose,
  onDeleted,
}: RouteActionsMenuProps) {
  const { data: profile } = useProfile();
  const rename = useRenameRoute(route.id);
  const remove = useDeleteRoute(route.id);
  const reopen = useReopenRoute(route.id);
  const [now] = useState(() => Date.now());
  const [step, setStep] = useState<MenuStep>("menu");
  const stepEntering = useEntering(STEP_ENTERING);
  const [name, setName] = useState(route.name);
  const cleanedName = cleanLine(name);
  const creator = route.createdBy
    ? route.createdBy.id === profile?.id
      ? "you"
      : route.createdBy.firstName
    : null;

  const handleClose = () => {
    if (!rename.isPending && !remove.isPending && !reopen.isPending) onClose();
  };

  const handleAllRoutes = () => {
    if (route.chatId === null) return;
    onClose();
    router.push({
      pathname: "/chat/[chatId]/routes",
      params: { chatId: String(route.chatId) },
    });
  };

  const handleOpenDone = () => {
    onClose();
    router.push({
      pathname: "/route/[routeId]/done",
      params: { routeId: String(route.id) },
    });
  };

  const handleSave = () => {
    if (!cleanedName || rename.isPending) return;
    if (cleanedName === route.name) {
      onClose();
      return;
    }
    rename.mutate(cleanedName, { onSuccess: onClose });
  };

  if (step === "delete") {
    return (
      <Popup
        visible={visible}
        onClose={handleClose}
        testID="route-delete-dialog"
      >
        <Animated.View entering={stepEntering}>
          <ConfirmCard
            testID="route-delete"
            icon="delete"
            title={`Delete ${route.name}?`}
            message={getDeleteMessage(chat)}
            confirmLabel="Delete route"
            pendingLabel="Deleting…"
            isPending={remove.isPending}
            onConfirm={() => {
              if (route.chatId === null) return;
              remove.mutate(route.chatId, {
                onSuccess: () => {
                  onClose();
                  onDeleted();
                },
              });
            }}
            onCancel={handleClose}
          />
        </Animated.View>
      </Popup>
    );
  }

  if (step === "reopen") {
    return (
      <Popup
        visible={visible}
        onClose={handleClose}
        testID="route-reopen-dialog"
      >
        <Animated.View entering={stepEntering}>
          <ConfirmCard
            testID="route-reopen"
            icon="undo"
            title="Mark as not done?"
            message={`${route.name} goes back to planning. Its date, participants and visibility are cleared.`}
            confirmLabel="Mark as not done"
            pendingLabel="Saving…"
            destructive={false}
            isPending={reopen.isPending}
            onConfirm={() => reopen.mutate(undefined, { onSuccess: onClose })}
            onCancel={handleClose}
          />
        </Animated.View>
      </Popup>
    );
  }

  if (step === "rename") {
    return (
      <Popup
        visible={visible}
        onClose={handleClose}
        fitScreen
        testID="route-rename-dialog"
      >
        <Animated.View entering={stepEntering} className="shrink">
          <PopupForm
            footer={
              <>
                <Button
                  size="xl"
                  className="w-full"
                  disabled={!cleanedName || rename.isPending}
                  onPress={handleSave}
                  testID="route-rename-save"
                >
                  <Text className="text-2xl">
                    {rename.isPending ? "Saving…" : "Save"}
                  </Text>
                </Button>
                <Button
                  variant="secondary"
                  size="xl"
                  className="w-full"
                  disabled={rename.isPending}
                  onPress={handleClose}
                  testID="route-rename-cancel"
                >
                  <Text className="text-xl">Cancel</Text>
                </Button>
              </>
            }
          >
            <RouteIcon />

            <View className="w-full items-center gap-2 pb-5 pt-4">
              <Text className="text-center text-[22px] text-card-title">
                Rename route
              </Text>
              <Text className="text-center text-sm leading-5 text-card-muted">
                {getRenameMessage(chat)}
              </Text>
            </View>

            <TextField
              surface="card"
              testID="route-rename-name"
              label="Name"
              value={name}
              onChangeText={setName}
              maxLength={MAX_NAME_LENGTH}
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={handleSave}
              editable={!rename.isPending}
              containerClassName="w-full"
            />
          </PopupForm>
        </Animated.View>
      </Popup>
    );
  }

  return (
    <Popup
      visible={visible}
      onClose={onClose}
      className="pb-3 pt-6"
      testID="route-menu"
    >
      <View className="items-center gap-1 px-6 pb-4">
        <RouteIcon className="mb-1" />
        <Text
          numberOfLines={2}
          className="text-center text-xl leading-7 tracking-[0.5px] text-card-title"
        >
          {route.name}
        </Text>
        <Text className="text-center text-sm leading-5 tracking-[0.5px] text-card-muted">
          {joinMeta(
            creator && `Created by ${creator}`,
            route.completion
              ? formatDoneMeta(route.completion.finishedOn, now)
              : formatStopCount(route.stops.length),
          )}
        </Text>
      </View>

      <MenuDivider />
      {route.canEdit && route.completion && (
        <SheetItem
          label="Edit details"
          onPress={handleOpenDone}
          testID="route-menu-edit"
        />
      )}
      {route.canEdit && (
        <SheetItem
          label="Rename"
          onPress={() => setStep("rename")}
          testID="route-menu-rename"
        />
      )}
      {route.canEdit && !route.completion && (
        <SheetItem
          label="Mark as done"
          description={
            route.stops.length < MIN_STOPS_TO_FINISH
              ? `Add at least ${MIN_STOPS_TO_FINISH} stops`
              : undefined
          }
          disabled={route.stops.length < MIN_STOPS_TO_FINISH}
          onPress={handleOpenDone}
          testID="route-menu-done"
        />
      )}
      {route.canEdit && route.completion && (
        <SheetItem
          label="Mark as not done"
          onPress={() => setStep("reopen")}
          testID="route-menu-not-done"
        />
      )}
      {route.chatId !== null && (
        <SheetItem
          label="All routes in this chat"
          onPress={handleAllRoutes}
          testID="route-menu-all-routes"
        />
      )}
      {route.canEdit && (
        <>
          <MenuDivider />
          <SheetItem
            label="Delete route"
            tone="danger"
            onPress={() => setStep("delete")}
            testID="route-menu-delete"
          />
        </>
      )}

      <RoundButton
        icon="close"
        accessibilityLabel="Close"
        hitSlop={8}
        onPress={onClose}
        className="absolute right-4 top-4"
        testID="route-menu-close"
      />
    </Popup>
  );
}

function RouteIcon({ className }: { className?: string }) {
  return (
    <View
      className={cn(
        "h-14 w-14 items-center justify-center rounded-full bg-action",
        className,
      )}
    >
      <MaterialIcons
        name="route"
        size={28}
        className="text-action-foreground"
      />
    </View>
  );
}

function MenuDivider() {
  return (
    <View className="px-6 py-1">
      <Separator className="bg-card-divider/40" />
    </View>
  );
}

function getRenameMessage(chat?: ChatResponse) {
  if (chat?.type === "GROUP") {
    return `The new name shows for everyone in ${chat.name}.`;
  }
  const other = chat?.members[0];
  return other
    ? `The new name shows for you and ${other.firstName}.`
    : "The new name shows for everyone in this chat.";
}

function getDeleteMessage(chat?: ChatResponse) {
  if (chat?.type === "GROUP") {
    return `It's deleted for everyone in ${chat.name}.`;
  }
  const other = chat?.members[0];
  return other
    ? `It's deleted for you and ${other.firstName}.`
    : "It's deleted for everyone in this chat.";
}
