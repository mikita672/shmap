import { pickedFriends } from "@/lib/picked-friends";
import { makeFriend, makeUser } from "@/test/fixtures";

const anna = makeFriend({ user: makeUser({ id: 2, username: "anna" }) });
const piotr = makeFriend({ user: makeUser({ id: 3, username: "piotr" }) });
const ola = makeFriend({ user: makeUser({ id: 4, username: "ola" }) });

describe("pickedFriends", () => {
  it("returns an empty list while friends are not loaded", () => {
    expect(pickedFriends(undefined, new Set([2, 3]))).toEqual([]);
  });

  it("returns the friends with the picked ids in pick order", () => {
    expect(pickedFriends([anna, piotr, ola], [4, 2])).toEqual([ola, anna]);
  });

  it("skips picked ids that are no longer friends", () => {
    expect(pickedFriends([anna, piotr], new Set([2, 99, 3]))).toEqual([
      anna,
      piotr,
    ]);
  });

  it("returns an empty list when nothing is picked", () => {
    expect(pickedFriends([anna, piotr], new Set())).toEqual([]);
  });

  it("accepts any iterable of ids", () => {
    function* ids() {
      yield 3;
    }
    expect(pickedFriends([anna, piotr], ids())).toEqual([piotr]);
  });
});
