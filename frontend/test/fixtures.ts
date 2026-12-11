/**
 * Factories for API response objects (lib/types/api.ts). Each returns a valid object with
 * deterministic defaults; pass overrides for the fields a test cares about.
 */
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";

import type {
  AchievementResponse,
  AuthenticationResponse,
  BlockedUserResponse,
  ChatMessageResponse,
  ChatPlace,
  ChatResponse,
  ChatSummaryResponse,
  FeedRouteResponse,
  FriendActivityResponse,
  FriendRequestResponse,
  FriendResponse,
  FriendSuggestionResponse,
  ProfileResponse,
  PublicProfileResponse,
  RoutePathResponse,
  RouteResponse,
  RouteStopResponse,
  RouteSummaryResponse,
  UserSearchResultResponse,
  UserSummaryResponse,
} from "@/lib/types/api";

export const FIXED_DATE = "2026-01-15T10:00:00Z";

export function makeUser(
  overrides: Partial<UserSummaryResponse> = {},
): UserSummaryResponse {
  return {
    id: 2,
    username: "anna",
    firstName: "Anna",
    lastName: "Nowak",
    avatarUrl: null,
    verified: false,
    ...overrides,
  };
}

export function makeProfile(
  overrides: Partial<ProfileResponse> = {},
): ProfileResponse {
  return {
    id: 1,
    firstName: "Jan",
    lastName: "Kowalski",
    username: "jan",
    email: "jan@example.com",
    bio: null,
    avatarUrl: null,
    createdAt: FIXED_DATE,
    privateAccount: false,
    friendsListHidden: false,
    verified: false,
    ...overrides,
  };
}

export function makeAuthResponse(
  overrides: Partial<AuthenticationResponse> = {},
): AuthenticationResponse {
  return {
    access_token: "access-token",
    refresh_token: "refresh-token",
    ...overrides,
  };
}

export function makeFriend(
  overrides: Partial<FriendResponse> = {},
): FriendResponse {
  return {
    user: makeUser(),
    favorite: false,
    muted: false,
    friendsSince: FIXED_DATE,
    ...overrides,
  };
}

export function makeFriendRequest(
  overrides: Partial<FriendRequestResponse> = {},
): FriendRequestResponse {
  return {
    id: 10,
    user: makeUser(),
    createdAt: FIXED_DATE,
    mutualFriendsCount: 0,
    ...overrides,
  };
}

export function makeFriendSuggestion(
  overrides: Partial<FriendSuggestionResponse> = {},
): FriendSuggestionResponse {
  return { user: makeUser(), mutualFriendsCount: 1, ...overrides };
}

export function makeFriendActivity(
  overrides: Partial<FriendActivityResponse> = {},
): FriendActivityResponse {
  return {
    id: 20,
    type: "NEW_FRIENDSHIP",
    user: makeUser(),
    createdAt: FIXED_DATE,
    ...overrides,
  };
}

export function makeBlockedUser(
  overrides: Partial<BlockedUserResponse> = {},
): BlockedUserResponse {
  return { user: makeUser(), blockedAt: FIXED_DATE, ...overrides };
}

export function makeSearchResult(
  overrides: Partial<UserSearchResultResponse> = {},
): UserSearchResultResponse {
  return {
    user: makeUser(),
    mutualFriendsCount: 0,
    relationship: "NONE",
    requestId: null,
    ...overrides,
  } as UserSearchResultResponse;
}

export function makePublicProfile(
  overrides: Partial<PublicProfileResponse> = {},
): PublicProfileResponse {
  return {
    user: makeUser(),
    bio: null,
    favorite: false,
    muted: false,
    friendsSince: FIXED_DATE,
    mutualFriendsCount: 0,
    previewOnly: false,
    friendsCount: 3,
    friendsListVisible: true,
    routesCount: 2,
    distanceMeters: 12_500,
    relationship: "FRIENDS",
    requestId: null,
    ...overrides,
  } as PublicProfileResponse;
}

export function makeAchievement(
  overrides: Partial<AchievementResponse> = {},
): AchievementResponse {
  return {
    achievement: "ROUTES_1",
    series: "ROUTES",
    level: 1,
    threshold: 1,
    earnedAt: FIXED_DATE,
    current: 1,
    ...overrides,
  };
}

export function makePlace(overrides: Partial<ChatPlace> = {}): ChatPlace {
  return {
    osmId: "N123",
    name: "Palace of Culture",
    address: "plac Defilad 1, Warszawa",
    osmKey: "tourism",
    osmValue: "attraction",
    latitude: 52.2319,
    longitude: 21.0067,
    ...overrides,
  };
}

export function makeTextMessage(
  overrides: Partial<Extract<ChatMessageResponse, { type: "TEXT" }>> = {},
): ChatMessageResponse {
  return {
    id: 100,
    sender: makeUser(),
    createdAt: FIXED_DATE,
    clientId: null,
    type: "TEXT",
    text: "Hello",
    place: null,
    route: null,
    ...overrides,
  };
}

