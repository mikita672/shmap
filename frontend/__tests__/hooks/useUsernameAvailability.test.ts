import { act, waitFor } from "@testing-library/react-native";

import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { checkUsernameAvailability } from "@/lib/api/users";
import { axiosError, axiosResponse } from "@/test/fixtures";
import { flushPromises, renderHookWithProviders } from "@/test/utils";

jest.mock("@/lib/api/users");

const CURRENT = "jan";

function answer(username: string, available: boolean) {
  return axiosResponse({ username, available });
}

async function renderAvailability(username: string) {
  return renderHookWithProviders(
    ({ value }: { value: string }) => useUsernameAvailability(value, CURRENT),
    { initialProps: { value: username } },
  );
}

describe("useUsernameAvailability", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("does not check your current username", async () => {
    const { result } = await renderAvailability(CURRENT);
    await act(() => jest.advanceTimersByTime(400));

    expect(result.current).toEqual({ isChecking: false, isTaken: false });
    expect(checkUsernameAvailability).not.toHaveBeenCalled();
  });

  it.each(["ab", "with space", "żółw", "a".repeat(31), ""])(
    "does not check the invalid username %j",
    async (username) => {
      const { result } = await renderAvailability(username);
      await act(() => jest.advanceTimersByTime(400));

      expect(result.current).toEqual({ isChecking: false, isTaken: false });
      expect(checkUsernameAvailability).not.toHaveBeenCalled();
    },
  );

  it("is checking from the first keystroke until the answer for the settled text arrives", async () => {
    let respond!: (value: ReturnType<typeof answer>) => void;
    jest
      .mocked(checkUsernameAvailability)
      .mockReturnValue(new Promise((resolve) => (respond = resolve)));
    const { result, rerender } = await renderAvailability(CURRENT);

    await rerender({ value: "janek" });
    expect(result.current).toEqual({ isChecking: true, isTaken: false });

    await act(() => jest.advanceTimersByTime(399));
    expect(checkUsernameAvailability).not.toHaveBeenCalled();
    expect(result.current.isChecking).toBe(true);

    await act(() => jest.advanceTimersByTime(1));
    expect(checkUsernameAvailability).toHaveBeenCalledWith("janek");
    expect(result.current.isChecking).toBe(true);

    await act(async () => respond(answer("janek", true)));
    await waitFor(() => expect(result.current.isChecking).toBe(false));
    expect(result.current.isTaken).toBe(false);
  });

  it("reports a taken username once the answer arrives", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(answer("anna", false));
    const { result, rerender } = await renderAvailability(CURRENT);

    await rerender({ value: "anna" });
    await act(() => jest.advanceTimersByTime(400));

    await waitFor(() => expect(result.current.isTaken).toBe(true));
    expect(result.current.isChecking).toBe(false);
  });

  it("checks the trimmed username", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(answer("anna", false));
    const { result, rerender } = await renderAvailability(CURRENT);

    await rerender({ value: "  anna " });
    await act(() => jest.advanceTimersByTime(400));

    await waitFor(() => expect(result.current.isTaken).toBe(true));
    expect(checkUsernameAvailability).toHaveBeenCalledWith("anna");
  });

  it("checks only the text you stopped typing at", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(answer("annabel", true));
    const { rerender } = await renderAvailability(CURRENT);

    await rerender({ value: "anna" });
    await act(() => jest.advanceTimersByTime(300));
    await rerender({ value: "annabel" });
    await act(() => jest.advanceTimersByTime(400));
    await flushPromises();

    expect(checkUsernameAvailability).toHaveBeenCalledTimes(1);
    expect(checkUsernameAvailability).toHaveBeenCalledWith("annabel");
  });

  it("drops a taken warning as soon as you type something else", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValueOnce(answer("anna", false))
      .mockResolvedValueOnce(answer("anna1", true));
    const { result, rerender } = await renderAvailability(CURRENT);
    await rerender({ value: "anna" });
    await act(() => jest.advanceTimersByTime(400));
    await waitFor(() => expect(result.current.isTaken).toBe(true));

    await rerender({ value: "anna1" });
    expect(result.current).toEqual({ isChecking: true, isTaken: false });

    await act(() => jest.advanceTimersByTime(400));
    await waitFor(() => expect(result.current.isChecking).toBe(false));
    expect(result.current.isTaken).toBe(false);
  });

  it("stops checking right away when you type your current username back", async () => {
    jest
      .mocked(checkUsernameAvailability)
      .mockResolvedValue(answer("anna", false));
    const { result, rerender } = await renderAvailability(CURRENT);
    await rerender({ value: "anna" });
    await act(() => jest.advanceTimersByTime(400));
    await waitFor(() => expect(result.current.isTaken).toBe(true));

    await rerender({ value: CURRENT });

    expect(result.current).toEqual({ isChecking: false, isTaken: false });
  });

  it("does not claim the name is taken when the check fails", async () => {
    jest.mocked(checkUsernameAvailability).mockRejectedValue(axiosError(500));
    const { result, rerender } = await renderAvailability(CURRENT);

    await rerender({ value: "janek" });
    await act(() => jest.advanceTimersByTime(400));

    await waitFor(() => expect(result.current.isChecking).toBe(false));
    expect(result.current.isTaken).toBe(false);
  });
});
