import { fireEvent, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";

import {
  MessageRow,
  type MessageRowProps,
} from "@/components/chats/message-row";
import { getRoute } from "@/lib/api/routes";
import {
  axiosResponse,
  makePlace,
  makePlaceMessage,
  makeRoute,
  makeRouteMessage,
  makeTextMessage,
  makeUser,
} from "@/test/fixtures";
import { flushPromises, renderWithProviders } from "@/test/utils";

import { imageUris } from "./chats.helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("@/test/mocks/expo-router"));
jest.mock("@/lib/api/routes");

const anna = makeUser({ id: 2, avatarUrl: "https://cdn.shmap.test/anna.jpg" });
const createdAt = "2026-01-15T10:00:00";
const text = makeTextMessage({ sender: anna, text: "Hello", createdAt });
const place = makePlace();
const placeMessage = makePlaceMessage({ sender: anna, place, createdAt });

function renderRow(props: Partial<MessageRowProps> = {}) {
  return renderWithProviders(
    <MessageRow
      chatId={50}
      message={text}
      isMine={false}
      isGroup={false}
      isFirstInRun
      isLastInRun
      {...props}
    />,
  );
}

describe("MessageRow", () => {
  it("shows a direct-chat text message without author details", async () => {
    await renderRow({ onSenderPress: jest.fn() });

    expect(screen.getByText("Hello")).toBeOnTheScreen();
    expect(screen.getByText("10:00")).toBeOnTheScreen();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
    expect(imageUris()).toEqual([]);
  });

  it("shows the author name and avatar in a group and opens their profile", async () => {
    const onSenderPress = jest.fn();
    await renderRow({ isGroup: true, onSenderPress });

    expect(imageUris()).toEqual(["https://cdn.shmap.test/anna.jpg"]);
    await fireEvent.press(screen.getByRole("button", { name: "Anna Nowak" }));
    expect(onSenderPress).toHaveBeenLastCalledWith(anna);

    await fireEvent.press(
      screen.getByRole("button", { name: "Open Anna Nowak's profile" }),
    );
    expect(onSenderPress).toHaveBeenCalledTimes(2);
  });

  it("leaves out the name and avatar in the middle of a run", async () => {
    await renderRow({ isGroup: true, isFirstInRun: false, isLastInRun: false });

    expect(screen.getByText("Hello")).toBeOnTheScreen();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(
      screen.queryByLabelText("Open Anna Nowak's profile"),
    ).not.toBeOnTheScreen();
    expect(imageUris()).toEqual([]);
  });

  it("disables the avatar without a sender handler", async () => {
    await renderRow({ isGroup: true, isFirstInRun: false });

    expect(
      screen.getByRole("button", { name: "Open Anna Nowak's profile" }),
    ).toBeDisabled();
    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
  });

  it("shows my own group messages without author details", async () => {
    await renderRow({ isGroup: true, isMine: true, onSenderPress: jest.fn() });

    expect(screen.queryByText("Anna Nowak")).not.toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  describe("place messages", () => {
    it("opens the place on press", async () => {
      await renderRow({ message: placeMessage });

      await fireEvent.press(screen.getByHintText("Opens the place on the map"));

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/chat/[chatId]/place",
        params: { chatId: "50", place: JSON.stringify(place) },
      });
      await screen.findByText(/OpenStreetMap/);
    });

    it("adds the place to a route on long press with a haptic tap", async () => {
      const onPlaceLongPress = jest.fn();
      await renderRow({
        message: placeMessage,
        isGroup: true,
        onPlaceLongPress,
      });

      const card = screen.getByHintText("Opens the place on the map");
      expect(card).toHaveProp("accessibilityActions", [
        { name: "activate" },
        { name: "addToRoute", label: "Add to route" },
      ]);
      expect(screen.getByText("Anna Nowak")).toBeOnTheScreen();

      await fireEvent(card, "longPress");

      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Medium,
      );
      expect(onPlaceLongPress).toHaveBeenCalledWith(place);
      expect(router.push).not.toHaveBeenCalled();
      await screen.findByText(/OpenStreetMap/);
    });

    it("ignores a failing haptic tap", async () => {
      jest
        .mocked(Haptics.impactAsync)
        .mockRejectedValueOnce(new Error("no haptics"));
      const onPlaceLongPress = jest.fn();
      await renderRow({ message: placeMessage, onPlaceLongPress });

      await fireEvent(
        screen.getByHintText("Opens the place on the map"),
        "longPress",
      );
      await flushPromises();

      expect(onPlaceLongPress).toHaveBeenCalledWith(place);
      await screen.findByText(/OpenStreetMap/);
    });

    it.each([
      ["addToRoute", 1, 0],
      ["activate", 0, 1],
      ["magicTap", 0, 0],
    ])(
      "handles the %s accessibility action",
      async (actionName, longPressCalls, pushCalls) => {
        const onPlaceLongPress = jest.fn();
        await renderRow({ message: placeMessage, onPlaceLongPress });

        await fireEvent(
          screen.getByHintText("Opens the place on the map"),
          "accessibilityAction",
          {
            nativeEvent: { actionName },
          },
        );

        expect(onPlaceLongPress).toHaveBeenCalledTimes(longPressCalls);
        expect(router.push).toHaveBeenCalledTimes(pushCalls);
        await screen.findByText(/OpenStreetMap/);
      },
    );

    it("offers no add-to-route action without a handler", async () => {
      await renderRow({ message: placeMessage });

      const card = screen.getByHintText("Opens the place on the map");
      expect(card.props.accessibilityActions).toBeUndefined();

      await fireEvent(card, "accessibilityAction", {
        nativeEvent: { actionName: "addToRoute" },
      });
      await fireEvent(card, "longPress");

      expect(Haptics.impactAsync).not.toHaveBeenCalled();
      expect(router.push).not.toHaveBeenCalled();
      await screen.findByText(/OpenStreetMap/);
    });
  });

  it("shows a route message card with its author in a group", async () => {
    jest.mocked(getRoute).mockResolvedValue(axiosResponse(makeRoute()));
    const onSenderPress = jest.fn();
    await renderRow({
      message: makeRouteMessage({ sender: anna, createdAt, text: "Join us" }),
      isGroup: true,
      onSenderPress,
    });

    expect(await screen.findByText("No stops yet · Walking")).toBeOnTheScreen();
    expect(screen.getByText("Join us")).toBeOnTheScreen();
    expect(screen.getByText("10:00")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Anna Nowak" }));
    expect(onSenderPress).toHaveBeenCalledWith(anna);
  });
});
