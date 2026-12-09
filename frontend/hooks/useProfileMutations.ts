import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { File } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";
import { toast } from "sonner-native";
import { useAuth } from "@/hooks/useAuth";
import { prepareAvatarImage } from "@/lib/avatar-image";
import { profileQueryOptions } from "@/hooks/useProfile";
import { uploadFile } from "@/lib/api/upload";
import {
  changeEmail,
  confirmAvatar,
  createAvatarUploadUrl,
  removeAvatar,
  updateMe,
} from "@/lib/api/users";
import type { ProfileResponse, UpdateProfileRequest } from "@/lib/types/api";
import { getErrorMessage } from "@/lib/utils/error";
import { validateAvatar } from "@/lib/validation/avatar";

async function setCachedProfile(
  queryClient: QueryClient,
  profile: ProfileResponse,
) {
  await queryClient.cancelQueries({ queryKey: profileQueryOptions.queryKey });
  queryClient.setQueryData(profileQueryOptions.queryKey, profile);
}

function deleteQuietly(file: File) {
  try {
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("Failed to delete temporary avatar file", error);
  }
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateMe,
    onSuccess: (response) => setCachedProfile(queryClient, response.data),
  });
}

export type PrivacySettings = Pick<
  UpdateProfileRequest,
  "privateAccount" | "friendsListHidden"
>;

export function useUpdatePrivacy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (settings: PrivacySettings) => updateMe(settings),
    onSuccess: (response) => setCachedProfile(queryClient, response.data),
    onError: (error) => {
      toast.error(getErrorMessage(error, "Couldn't update privacy settings"));
    },
  });
}

export function useChangeEmail() {
  const queryClient = useQueryClient();
  const { signIn } = useAuth();

  return useMutation({
    mutationFn: changeEmail,
    onSuccess: async (response) => {
      await signIn(response.data);
      await queryClient.invalidateQueries({
        queryKey: profileQueryOptions.queryKey,
      });
    },
  });
}

export function useUploadAvatar() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (asset: ImagePickerAsset) => {
      const image = await prepareAvatarImage(asset.uri);
      const file = new File(image.uri);
      try {
        const contentLength = file.size;

        const validationError = validateAvatar(
          image.contentType,
          contentLength,
        );
        if (validationError) throw new Error(validationError);

        const { data: upload } = await createAvatarUploadUrl({
          contentType: image.contentType,
          contentLength,
        });
        await uploadFile(upload.uploadUrl, image.uri, image.contentType);
        const { data: profile } = await confirmAvatar({ key: upload.key });
        return profile;
      } finally {
        deleteQuietly(file);
      }
    },
    onSuccess: (profile) => setCachedProfile(queryClient, profile),
  });
}

export function useRemoveAvatar() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: removeAvatar,
    onSuccess: (response) => setCachedProfile(queryClient, response.data),
  });
}
