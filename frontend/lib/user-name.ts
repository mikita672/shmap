import type { UserSummaryResponse } from "@/lib/types/api";

type NamedUser = Pick<
  UserSummaryResponse,
  "firstName" | "lastName" | "username"
>;

export function getFullName({ firstName, lastName, username }: NamedUser) {
  const fullName = [firstName, lastName]
    .map((name) => name.trim())
    .filter(Boolean)
    .join(" ");
  return fullName || `@${username}`;
}
