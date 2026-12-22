import type {
  ChatMessageResponse,
  ChatResponse,
  ChatSummaryResponse,
} from "@/lib/types/api";
import { getFullName } from "@/lib/user-name";

export function getChatName(chat: ChatSummaryResponse) {
  if (chat.type === "GROUP") return chat.name;
  return getFullName(chat.otherUser);
}

export function getChatTitle(chat: ChatResponse) {
  if (chat.type === "GROUP") return chat.name;
  const other = chat.members[0];
  return other ? getFullName(other) : "";
}

export function getMessagePreview(message: ChatMessageResponse) {
  if (message.type === "PLACE") return `📍 ${message.place.name}`;
  if (message.type === "ROUTE") return `🗺️ ${message.route.name}`;
  return message.text;
}

export function getChatPreview(chat: ChatSummaryResponse, myId?: number) {
  const message = chat.lastMessage;
  if (!message) return "No messages yet";
  const preview = getMessagePreview(message);
  if (message.sender.id === myId) return `You: ${preview}`;
  if (chat.type === "GROUP") return `${message.sender.firstName}: ${preview}`;
  return preview;
}
