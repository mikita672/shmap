import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

import {
  clearRejectedTokens,
  getAccessToken,
  getRefreshToken,
  replaceTokens,
} from "@/lib/api/session-tokens";
import { API_BASE_URL } from "@/lib/config";
import type { AuthenticationResponse } from "@/lib/types/api";

const REQUEST_TIMEOUT_MS = 15_000;

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: REQUEST_TIMEOUT_MS,
});

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: REQUEST_TIMEOUT_MS,
});

type SessionClearCallback = () => void;
let onSessionClear: SessionClearCallback | null = null;

export function setOnSessionClear(callback: SessionClearCallback): void {
  onSessionClear = callback;
}

let refreshPromise: Promise<string> | null = null;

export function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    let noRefreshToken = false;
    let refreshToken: string | null = null;
    try {
      refreshToken = await getRefreshToken();
      if (!refreshToken) {
        noRefreshToken = true;
        throw new Error("No refresh token available");
      }

      const { data } = await refreshClient.post<AuthenticationResponse>(
        "/api/v1/auth/refresh-token",
        null,
        { headers: { Authorization: `Bearer ${refreshToken}` } },
      );

      const accessToken = await replaceTokens(refreshToken, data);
      if (!accessToken) {
        throw new Error("Signed out during the token refresh");
      }

      return accessToken;
    } catch (error) {
      const isAuthRejection =
        axios.isAxiosError(error) &&
        (error.response?.status === 401 || error.response?.status === 403);

      if (noRefreshToken || isAuthRejection) {
        const outcome = await clearRejectedTokens(refreshToken);
        if (outcome.status === "replaced") {
          return outcome.accessToken;
        }
        if (outcome.status === "cleared") {
          onSessionClear?.();
        }
      }
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
);

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

apiClient.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const isAuthEndpoint =
      originalRequest.url?.includes("/authenticate") ||
      originalRequest.url?.includes("/register") ||
      originalRequest.url?.includes("/verify-google") ||
      originalRequest.url?.includes("/logout") ||
      originalRequest.url?.includes("/forgot-password") ||
      originalRequest.url?.includes("/verify-otp") ||
      originalRequest.url?.includes("/reset-password");

    const shouldAttemptRefresh =
      status === 401 && !originalRequest._retry && !isAuthEndpoint;

    if (!shouldAttemptRefresh) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const newToken = await refreshAccessToken();
      originalRequest.headers.Authorization = `Bearer ${newToken}`;
      return apiClient(originalRequest);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);

export { apiClient };
