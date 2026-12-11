import { screen, userEvent } from "@testing-library/react-native";

import { EditableAvatar } from "@/components/profile/editable-avatar";
import { renderWithProviders } from "@/test/utils";

import { ioniconGlyph, queryAllHosts } from "../ui/ui.helpers";

describe("EditableAvatar", () => {
  it("shows the avatar at 128 px with a pencil edit button", async () => {
    await renderWithProviders(
      <EditableAvatar uri="https://cdn.shmap.test/a.jpg" />,
    );

    const [image] = queryAllHosts("ViewManagerAdapter_ExpoImage");
    expect(image).toHaveProp("source", [
      { uri: "https://cdn.shmap.test/a.jpg" },
    ]);
    expect(
      screen.getByRole("button", { name: "Edit avatar" }),
    ).toHaveTextContent(ioniconGlyph("pencil"));
    expect(
      screen.getByRole("button", { name: "Change avatar" }),
    ).not.toBeBusy();
    expect(queryAllHosts("ActivityIndicator")).toHaveLength(0);
  });

  it.each(["Change avatar", "Edit avatar"])(
    "calls onEdit from %s",
    async (name) => {
      const onEdit = jest.fn();
      await renderWithProviders(
        <EditableAvatar onEdit={onEdit} size={96} style={{ marginTop: 8 }} />,
      );

      await userEvent.setup().press(screen.getByRole("button", { name }));

      expect(onEdit).toHaveBeenCalledTimes(1);
    },
  );

  it("shows a spinner and blocks editing while loading", async () => {
    const onEdit = jest.fn();
    await renderWithProviders(<EditableAvatar isLoading onEdit={onEdit} />);
    const user = userEvent.setup();

    const avatar = screen.getByRole("button", { name: "Change avatar" });
    const edit = screen.getByRole("button", { name: "Edit avatar" });
    expect(avatar).toBeBusy();
    expect(avatar).toBeDisabled();
    expect(edit).toBeDisabled();
    expect(queryAllHosts("ActivityIndicator")[0]).toHaveProp("color", "#fff");

    await user.press(avatar);
    await user.press(edit);
    expect(onEdit).not.toHaveBeenCalled();
  });
});
