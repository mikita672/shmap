export interface PasswordChangeValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export type PasswordChangeField = keyof PasswordChangeValues;

export type PasswordChangeErrors = Partial<Record<PasswordChangeField, string>>;

export const PASSWORD_LIMITS = {
  minLength: 8,
  maxLength: 72,
  maxBytes: 72,
} as const;

export function validateNewPassword(password: string): string | undefined {
  if (
    password.length < PASSWORD_LIMITS.minLength ||
    password.length > PASSWORD_LIMITS.maxLength
  ) {
    return `Password must be between ${PASSWORD_LIMITS.minLength} and ${PASSWORD_LIMITS.maxLength} characters`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_LIMITS.maxBytes) {
    return "Password is too long";
  }
  return undefined;
}

export function validatePasswordChange(
  values: PasswordChangeValues,
): PasswordChangeErrors {
  const { currentPassword, newPassword, confirmPassword } = values;
  const errors: PasswordChangeErrors = {};

  if (!currentPassword) {
    errors.currentPassword = "Current password is required";
  }

  const newPasswordError = validateNewPassword(newPassword);
  if (!newPassword) {
    errors.newPassword = "New password is required";
  } else if (newPasswordError) {
    errors.newPassword = newPasswordError;
  } else if (newPassword === currentPassword) {
    errors.newPassword =
      "New password must be different from the current password";
  }

  if (confirmPassword !== newPassword) {
    errors.confirmPassword = "Passwords do not match";
  }

  return errors;
}
