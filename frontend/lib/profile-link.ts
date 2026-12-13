import { Platform, Share, type ShareContent } from "react-native";
import type { Href } from "expo-router";

import { normalizeUsername } from "@/lib/user-identifiers";
import { isValidUsername } from "@/lib/validation/profile";

const SHARE_ORIGIN = "https://shmap.dev";
const PROFILE_LINK_PATTERN =
  /^(?:https:\/\/shmap\.dev|shmap:\/)\/u\/([^/?#]+)\/?(?:[?#].*)?$/;

export function getProfileUrl(username: string): string {
  return `${SHARE_ORIGIN}/u/${encodeURIComponent(username)}`;
}

export type ProfileScope = "tabs" | "root";

export function getProfileHref(
  username: string,
  scope: ProfileScope = "tabs",
): Href {
  return scope === "tabs"
    ? { pathname: "/friends/profile/[username]", params: { username } }
    : { pathname: "/user/[username]", params: { username } };
}

export function getProfileFriendsHref(
  username: string,
  scope: ProfileScope,
): Href {
  return scope === "tabs"
    ? { pathname: "/friends/profile/[username]/friends", params: { username } }
    : { pathname: "/user/[username]/friends", params: { username } };
}

export function getMutualFriendsHref(
  username: string,
  scope: ProfileScope,
): Href {
  return scope === "tabs"
    ? {
        pathname: "/friends/profile/[username]/mutual-friends",
        params: { username },
      }
    : { pathname: "/user/[username]/mutual-friends", params: { username } };
}

export function getProfileRoutesHref(
  username: string,
  scope: ProfileScope,
): Href {
  return scope === "tabs"
    ? { pathname: "/friends/profile/[username]/routes", params: { username } }
    : { pathname: "/user/[username]/routes", params: { username } };
}

export function parseProfileLink(text: string): string | null {
  const match = text.trim().match(PROFILE_LINK_PATTERN);
  if (!match) {
    return null;
  }

  const username = normalizeUsername(match[1]);
  return isValidUsername(username) ? username : null;
}

export function shareProfile(username: string, name?: string) {
  const url = getProfileUrl(username);
  const message = name ? `Add ${name} on Shmap!` : "Add me on Shmap!";
  const content: ShareContent =
    Platform.OS === "ios"
      ? { message, url }
      : { title: "Shmap profile", message: `${message} ${url}` };

  return Share.share(content, {
    dialogTitle: "Share profile",
    subject: name ? `${name} on Shmap` : "My Shmap profile",
  });
}
