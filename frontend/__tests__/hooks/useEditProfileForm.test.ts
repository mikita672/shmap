import { act } from "@testing-library/react-native";

import { useEditProfileForm } from "@/hooks/useEditProfileForm";
import type { EditableProfile } from "@/lib/validation/profile";
import { renderHookWithProviders } from "@/test/utils";

const initial: EditableProfile = {
  firstName: "Jan",
  lastName: "Kowalski",
  username: "jan",
  email: "jan@example.com",
  bio: "",
};

async function renderForm(start: EditableProfile = initial) {
  return renderHookWithProviders(() => useEditProfileForm(start));
}

describe("useEditProfileForm", () => {
  it("starts with the initial values, clean and valid", async () => {
    const { result } = await renderForm();

    expect(result.current.values).toEqual(initial);
    expect(result.current.changes).toEqual({});
    expect(result.current.errors).toEqual({});
    expect(result.current.isDirty).toBe(false);
    expect(result.current.isValid).toBe(true);
    expect(result.current.isSubmitting).toBe(false);
  });

  it("collects only the fields that differ, trimmed", async () => {
    const { result } = await renderForm();

    await act(() => result.current.setField("firstName", "  Janek "));
    await act(() => result.current.setField("bio", " Hiker\n"));

    expect(result.current.values.firstName).toBe("  Janek ");
    expect(result.current.changes).toEqual({
      firstName: "Janek",
      bio: "Hiker",
    });
    expect(result.current.isDirty).toBe(true);
  });

  it("normalizes the email (trim + lowercase) before comparing it", async () => {
    const { result } = await renderForm();

    await act(() => result.current.setField("email", "  JAN@Example.com "));
    expect(result.current.changes).toEqual({});
    expect(result.current.isDirty).toBe(false);

    await act(() => result.current.setField("email", "Janek@Example.com"));
    expect(result.current.changes).toEqual({ email: "janek@example.com" });
  });

  it("does not count whitespace-only edits as changes", async () => {
    const { result } = await renderForm();

    await act(() => result.current.setField("lastName", "Kowalski  "));

    expect(result.current.isDirty).toBe(false);
  });

  it("hides client errors until a field is touched", async () => {
    const { result } = await renderForm();

    await act(() => result.current.setField("firstName", ""));
    expect(result.current.isValid).toBe(false);
    expect(result.current.errors).toEqual({});

    await act(() => result.current.markTouched("firstName"));
    expect(result.current.errors).toEqual({
      firstName: "First name is required",
    });
  });

  it("keeps the same touched state when a field is touched twice", async () => {
    const { result } = await renderForm();
    await act(() => result.current.setField("username", "a!"));
    await act(() => result.current.markTouched("username"));
    const errorsAfterFirstTouch = result.current.errors;

    await act(() => result.current.markTouched("username"));

    expect(result.current.errors).toEqual(errorsAfterFirstTouch);
    expect(result.current.errors.username).toBe(
      "Username must be between 3 and 30 characters",
    );
  });

  it("shows every client error after a submit attempt and does not submit", async () => {
    const onSubmit = jest.fn();
    const { result } = await renderForm();
    await act(() => result.current.setField("firstName", ""));
    await act(() => result.current.setField("email", "not-an-email"));

    let submitted: boolean | undefined;
    await act(async () => {
      submitted = await result.current.handleSubmit(onSubmit);
    });

    expect(submitted).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.errors).toEqual({
      firstName: "First name is required",
      email: "Please provide a valid email address",
    });
  });

  it("does not submit when nothing changed", async () => {
    const onSubmit = jest.fn();
    const { result } = await renderForm();

    let submitted: boolean | undefined;
    await act(async () => {
      submitted = await result.current.handleSubmit(onSubmit);
    });

    expect(submitted).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the normalized changes and reports success", async () => {
    const onSubmit = jest.fn(async () => {});
    const { result } = await renderForm();
    await act(() => result.current.setField("username", " janek "));
    await act(() => result.current.setField("email", "JANEK@example.com"));

    let submitted: boolean | undefined;
    await act(async () => {
      submitted = await result.current.handleSubmit(onSubmit);
    });

    expect(submitted).toBe(true);
    expect(onSubmit).toHaveBeenCalledWith({
      username: "janek",
      email: "janek@example.com",
    });
    expect(result.current.isSubmitting).toBe(false);
  });

  it("is submitting while the save runs and refuses a second submit meanwhile", async () => {
    let finish!: () => void;
    const onSubmit = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    const { result } = await renderForm();
    await act(() => result.current.setField("bio", "Hiker"));

    let first!: Promise<boolean>;
    await act(async () => {
      first = result.current.handleSubmit(onSubmit);
    });
    expect(result.current.isSubmitting).toBe(true);

    let second: boolean | undefined;
    await act(async () => {
      second = await result.current.handleSubmit(onSubmit);
    });
    expect(second).toBe(false);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish();
      await first;
    });
    expect(result.current.isSubmitting).toBe(false);
  });

  it("rethrows a failed save and stops submitting", async () => {
    const failure = new Error("Username is taken");
    const { result } = await renderForm();
    await act(() => result.current.setField("username", "anna"));

    await act(async () => {
      await expect(
        result.current.handleSubmit(() => Promise.reject(failure)),
      ).rejects.toBe(failure);
    });

    expect(result.current.isSubmitting).toBe(false);
  });

  it("shows server field errors (mapped to form fields) over client errors", async () => {
    const { result } = await renderForm();
    await act(() => result.current.setField("username", "anna"));
    await act(() => result.current.setField("lastName", "a".repeat(51)));
    await act(() => result.current.markTouched("lastName"));

    await act(() =>
      result.current.setServerErrors({
        username: "Username is already taken",
        lastname: "Last name is not allowed",
        password: "ignored: not a profile field",
      }),
    );

    expect(result.current.errors).toEqual({
      username: "Username is already taken",
      lastName: "Last name is not allowed",
    });
  });

  it("clears a field's server error as soon as that field is edited", async () => {
    const { result } = await renderForm();
    await act(() => result.current.setField("username", "anna"));
    await act(() =>
      result.current.setServerErrors({
        username: "Username is already taken",
        email: "Email is already taken",
      }),
    );

    await act(() => result.current.setField("username", "anna2"));

    expect(result.current.errors).toEqual({ email: "Email is already taken" });
  });

  it("keeps the other server errors when an unrelated field is edited", async () => {
    const { result } = await renderForm();
    await act(() =>
      result.current.setServerErrors({ email: "Email is already taken" }),
    );

    await act(() => result.current.setField("bio", "Hiker"));

    expect(result.current.errors).toEqual({ email: "Email is already taken" });
  });

  it("clears all server errors when given none", async () => {
    const { result } = await renderForm();
    await act(() =>
      result.current.setServerErrors({ email: "Email is already taken" }),
    );

    await act(() => result.current.setServerErrors(undefined));

    expect(result.current.errors).toEqual({});
  });
});
