import { Alert } from "react-native";
import {
  act,
  fireEvent,
  screen,
  userEvent,
} from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { toast } from "sonner-native";
import type { TestInstance } from "test-renderer";

import { ChangeAvatarSheet } from "@/components/profile/change-avatar-sheet";
import { renderWithProviders } from "@/test/utils";

import { getHost, ioniconGlyph, requestModalClose } from "../ui/ui.helpers";

jest.mock("expo-image-picker");

const ASSET = {
  uri: "file:///photo.jpg",
  width: 1200,
  height: 1200,
} as ImagePicker.ImagePickerAsset;

const GRANTED = { granted: true } as ImagePicker.PermissionResponse;
const DENIED = { granted: false } as ImagePicker.PermissionResponse;

function renderSheet(
  props: { visible?: boolean; hasCurrentAvatar?: boolean } = {},
) {
  const handlers = {
    onClose: jest.fn(),
    onPickImage: jest.fn(),
    onRemove: jest.fn(),
  };
  const rendered = renderWithProviders(
    <ChangeAvatarSheet
      visible={props.visible ?? true}
      hasCurrentAvatar={props.hasCurrentAvatar ?? false}
      {...handlers}
    />,
  );
  return { rendered, ...handlers };
}

async function press(text: string) {
  await userEvent.setup().press(screen.getByText(text));
  await act(async () => {});
}

// The dimmed backdrop is a label-less Pressable wrapping the sheet, the modal's only child.
function backdrop(): TestInstance {
  return getHost("Modal").children[0] as TestInstance;
}

describe("ChangeAvatarSheet", () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  it("renders nothing while hidden", async () => {
    await renderSheet({ visible: false }).rendered;

    expect(screen.queryByText("Change Profile Photo")).not.toBeOnTheScreen();
  });

  it("offers the library and the camera, but no removal without an avatar", async () => {
    await renderSheet().rendered;

    expect(screen.getByText("Change Profile Photo")).toBeOnTheScreen();
    expect(screen.getByText("Choose from Library")).toBeOnTheScreen();
    expect(screen.getByText(ioniconGlyph("images-outline"))).toBeOnTheScreen();
    expect(screen.getByText("Take Photo")).toBeOnTheScreen();
    expect(screen.getByText(ioniconGlyph("camera-outline"))).toBeOnTheScreen();
    expect(screen.queryByText("Remove Photo")).not.toBeOnTheScreen();
  });

  describe("choose from library", () => {
    it("picks a square image and closes", async () => {
      jest
        .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
        .mockResolvedValue(GRANTED);
      jest
        .mocked(ImagePicker.launchImageLibraryAsync)
        .mockResolvedValue({ canceled: false, assets: [ASSET] });
      const { rendered, onPickImage, onClose } = renderSheet();
      await rendered;

      await press("Choose from Library");

      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light,
      );
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      expect(onPickImage).toHaveBeenCalledWith(ASSET);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("explains how to allow access when permission is denied", async () => {
      jest
        .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
        .mockResolvedValue(DENIED);
      const { rendered, onPickImage, onClose } = renderSheet();
      await rendered;

      await press("Choose from Library");

      expect(alert).toHaveBeenCalledWith(
        "Permission Required",
        "Please grant media library access in your system settings to choose a photo.",
      );
      expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
      expect(onPickImage).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each([
      ["cancelled", { canceled: true, assets: null }],
      ["returned no assets", { canceled: false, assets: [] }],
    ] as const)("stays open when the picker is %s", async (_label, result) => {
      jest
        .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
        .mockResolvedValue(GRANTED);
      jest
        .mocked(ImagePicker.launchImageLibraryAsync)
        .mockResolvedValue(result as ImagePicker.ImagePickerResult);
      const { rendered, onPickImage, onClose } = renderSheet();
      await rendered;

      await press("Choose from Library");

      expect(onPickImage).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("logs and shows a toast when picking fails", async () => {
      const error = new Error("picker crashed");
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      jest
        .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
        .mockRejectedValue(error);
      const { rendered, onClose } = renderSheet();
      await rendered;

      await press("Choose from Library");

      expect(consoleError).toHaveBeenCalledWith("Failed to pick image:", error);
      expect(toast.error).toHaveBeenCalledWith("Failed to pick image");
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("take photo", () => {
    it("takes a square photo and closes", async () => {
      jest
        .mocked(ImagePicker.requestCameraPermissionsAsync)
        .mockResolvedValue(GRANTED);
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValue({ canceled: false, assets: [ASSET] });
      const { rendered, onPickImage, onClose } = renderSheet();
      await rendered;

      await press("Take Photo");

      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light,
      );
      expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      expect(onPickImage).toHaveBeenCalledWith(ASSET);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("explains how to allow camera access when permission is denied", async () => {
      jest
        .mocked(ImagePicker.requestCameraPermissionsAsync)
        .mockResolvedValue(DENIED);
      const { rendered, onPickImage } = renderSheet();
      await rendered;

      await press("Take Photo");

      expect(alert).toHaveBeenCalledWith(
        "Permission Required",
        "Please grant camera access in your system settings to take a photo.",
      );
      expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
      expect(onPickImage).not.toHaveBeenCalled();
    });

    it.each([
      ["cancelled", { canceled: true, assets: null }],
      ["returned no assets", { canceled: false, assets: [] }],
    ] as const)("stays open when the camera is %s", async (_label, result) => {
      jest
        .mocked(ImagePicker.requestCameraPermissionsAsync)
        .mockResolvedValue(GRANTED);
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValue(result as ImagePicker.ImagePickerResult);
      const { rendered, onPickImage, onClose } = renderSheet();
      await rendered;

      await press("Take Photo");

      expect(onPickImage).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("logs and shows a toast when the camera fails", async () => {
      const error = new Error("camera busy");
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      jest
        .mocked(ImagePicker.requestCameraPermissionsAsync)
        .mockResolvedValue(GRANTED);
      jest.mocked(ImagePicker.launchCameraAsync).mockRejectedValue(error);
      const { rendered } = renderSheet();
      await rendered;

      await press("Take Photo");

      expect(consoleError).toHaveBeenCalledWith("Failed to take photo:", error);
      expect(toast.error).toHaveBeenCalledWith("Failed to take photo");
    });
  });

  it("removes the current photo and closes", async () => {
    const { rendered, onRemove, onClose } = renderSheet({
      hasCurrentAvatar: true,
    });
    await rendered;

    await press("Remove Photo");

    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium,
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes from Cancel, the backdrop and the Android back button", async () => {
    const { rendered, onClose } = renderSheet();
    await rendered;

    await press("Cancel");
    await fireEvent.press(backdrop());
    await requestModalClose();

    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("does not close when the sheet itself is pressed", async () => {
    const { rendered, onClose } = renderSheet();
    await rendered;

    await press("Change Profile Photo");

    expect(onClose).not.toHaveBeenCalled();
  });
});