export function makePlaceMessage(
  overrides: Partial<Extract<ChatMessageResponse, { type: "PLACE" }>> = {},
): ChatMessageResponse {
  return {
    id: 101,
    sender: makeUser(),
    createdAt: FIXED_DATE,
    clientId: null,
    type: "PLACE",
    text: null,
    place: makePlace(),
    route: null,
    ...overrides,
  };
}

export function makeRouteMessage(
  overrides: Partial<Extract<ChatMessageResponse, { type: "ROUTE" }>> = {},
): ChatMessageResponse {
  return {
    id: 102,
    sender: makeUser(),
    createdAt: FIXED_DATE,
    clientId: null,
    type: "ROUTE",
    text: null,
    place: null,
    route: { id: 300, name: "Old Town walk" },
    ...overrides,
  };
}

export function makeDirectChatSummary(
  overrides: Partial<Extract<ChatSummaryResponse, { type: "DIRECT" }>> = {},
): ChatSummaryResponse {
  return {
    id: 50,
    lastMessage: makeTextMessage(),
    unreadCount: 0,
    memberIds: [1, 2],
    type: "DIRECT",
    name: null,
    otherUser: makeUser(),
    ...overrides,
  };
}

export function makeGroupChatSummary(
  overrides: Partial<Extract<ChatSummaryResponse, { type: "GROUP" }>> = {},
): ChatSummaryResponse {
  return {
    id: 51,
    lastMessage: makeTextMessage(),
    unreadCount: 0,
    memberIds: [1, 2, 3],
    type: "GROUP",
    name: "Weekend crew",
    otherUser: null,
    ...overrides,
  };
}

export function makeChat(overrides: Partial<ChatResponse> = {}): ChatResponse {
  return {
    id: 50,
    members: [
      makeUser({
        id: 1,
        username: "jan",
        firstName: "Jan",
        lastName: "Kowalski",
      }),
      makeUser(),
    ],
    canSend: true,
    lastReadMessageId: null,
    type: "DIRECT",
    name: null,
    ...overrides,
  } as ChatResponse;
}

export function makeReadyPath(
  overrides: Partial<Extract<RoutePathResponse, { status: "READY" }>> = {},
): RoutePathResponse {
  return {
    status: "READY",
    distanceMeters: 2_400,
    durationSeconds: 1_800,
    // Encodes [[52.2297, 21.0122], [52.2319, 21.0067]] (precision 5).
    polyline: "sbx}Hg}f_CwLja@",
    ...overrides,
  };
}

export function makeEmptyPath(
  status: Exclude<RoutePathResponse["status"], "READY"> = "NONE",
): RoutePathResponse {
  return {
    status,
    distanceMeters: null,
    durationSeconds: null,
    polyline: null,
  };
}

export function makeRouteStop(
  overrides: Partial<RouteStopResponse> = {},
): RouteStopResponse {
  return {
    id: 400,
    place: makePlace(),
    addedBy: makeUser(),
    addedAt: FIXED_DATE,
    ...overrides,
  };
}

export function makeRoute(
  overrides: Partial<RouteResponse> = {},
): RouteResponse {
  return {
    id: 300,
    chatId: 50,
    name: "Old Town walk",
    travelMode: "WALKING",
    path: makeEmptyPath(),
    createdBy: makeUser(),
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
    member: true,
    canEdit: true,
    completion: null,
    interests: [],
    stops: [],
    ...overrides,
  };
}

export function makeRouteSummary(
  overrides: Partial<RouteSummaryResponse> = {},
): RouteSummaryResponse {
  return {
    id: 300,
    name: "Old Town walk",
    travelMode: "WALKING",
    stopCount: 2,
    distanceMeters: 2_400,
    durationSeconds: 1_800,
    finishedOn: null,
    createdBy: makeUser(),
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
    ...overrides,
  };
}

export function makeFeedRoute(
  overrides: Partial<FeedRouteResponse> = {},
): FeedRouteResponse {
  return {
    id: 300,
    name: "Old Town walk",
    travelMode: "WALKING",
    path: makeReadyPath(),
    stops: [
      { latitude: 52.2297, longitude: 21.0122 },
      { latitude: 52.2319, longitude: 21.0067 },
    ],
    finishedOn: "2026-01-14",
    completedAt: FIXED_DATE,
    participants: [makeUser()],
    ...overrides,
  };
}

/** An AxiosResponse as resolved by apiClient calls. */
export function axiosResponse<T>(data: T, status = 200): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: String(status),
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
}

/** An AxiosError with an HTTP response, as rejected by apiClient calls. */
export function axiosError(
  status: number,
  data: unknown = {},
  url = "/api/v1/test",
): AxiosError {
  const config = { url, headers: new AxiosHeaders() };
  return new AxiosError(
    `Request failed with status code ${status}`,
    status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    { data, status, statusText: String(status), headers: {}, config },
  );
}

/** An AxiosError without a response (offline, DNS, timeout). */
export function networkError(
  code: string = AxiosError.ERR_NETWORK,
): AxiosError {
  return new AxiosError(
    "Network Error",
    code,
    { headers: new AxiosHeaders() },
    {},
  );
}
