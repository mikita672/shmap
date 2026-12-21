import type { ComponentProps } from "react";
import { Modal, View, Pressable, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { Ionicons } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { toast } from "sonner-native";

interface ChangeAvatarSheetProps {
  visible: boolean;
  onClose: () => void;
  onPickImage: (asset: ImagePicker.ImagePickerAsset) => void;
  onRemove: () => void;
  hasCurrentAvatar: boolean;
}

export function ChangeAvatarSheet({
  visible,
  onClose,
  onPickImage,
  onRemove,
  hasCurrentAvatar,
}: ChangeAvatarSheetProps) {
  const handlePickFromLibrary = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Permission Required",
          "Please grant media library access in your system settings to choose a photo.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        onPickImage(result.assets[0]);
        onClose();
      }
    } catch (err) {
      console.error("Failed to pick image:", err);
      toast.error("Failed to pick image");
    }
  };

  const handleTakePhoto = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Permission Required",
          "Please grant camera access in your system settings to take a photo.",
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        onPickImage(result.assets[0]);
        onClose();
      }
    } catch (err) {
      console.error("Failed to take photo:", err);
      toast.error("Failed to take photo");
    }
  };

  const handleRemove = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onRemove();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        testID="avatar-sheet-backdrop"
        className="flex-1 bg-black/60 justify-end"
        onPress={onClose}
      >
        <Pressable
          testID="avatar-sheet"
          className="gap-4 rounded-t-3xl bg-card px-6 pb-10 pt-3"
          onPress={(e) => e.stopPropagation()}
        >
          <View className="items-center">
            <View className="mb-3 h-1.5 w-12 rounded-full bg-card-muted/40" />
            <Text className="text-lg font-bold text-card-title">
              Change Profile Photo
            </Text>
            <Text className="mt-0.5 text-center text-xs text-card-muted">
              Choose an image for your profile and map marker
            </Text>
          </View>

          <View className="gap-2">
            <AvatarOption
              testID="avatar-library"
              icon="images-outline"
              label="Choose from Library"
              description="Pick a photo from your gallery"
              onPress={handlePickFromLibrary}
            />
            <AvatarOption
              testID="avatar-camera"
              icon="camera-outline"
              label="Take Photo"
              description="Capture a new picture using camera"
              onPress={handleTakePhoto}
            />
            {hasCurrentAvatar && (
              <AvatarOption
                testID="avatar-remove"
                icon="trash-outline"
                label="Remove Photo"
                description="Reset to default initials"
                danger
                onPress={handleRemove}
              />
            )}
          </View>

          <Button
            variant="secondary"
            size="xl"
            className="w-full"
            testID="avatar-cancel"
            onPress={onClose}
          >
            <Text className="text-xl">Cancel</Text>
          </Button>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface AvatarOptionProps {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  description: string;
  danger?: boolean;
  onPress: () => void;
  testID?: string;
}

function AvatarOption({
  icon,
  label,
  description,
  danger = false,
  onPress,
  testID,
}: AvatarOptionProps) {
  return (
    <Pressable
      testID={testID}
      className="flex-row items-center gap-3.5 rounded-2xl bg-on-surface/10 p-3.5 active:opacity-60"
      onPress={onPress}
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-on-surface/10">
        <Ionicons
          name={icon}
          size={20}
          className={danger ? "text-card-danger" : "text-on-surface"}
        />
      </View>
      <View className="flex-1">
        <Text
          className={cn(
            "font-semibold",
            danger ? "text-card-danger" : "text-card-title",
          )}
        >
          {label}
        </Text>
        <Text className="text-xs text-card-title">{description}</Text>
      </View>
    </Pressable>
  );
}
