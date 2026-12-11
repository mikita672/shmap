import * as GoogleSigninLibrary from "@react-native-google-signin/google-signin";

import * as googleSignin from "@/lib/google-signin";
import type * as GoogleSigninModule from "@/lib/google-signin";

/** Loads a fresh copy of lib/google-signin as if the app ran inside Expo Go. */
function loadInExpoGo() {
  const libraryFactory = jest.fn(() => ({}));
  let module!: typeof GoogleSigninModule;
  jest.isolateModules(() => {
    jest.doMock("expo-constants", () => ({
      __esModule: true,
      default: { appOwnership: "expo" },
    }));
    jest.doMock("@react-native-google-signin/google-signin", libraryFactory);
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh module registry needs require
    module = require("@/lib/google-signin");
  });
  return { module, libraryFactory };
}

describe("google-signin in a development or production build", () => {
  it("exposes the real library", () => {
    expect(googleSignin.GoogleSignin).toBe(GoogleSigninLibrary.GoogleSignin);
    expect(googleSignin.statusCodes).toBe(GoogleSigninLibrary.statusCodes);
    expect(googleSignin.isGoogleSigninUnavailable).toBe(false);
  });

  it("signs in through the native module", async () => {
    googleSignin.GoogleSignin.configure({ webClientId: "web-client-id" });
    await googleSignin.GoogleSignin.hasPlayServices();

    await expect(googleSignin.GoogleSignin.signIn()).resolves.toMatchObject({
      type: "success",
      data: { idToken: "mockIdToken" },
    });
  });
});

describe("google-signin in Expo Go", () => {
  it("does not load the native library", () => {
    const { libraryFactory } = loadInExpoGo();

    expect(libraryFactory).not.toHaveBeenCalled();
  });

  it("reports Google Sign-In as unavailable", () => {
    expect(loadInExpoGo().module.isGoogleSigninUnavailable).toBe(true);
  });

  it("uses a stub whose configure and hasPlayServices do nothing", async () => {
    const { GoogleSignin } = loadInExpoGo().module;

    expect(
      GoogleSignin.configure({ webClientId: "web-client-id" }),
    ).toBeUndefined();
    await expect(GoogleSignin.hasPlayServices()).resolves.toBeUndefined();
  });

  it("rejects sign-in with a message asking for a development build", async () => {
    const { GoogleSignin } = loadInExpoGo().module;

    await expect(GoogleSignin.signIn()).rejects.toThrow(
      "Google Sign-In is not available in Expo Go. Use a development build.",
    );
  });

  it("provides the status codes the login screens compare against", () => {
    expect(loadInExpoGo().module.statusCodes).toEqual({
      SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED",
      IN_PROGRESS: "IN_PROGRESS",
      PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE",
    });
  });
});
