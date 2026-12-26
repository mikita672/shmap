import * as SecureStore from "expo-secure-store";

import type { AuthenticationResponse } from "@/lib/types/api";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";

let updateQueue: Promise<unknown> = Promise.resolve();

function enqueueUpdate<T>(update: () => Promise<T>): Promise<T> {
  const operation = updateQueue.then(update);
  updateQueue = operation.catch(() => {});
  return operation;
}

async function readToken(key: string): Promise<string | null> {
  await updateQueue;
  return SecureStore.getItemAsync(key);
}

export function getAccessToken(): Promise<string | null> {
  return readToken(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): Promise<string | null> {
  return readToken(REFRESH_TOKEN_KEY);
}

export function saveTokens(tokens: AuthenticationResponse): Promise<void> {
  return enqueueUpdate(async () => {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.access_token);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refresh_token);
  });
}

export function clearTokens(): Promise<void> {
  return enqueueUpdate(async () => {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  });
}
