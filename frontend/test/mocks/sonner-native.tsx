/**
 * Jest mock for sonner-native. Its <Toaster> is an animated overlay that tests do not need;
 * `toast` and its variants are jest.fn()s so tests can assert which message was shown.
 */
export const toast = Object.assign(
  jest.fn(() => "toast-id"),
  {
    success: jest.fn(() => "toast-id"),
    error: jest.fn(() => "toast-id"),
    info: jest.fn(() => "toast-id"),
    warning: jest.fn(() => "toast-id"),
    loading: jest.fn(() => "toast-id"),
    custom: jest.fn(() => "toast-id"),
    promise: jest.fn(),
    dismiss: jest.fn(),
    wiggle: jest.fn(),
  },
);

export function Toaster(): null {
  return null;
}
