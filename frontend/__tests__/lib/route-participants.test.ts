import { getParticipantCandidates } from "@/lib/route-participants";
import { makeProfile, makeUser } from "@/test/fixtures";

const me = makeProfile({
  id: 1,
  username: "jan",
  avatarUrl: "https://cdn.test/jan.jpg",
});
const anna = makeUser({
  id: 2,
  username: "anna",
  firstName: "Anna",
  lastName: "Nowak",
});
const piotr = makeUser({
  id: 3,
  username: "piotr",
  firstName: "Piotr",
  lastName: "Zieliński",
  avatarUrl: "https://cdn.test/piotr.jpg",
});
const ola = makeUser({
  id: 4,
  username: "ola",
  firstName: "Ola",
  lastName: "Wiśniewska",
});

describe("getParticipantCandidates", () => {
  it("lists me first as You", () => {
    expect(getParticipantCandidates(me, [], [])).toEqual([
      {
        id: 1,
        name: "You",
        subtitle: "@jan",
        avatarUrl: "https://cdn.test/jan.jpg",
      },
    ]);
  });

  it("lists current members after me with their full name and username", () => {
    expect(getParticipantCandidates(me, [anna, piotr], [])).toEqual([
      expect.objectContaining({ id: 1, name: "You" }),
      { id: 2, name: "Anna Nowak", subtitle: "@anna", avatarUrl: null },
      {
        id: 3,
        name: "Piotr Zieliński",
        subtitle: "@piotr",
        avatarUrl: "https://cdn.test/piotr.jpg",
      },
    ]);
  });

  it("adds listed people who are no longer members at the end", () => {
    expect(getParticipantCandidates(me, [anna], [anna, ola])).toEqual([
      expect.objectContaining({ id: 1 }),
      expect.objectContaining({ id: 2, subtitle: "@anna" }),
      {
        id: 4,
        name: "Ola Wiśniewska",
        subtitle: "Left the chat",
        avatarUrl: null,
      },
    ]);
  });

  it("does not list me twice when I am among the listed people", () => {
    const meAsUser = makeUser({ id: 1, username: "jan" });
    const candidates = getParticipantCandidates(me, [anna], [meAsUser, anna]);

    expect(candidates.map((candidate) => candidate.id)).toEqual([1, 2]);
  });

  it("falls back to the username when a member has no name", () => {
    const nameless = makeUser({
      id: 5,
      username: "ghost",
      firstName: " ",
      lastName: "",
    });

    expect(getParticipantCandidates(me, [nameless], [])[1]).toMatchObject({
      name: "@ghost",
      subtitle: "@ghost",
    });
  });
});
