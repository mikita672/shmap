import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Text,
  View,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  ScrollView,
} from "react-native";
import { KeyboardAvoidingView } from "@/lib/keyboard";
import { router, useFocusEffect } from "expo-router";
import { useMutation } from "@tanstack/react-query";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/ui/back-button";
import { forgotPassword, verifyOtp, resetPassword } from "@/lib/api/auth";
import { extractApiError } from "@/lib/utils/error";
import { AuthErrorCode } from "@/lib/types/api";
import { cn } from "@/lib/utils";
import { normalizeEmail } from "@/lib/user-identifiers";
import { validateNewPassword } from "@/lib/validation/password";
import { toast } from "sonner-native";

type Step = "email" | "otp" | "newPassword";

export default function PasswordResetScreen() {
  const [step, setStep] = useState<Step>("email");

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | undefined>();

  const normalizedEmail = normalizeEmail(email);

  const forgotMutation = useMutation({
    mutationFn: forgotPassword,
  });

  const verifyMutation = useMutation({
    mutationFn: verifyOtp,
  });

  const resetMutation = useMutation({
    mutationFn: resetPassword,
    onSuccess: () => router.replace("/login"),
  });

  const activeMutation =
    step === "email"
      ? forgotMutation
      : step === "otp"
        ? verifyMutation
        : resetMutation;

  const activeError =
    step === "otp"
      ? (verifyMutation.error ?? forgotMutation.error)
      : activeMutation.error;

  const apiError = activeError ? extractApiError(activeError) : null;

  const isMaxAttempts =
    apiError?.code === AuthErrorCode.OTP_MAX_ATTEMPTS_EXCEEDED;
  const isOtpExpired = apiError?.code === AuthErrorCode.OTP_EXPIRED;
  const isInvalidOtp = apiError?.code === AuthErrorCode.INVALID_OTP;

  const lastToastedError = useRef<string | null>(null);
  useEffect(() => {
    if (
      apiError?.message &&
      !isInvalidOtp &&
      !isMaxAttempts &&
      !isOtpExpired &&
      apiError.message !== lastToastedError.current
    ) {
      lastToastedError.current = apiError.message;
      toast.error(apiError.message);
    } else if (!apiError) {
      lastToastedError.current = null;
    }
  }, [apiError, isInvalidOtp, isMaxAttempts, isOtpExpired]);

  const isPending =
    forgotMutation.isPending ||
    verifyMutation.isPending ||
    resetMutation.isPending;

  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  const shownPasswordError =
    passwordError ?? apiError?.fieldErrors?.newPassword;

  const handleResetPassword = () => {
    const error = validateNewPassword(newPassword);
    if (error) {
      setPasswordError(error);
      return;
    }
    resetMutation.mutate({
      email: normalizedEmail,
      otp,
      newPassword,
    });
  };

  const handleRequestNewCode = () => {
    verifyMutation.reset();
    resetMutation.reset();
    setStep("otp");
    forgotMutation.mutate(
      { email: normalizedEmail },
      { onSuccess: () => setOtp("") },
    );
  };

  const clearForgot = forgotMutation.reset;
  const clearVerify = verifyMutation.reset;
  const clearReset = resetMutation.reset;

  const handleBack = useCallback(() => {
    if (step === "newPassword") {
      clearReset();
      setStep("otp");
    } else if (step === "otp") {
      clearVerify();
      clearForgot();
      setOtp("");
      setStep("email");
    } else {
      router.back();
    }
  }, [step, clearForgot, clearVerify, clearReset]);

  const isFirstStep = step === "email";

  useFocusEffect(
    useCallback(() => {
      if (isFirstStep) return;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          handleBack();
          return true;
        },
      );
      return () => subscription.remove();
    }, [isFirstStep, handleBack]),
  );

  return (
    <KeyboardAvoidingView
      testID="screen-password-reset"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1"
    >
      <ScrollView
        contentContainerClassName="flex-grow"
        keyboardShouldPersistTaps="handled"
      >
        <TouchableWithoutFeedback
          testID="reset-dismiss-keyboard"
          onPress={Keyboard.dismiss}
        >
          <View className="flex-1 justify-center items-center bg-background p-6">
            <BackButton testID="reset-back" onPress={handleBack} />

            <Text className="absolute top-16 right-8 text-brand font-black text-xl tracking-widest">
              SHMAP
            </Text>

            <Text className="text-4xl font-bold text-foreground">
              Reset password
            </Text>

            <Text className="mb-12 text-lg text-foreground text-center mt-2">
              {step === "email" &&
                "Enter your e-mail to receive a one-time code"}
              {step === "otp" &&
                `Enter the 6-digit code sent to ${normalizedEmail}`}
              {step === "newPassword" &&
                "New password must be at least 8 characters"}
            </Text>

            {/* OTP Max Attempts Alert & Recovery */}
            {isMaxAttempts && (
              <View className="w-full bg-destructive/10 border border-destructive/30 rounded-xl p-4 mb-4 items-center">
                <Text className="text-destructive text-sm font-medium text-center mb-2">
                  {apiError.message}
                </Text>
                <Button
                  testID="reset-request-new-code"
                  variant="outline"
                  className="rounded-full h-[44px] px-6 mt-1"
                  onPress={handleRequestNewCode}
                >
                  <Text className="text-foreground text-sm font-semibold">
                    Request new code
                  </Text>
                </Button>
              </View>
            )}

            {/* OTP Expired Alert & Resend */}
            {isOtpExpired && (
              <View className="w-full bg-destructive/10 border border-destructive/30 rounded-xl p-4 mb-4 items-center">
                <Text className="text-destructive text-sm font-medium text-center mb-2">
                  {apiError.message}
                </Text>
                <Button
                  testID="reset-resend-expired"
                  variant="outline"
                  className="rounded-full h-[44px] px-6 mt-1"
                  onPress={handleRequestNewCode}
                >
                  <Text className="text-foreground text-sm font-semibold">
                    Resend code
                  </Text>
                </Button>
              </View>
            )}

            {step === "email" && (
              <View className="w-full">
                <Input
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  autoCapitalize="none"
                  testID="reset-email"
                  placeholder="Email"
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    if (forgotMutation.error) forgotMutation.reset();
                  }}
                  editable={!isPending}
                  className={cn(
                    "h-14 sm:h-14 rounded-full px-7",
                    apiError?.fieldErrors?.email &&
                      "border-destructive border-2",
                  )}
                />
                {apiError?.fieldErrors?.email && (
                  <Text className="text-destructive text-xs mt-1 px-7">
                    {apiError.fieldErrors.email}
                  </Text>
                )}
                <Button
                  testID="reset-send-code"
                  size="xl"
                  className="w-full mt-4 bg-primary active:bg-primary/80"
                  disabled={!normalizedEmail || isPending}
                  onPress={() =>
                    forgotMutation.mutate(
                      { email: normalizedEmail },
                      { onSuccess: () => setStep("otp") },
                    )
                  }
                >
                  {forgotMutation.isPending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-secondary font-semibold text-lg">
                      Send code
                    </Text>
                  )}
                </Button>
              </View>
            )}

            {step === "otp" && (
              <View className="w-full">
                <Input
                  keyboardType="numeric"
                  testID="reset-code"
                  placeholder="6-digit code"
                  maxLength={6}
                  value={otp}
                  onChangeText={(text) => {
                    setOtp(text);
                    if (verifyMutation.error) verifyMutation.reset();
                  }}
                  editable={!isPending && !isMaxAttempts}
                  className={cn(
                    "h-14 sm:h-14 rounded-full text-center text-xl tracking-widest",
                    (isInvalidOtp || apiError?.fieldErrors?.otp) &&
                      "border-destructive border-2",
                  )}
                />
                {(isInvalidOtp || apiError?.fieldErrors?.otp) && (
                  <Text className="text-destructive text-xs mt-1 text-center">
                    {apiError?.fieldErrors?.otp ||
                      apiError?.message ||
                      "Invalid verification code"}
                  </Text>
                )}
                <Button
                  testID="reset-verify"
                  size="xl"
                  className="w-full mt-4 bg-primary active:bg-primary/80"
                  disabled={otp.length < 6 || isPending || isMaxAttempts}
                  onPress={() =>
                    verifyMutation.mutate(
                      { email: normalizedEmail, otp },
                      { onSuccess: () => setStep("newPassword") },
                    )
                  }
                >
                  {verifyMutation.isPending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-secondary font-semibold text-lg">
                      Verify
                    </Text>
                  )}
                </Button>

                {!isMaxAttempts && (
                  <View className="flex-row items-center justify-center w-full mt-4">
                    <Text className="text-secondary text-sm">
                      {"Didn't receive a code? "}
                    </Text>
                    <Button
                      testID="reset-resend"
                      variant="ghost"
                      className="px-1 h-auto active:bg-transparent"
                      disabled={forgotMutation.isPending}
                      onPress={handleRequestNewCode}
                    >
                      <Text className="text-secondary text-sm underline">
                        {forgotMutation.isPending ? "Sending..." : "Resend"}
                      </Text>
                    </Button>
                  </View>
                )}
              </View>
            )}

            {step === "newPassword" && (
              <View className="w-full">
                <Input
                  textContentType="newPassword"
                  secureTextEntry
                  testID="reset-new-password"
                  placeholder="New password"
                  value={newPassword}
                  onChangeText={(text) => {
                    setNewPassword(text);
                    setPasswordError(undefined);
                    if (resetMutation.error) resetMutation.reset();
                  }}
                  editable={!isPending}
                  className={cn(
                    "mb-4 h-14 sm:h-14 rounded-full px-7",
                    shownPasswordError && "border-destructive border-2",
                  )}
                />
                {shownPasswordError && (
                  <Text className="text-destructive text-xs -mt-3 mb-3 px-7">
                    {shownPasswordError}
                  </Text>
                )}
                <Input
                  textContentType="newPassword"
                  secureTextEntry
                  testID="reset-confirm-password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChangeText={(text) => {
                    setConfirmPassword(text);
                    if (resetMutation.error) resetMutation.reset();
                  }}
                  editable={!isPending}
                  className={cn(
                    "h-14 sm:h-14 rounded-full px-7",
                    passwordsMismatch && "border-destructive border-2",
                  )}
                />
                {passwordsMismatch && (
                  <Text className="text-destructive text-xs mt-1 px-7">
                    Passwords do not match
                  </Text>
                )}
                <Button
                  testID="reset-submit"
                  size="xl"
                  className="w-full mt-4 bg-primary active:bg-primary/80"
                  disabled={
                    !normalizedEmail ||
                    !newPassword ||
                    !confirmPassword ||
                    passwordsMismatch ||
                    isPending
                  }
                  onPress={handleResetPassword}
                >
                  {resetMutation.isPending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-secondary font-semibold text-lg">
                      Reset password
                    </Text>
                  )}
                </Button>
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
