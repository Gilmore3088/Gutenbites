import { describe, expect, it } from "vitest";
import { findRoom, ROOMS, roomHref } from "../../src/lib/rooms";

describe("roomHref", () => {
  it("should link to the published book with the matching Gutenberg id", () => {
    expect(roomHref([{ id: "abc", gutenberg_id: 1080 }], 1080)).toBe("/books/abc");
  });

  it("should fall back to browse when the book is not published", () => {
    expect(roomHref([], 1080)).toBe("/browse");
  });

  it("should give every room a unique anchor", () => {
    expect(new Set(ROOMS.map((r) => r.slug)).size).toBe(ROOMS.length);
  });
});

describe("findRoom", () => {
  it("should return the room for a book that has one", () => {
    expect(findRoom(1080)?.slug).toBe("swift");
  });

  it("should return nothing for a book without a room", () => {
    expect(findRoom(1)).toBeUndefined();
  });
});
