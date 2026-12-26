import { Platform, Share } from "react-native";

import {
  getMutualFriendsHref,
  getProfileFriendsHref,
  getProfileHref,
  getProfileRoutesHref,
  getProfileUrl,
  parseProfileLink,
  shareProfile,
} from "@/lib/profile-link";

describe("getProfileUrl", () => {
  it("builds the shmap.dev link for a username", () => {
    expect(getProfileUrl("anna")).toBe("https://shmap.dev/u/anna");
  });

  it("encodes characters that are not safe in a path", () => {
    expect(getProfileUrl("a b/c")).toBe("https://shmap.dev/u/a%20b%2Fc");
  });
});

describe("profile hrefs", () => {
  it("opens the profile inside the Friends tab by default", () => {
    expect(getProfileHref("anna")).toEqual({
      pathname: "/friends/profile/[username]",
      params: { username: "anna" },
    });
  });

  it.each([
    [getProfileHref, "tabs", "/friends/profile/[username]"],
    [getProfileHref, "root", "/user/[username]"],
    [getProfileFriendsHref, "tabs", "/friends/profile/[username]/friends"],
    [getProfileFriendsHref, "root", "/user/[username]/friends"],
    [
      getMutualFriendsHref,
      "tabs",
      "/friends/profile/[username]/mutual-friends",
    ],
    [getMutualFriendsHref, "root", "/user/[username]/mutual-friends"],
    [getProfileRoutesHref, "tabs", "/friends/profile/[username]/routes"],
    [getProfileRoutesHref, "root", "/user/[username]/routes"],
  ] as const)("%p in the %s scope opens %s", (getHref, scope, pathname) => {
    expect(getHref("anna", scope)).toEqual({
      pathname,
      params: { username: "anna" },
    });
  });
});

describe("parseProfileLink", () => {
  it.each([
    ["https://shmap.dev/u/anna", "anna"],
    ["https://shmap.dev/u/anna/", "anna"],
    ["  https://shmap.dev/u/anna\n", "anna"],
    ["https://shmap.dev/u/anna?ref=qr", "anna"],
    ["https://shmap.dev/u/anna/?ref=qr", "anna"],
    ["https://shmap.dev/u/anna#top", "anna"],
    ["https://shmap.dev/u/Anna_Nowak", "anna_nowak"],
    ["https://shmap.dev/u/jan.k-1", "jan.k-1"],
    ["shmap://u/anna", "anna"],
  ])("reads the username from %j", (text, expected) => {
    expect(parseProfileLink(text)).toBe(expected);
  });

  it.each([
    ["an empty string", ""],
    ["a plain username", "anna"],
    ["http instead of https", "http://shmap.dev/u/anna"],
    ["another host", "https://evil.dev/u/anna"],
    ["a host that starts with shmap.dev", "https://shmap.dev.evil.com/u/anna"],
    ["a subdomain", "https://www.shmap.dev/u/anna"],
    ["another path", "https://shmap.dev/p/anna"],
    ["a deeper path", "https://shmap.dev/u/anna/friends"],
    ["no username", "https://shmap.dev/u/"],
    ["a too short username", "https://shmap.dev/u/ab"],
    ["a too long username", `https://shmap.dev/u/${"a".repeat(31)}`],
    ["an encoded character", "https://shmap.dev/u/an%20na"],
    ["text around the link", "Add me https://shmap.dev/u/anna"],
    ["three slashes after the scheme", "shmap:///u/anna"],
  ])("returns null for %s", (_, text) => {
    expect(parseProfileLink(text)).toBeNull();
  });

  it("reads back the link it shares", () => {
    expect(parseProfileLink(getProfileUrl("jan.kowalski"))).toBe(
      "jan.kowalski",
    );
  });
});

describe("shareProfile", () => {
  beforeEach(() => {
    jest.spyOn(Share, "share").mockResolvedValue({
      action: Share.sharedAction,
      activityType: undefined,
    });
  });

  it("shares my own profile with the link in the message on Android", async () => {
    await expect(shareProfile("jan")).resolves.toEqual({
      action: Share.sharedAction,
    });

    expect(Share.share).toHaveBeenCalledWith(
      {
        title: "Shmap profile",
        message: "Add me on Shmap! https://shmap.dev/u/jan",
      },
      { dialogTitle: "Share profile", subject: "My Shmap profile" },
    );
  });

  it("names the person whose profile is shared", async () => {
    await shareProfile("anna", "Anna Nowak");

    expect(Share.share).toHaveBeenCalledWith(
      {
        title: "Shmap profile",
        message: "Add Anna Nowak on Shmap! https://shmap.dev/u/anna",
      },
      { dialogTitle: "Share profile", subject: "Anna Nowak on Shmap" },
    );
  });

  it("passes the link separately on iOS", async () => {
    jest.replaceProperty(Platform, "OS", "ios");

    await shareProfile("anna", "Anna Nowak");

    expect(Share.share).toHaveBeenCalledWith(
      { message: "Add Anna Nowak on Shmap!", url: "https://shmap.dev/u/anna" },
      { dialogTitle: "Share profile", subject: "Anna Nowak on Shmap" },
    );
  });

  it("treats an empty name as my own profile", async () => {
    jest.replaceProperty(Platform, "OS", "ios");

    await shareProfile("jan", "");

    expect(Share.share).toHaveBeenCalledWith(
      { message: "Add me on Shmap!", url: "https://shmap.dev/u/jan" },
      { dialogTitle: "Share profile", subject: "My Shmap profile" },
    );
  });

  it("passes on a failed share", async () => {
    jest.mocked(Share.share).mockRejectedValueOnce(new Error("No activity"));

    await expect(shareProfile("jan")).rejects.toThrow("No activity");
  });
});
