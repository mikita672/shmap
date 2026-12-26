import { useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  View,
  type TextInputInstance,
} from "react-native";
import { KeyboardAvoidingView } from "@/lib/keyboard";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { toast } from "sonner-native";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { EditableAvatar } from "@/components/profile/editable-avatar";
import { ChangeAvatarSheet } from "@/components/profile/change-avatar-sheet";
import { useAvatarActions } from "@/hooks/useAvatarActions";
import { useProfile } from "@/hooks/useProfile";
import { useChangeEmail, useUpdateProfile } from "@/hooks/useProfileMutations";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import {
  useEditProfileForm,
  type ProfileChanges,
} from "@/hooks/useEditProfileForm";
import type { ProfileResponse } from "@/lib/types/api";
import { PROFILE_LIMITS } from "@/lib/validation/profile";
import { extractApiError, getErrorMessage } from "@/lib/utils/error";

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const { data: profile, isPending, error, refetch } = useProfile();

  if (isPending) {
    return (
      <View className="flex-1 justify-center items-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View className="flex-1 justify-center items-center gap-4 px-6 bg-background">
        <BackButton
          className="absolute left-6"
          style={{ top: Math.max(insets.top + 8, 48) }}
        />
        <Text className="text-center">
          {getErrorMessage(error, "Couldn't load your profile")}
        </Text>
        <Button testID="edit-profile-retry" onPress={() => refetch()}>
          <Text>Retry</Text>
        </Button>
      </View>
    );
  }

  return <EditProfileForm profile={profile} />;
}

interface EditProfileFormProps {
  profile: ProfileResponse;
}

function EditProfileForm({ profile }: EditProfileFormProps) {
  const insets = useSafeAreaInsets();
  const updateProfile = useUpdateProfile();
  const changeEmail = useChangeEmail();
  const avatar = useAvatarActions();
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);

  const form = useEditProfileForm({
    firstName: profile.firstName,
    lastName: profile.lastName,
    username: profile.username,
    email: profile.email,
    bio: profile.bio ?? "",
  });
  const { values, errors, setField, markTouched } = form;
  const usernameAvailability = useUsernameAvailability(
    values.username,
    profile.username,
  );

  const lastNameRef = useRef<TextInputInstance>(null);
  const usernameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const bioRef = useRef<TextInputInstance>(null);

  const handleSave = async () => {
    let profileFieldsSaved = false;

    const saveProfile = async ({ email, ...fields }: ProfileChanges) => {
      if (Object.keys(fields).length > 0) {
        await updateProfile.mutateAsync(fields);
        profileFieldsSaved = true;
      }
      if (email !== undefined) {
        await changeEmail.mutateAsync({ email });
      }
    };

    try {
      const saved = await form.handleSubmit(saveProfile);
      if (!saved) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Profile updated");
      router.back();
    } catch (error) {
      const apiError = extractApiError(error);
      form.setServerErrors(apiError?.fieldErrors);
      if (profileFieldsSaved) {
        toast.error("Profile saved, but your email wasn't changed", {
          description: apiError?.message,
        });
      } else {
        toast.error(apiError?.message ?? "Could not update your profile");
      }
    }
  };

  return (
    <KeyboardAvoidingView
      testID="screen-edit-profile"
      behavior="padding"
      className="flex-1 bg-background"
    >
      <ScreenHeader title="Edit profile" />

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-6 pt-3 pb-6"
        keyboardShouldPersistTaps="handled"
      >
        <EditableAvatar
          testID="edit-profile-avatar"
          uri={profile.avatarUrl}
          isLoading={avatar.isPending}
          onEdit={() => setAvatarSheetVisible(true)}
        />

        <View className="gap-3 mt-4">
          <View className="flex-row items-start gap-3">
            <TextField
              containerClassName="flex-1"
              testID="edit-profile-first-name"
              label="First name"
              value={values.firstName}
              error={errors.firstName}
              onChangeText={(text) => setField("firstName", text)}
              onBlur={() => markTouched("firstName")}
              maxLength={PROFILE_LIMITS.nameMaxLength}
              autoComplete="given-name"
              autoCapitalize="words"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => lastNameRef.current?.focus()}
            />
            <TextField
              ref={lastNameRef}
              containerClassName="flex-1"
              testID="edit-profile-last-name"
              label="Last name"
              value={values.lastName}
              error={errors.lastName}
              onChangeText={(text) => setField("lastName", text)}
              onBlur={() => markTouched("lastName")}
              placeholder="Optional"
              maxLength={PROFILE_LIMITS.nameMaxLength}
              autoComplete="family-name"
              autoCapitalize="words"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => usernameRef.current?.focus()}
            />
          </View>

          <TextField
            ref={usernameRef}
            testID="edit-profile-username"
            label="Username"
            value={values.username}
            error={
              errors.username ??
              (usernameAvailability.isTaken
                ? "This username is already taken"
                : undefined)
            }
            onChangeText={(text) => setField("username", text.toLowerCase())}
            onBlur={() => markTouched("username")}
            maxLength={PROFILE_LIMITS.usernameMaxLength}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailRef.current?.focus()}
          />

          <TextField
            ref={emailRef}
            testID="edit-profile-email"
            label="Email"
            value={values.email}
            error={errors.email}
            onChangeText={(text) => setField("email", text)}
            onBlur={() => markTouched("email")}
            maxLength={PROFILE_LIMITS.emailMaxLength}
            keyboardType="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => bioRef.current?.focus()}
          />

          <TextField
            ref={bioRef}
            testID="edit-profile-bio"
            label="Bio"
            value={values.bio}
            error={errors.bio}
            onChangeText={(text) => setField("bio", text)}
            onBlur={() => markTouched("bio")}
            placeholder="Tell others a little about yourself"
            multiline
            maxLength={PROFILE_LIMITS.bioMaxLength}
            showCount
          />
        </View>
      </ScrollView>

      <View className="px-6 pt-4" style={{ paddingBottom: insets.bottom + 24 }}>
        <Button
          size="xl"
          testID="edit-profile-save"
          onPress={handleSave}
          disabled={
            !form.isDirty ||
            form.isSubmitting ||
            usernameAvailability.isChecking ||
            usernameAvailability.isTaken
          }
        >
          <Text className="text-2xl">
            {form.isSubmitting ? "Saving…" : "Save changes"}
          </Text>
        </Button>
      </View>

      <ChangeAvatarSheet
        visible={avatarSheetVisible}
        onClose={() => setAvatarSheetVisible(false)}
        onPickImage={avatar.pickImage}
        onRemove={avatar.remove}
        hasCurrentAvatar={Boolean(profile.avatarUrl)}
      />
    </KeyboardAvoidingView>
  );
}
