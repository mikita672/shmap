import * as SecureStore from "expo-secure-store";

import type { AuthenticationResponse } from "@/lib/types/api";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";

type RejectionOutcome =
  | { status: "replaced"; accessToken: string }
  | { status: "waiting" }
  | { status: "cleared" };

let updateQueue: Promise<unknown> = Promise.resolve();
let pendingChanges = 0;
let currentSession = 0;

function enqueueUpdate<T>(update: () => Promise<T>): Promise<T> {
  const operation = updateQueue.then(update);
  updateQueue = operation.catch(() => {});
  return operation;
}

async function readToken(key: string): Promise<string | null> {
  await updateQueue;
  return SecureStore.getItemAsync(key);
}

async function writeTokens(tokens: AuthenticationResponse): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refresh_token);
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.access_token);
}

async function deleteTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

export function getAccessToken(): Promise<string | null> {
  return readToken(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): Promise<string | null> {
  return readToken(REFRESH_TOKEN_KEY);
}

export function saveTokens(tokens: AuthenticationResponse): Promise<void> {
  currentSession += 1;
  return enqueueUpdate(() => writeTokens(tokens));
}

export async function saveTokensFrom<
  T extends { data: AuthenticationResponse },
>(request: () => Promise<T>): Promise<T> {
  const requestSession = currentSession;
  pendingChanges += 1;
  try {
    const response = await request();
    await enqueueUpdate(async () => {
      const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
      if (accessToken && requestSession === currentSession) {
        await writeTokens(response.data);
      }
    });
    return response;
  } finally {
    pendingChanges -= 1;
  }
}

export function replaceTokens(
  sentRefreshToken: string,
  tokens: AuthenticationResponse,
): Promise<string | null> {
  return enqueueUpdate(async () => {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    if (!refreshToken) {
      return null;
    }
    if (refreshToken !== sentRefreshToken) {
      return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    }
    await writeTokens(tokens);
    return tokens.access_token;
  });
}

export function clearTokens(): Promise<void> {
  currentSession += 1;
  return enqueueUpdate(deleteTokens);
}

export function clearRejectedTokens(
  rejectedRefreshToken: string | null,
): Promise<RejectionOutcome> {
  return enqueueUpdate(async () => {
    const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    if (accessToken && refreshToken && refreshToken !== rejectedRefreshToken) {
      return { status: "replaced", accessToken };
    }
    if (pendingChanges > 0) {
      return { status: "waiting" };
    }
    await deleteTokens();
    return { status: "cleared" };
  });
}
