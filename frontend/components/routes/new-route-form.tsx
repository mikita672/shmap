import { useState } from "react";
import { View } from "react-native";
import { TravelModeSwitch } from "@/components/routes/travel-mode-switch";
import { Button } from "@/components/ui/button";
import { PopupForm } from "@/components/ui/popup-form";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { cleanLine, cleanText } from "@/lib/clean-text";
import { MaterialIcons } from "@/lib/icons";
import type { CreateRouteRequest, TravelMode } from "@/lib/types/api";

const MAX_NAME_LENGTH = 50;
const MAX_MESSAGE_LENGTH = 2000;

export interface NewRouteFormProps {
  description: string;
  isPending: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  onSubmit: (data: CreateRouteRequest) => void;
  onCancel: () => void;
}

export function NewRouteForm({
  description,
  isPending,
  submitLabel = "Create",
  cancelLabel = "Cancel",
  onSubmit,
  onCancel,
}: NewRouteFormProps) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [travelMode, setTravelMode] = useState<TravelMode>("WALKING");
  const cleanedName = cleanLine(name);

  const handleSubmit = () => {
    if (!cleanedName || isPending) return;
    onSubmit({
      name: cleanedName,
      travelMode,
      message: cleanText(message) || undefined,
    });
  };

  return (
    <PopupForm
      footer={
        <>
          <Button
            size="xl"
            className="w-full"
            testID="new-route-submit"
            disabled={!cleanedName || isPending}
            onPress={handleSubmit}
          >
            <Text className="text-2xl">
              {isPending ? "Creating…" : submitLabel}
            </Text>
          </Button>
          <Button
            variant="secondary"
            size="xl"
            className="w-full"
            testID="new-route-cancel"
            disabled={isPending}
            onPress={onCancel}
          >
            <Text className="text-xl">{cancelLabel}</Text>
          </Button>
        </>
      }
    >
      <View className="h-14 w-14 items-center justify-center rounded-full bg-action">
        <MaterialIcons
          name="route"
          size={28}
          className="text-action-foreground"
        />
      </View>

      <View className="w-full items-center gap-2 pb-5 pt-4">
        <Text className="text-center text-[22px] text-card-title">
          New shared route
        </Text>
        <Text className="text-center text-sm leading-5 text-card-muted">
          {description}
        </Text>
      </View>

      <View className="w-full gap-4">
        <TextField
          surface="card"
          label="Name"
          testID="new-route-name"
          value={name}
          onChangeText={setName}
          maxLength={MAX_NAME_LENGTH}
          placeholder="e.g. Sunday walk"
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
          editable={!isPending}
        />
        <TextField
          surface="card"
          label="Message (optional)"
          testID="new-route-message"
          value={message}
          onChangeText={setMessage}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder="Add a note for the chat"
          multiline
          className="h-24 sm:h-24"
          editable={!isPending}
        />
        <View className="flex-row items-center pl-7">
          <Text className="flex-1 text-sm leading-5 text-card-muted">
            Travel mode
          </Text>
          <TravelModeSwitch
            testID="new-route-mode"
            value={travelMode}
            onValueChange={isPending ? undefined : setTravelMode}
          />
        </View>
      </View>
    </PopupForm>
  );
}
