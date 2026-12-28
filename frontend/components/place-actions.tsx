import { Share } from "react-native";
import { router } from "expo-router";
import { toast } from "sonner-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { PlaceDetails } from "@/lib/api/geocoding";
import { Ionicons, MaterialIcons } from "@/lib/icons";
import { toChatPlace } from "@/lib/chat-place";
import { getPlaceCopyText, getPlaceShareText } from "@/lib/place-format";

export function openSendPlace(place: PlaceDetails) {
  router.push({
    pathname: "/send-place",
    params: { place: JSON.stringify(toChatPlace(place)) },
  });
}

export async function copyText(text: string) {
  try {
    const Clipboard = await import("expo-clipboard");
    await Clipboard.setStringAsync(text);
    toast.success("Copied to clipboard");
  } catch (error) {
    toast.error("Clipboard requires app rebuild");
    console.warn(
      "expo-clipboard native module missing. Rebuild your app.",
      error,
    );
  }
}

export function copyPlace(place: PlaceDetails) {
  return copyText(getPlaceCopyText(place));
}

export async function sharePlace(place: PlaceDetails) {
  try {
    await Share.share({ message: getPlaceShareText(place), title: place.name });
  } catch (error: unknown) {
    if (error instanceof Error && error.message !== "User did not share") {
      toast.error("Unable to share");
    }
  }
}

export function CopyPlaceButton({ place }: { place: PlaceDetails }) {
  return (
    <Button
      variant="surface-outline"
      className="h-auto min-h-11 min-w-[30%] shrink grow rounded-xl px-2"
      testID="place-copy"
      onPress={() => copyPlace(place)}
      accessibilityLabel="Copy place info"
    >
      <Ionicons name="copy-outline" size={16} className="text-on-surface" />
      <Text>Copy</Text>
    </Button>
  );
}

export function SharePlaceButton({ place }: { place: PlaceDetails }) {
  return (
    <Button
      variant="surface-outline"
      className="h-auto min-h-11 min-w-[30%] shrink grow rounded-xl px-2"
      testID="place-share"
      onPress={() => sharePlace(place)}
      accessibilityLabel="Share place"
    >
      <Ionicons
        name="share-social-outline"
        size={16}
        className="text-on-surface"
      />
      <Text>Share</Text>
    </Button>
  );
}

export interface SendPlaceButtonProps {
  label?: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}

export function SendPlaceButton({
  label = "Send",
  disabled,
  onPress,
  testID,
}: SendPlaceButtonProps) {
  return (
    <Button
      className="h-auto min-h-11 min-w-[30%] shrink grow rounded-xl px-2"
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      accessibilityLabel={label}
    >
      <MaterialIcons
        name="send"
        size={16}
        className="text-primary-foreground"
      />
      <Text className="text-sm">{label}</Text>
    </Button>
  );
}
