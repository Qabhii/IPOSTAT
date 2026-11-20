/**
 * Acceptance-review Finding 1: classification of the failed session's backend
 * as seen from the control connection. Pure logic; the database behaviour is
 * tested in test/integration/migrate.test.ts.
 */
import { describe, expect, it } from "vitest";
import { classifyBackend } from "../../src/db/migrate.ts";

describe("classifyBackend", () => {
  it.each([
    ["identity was never recorded", false, { byPid: 1, sameStart: 1, nullStart: 0 }, "ambiguous"],
    ["the same backend is still listed", true, { byPid: 1, sameStart: 1, nullStart: 0 }, "alive"],
    ["no backend has the pid", true, { byPid: 0, sameStart: 0, nullStart: 0 }, "gone"],
    ["the pid now belongs to a newer backend", true, { byPid: 1, sameStart: 0, nullStart: 0 }, "gone"],
    ["the pid's start time is not visible", true, { byPid: 1, sameStart: 0, nullStart: 1 }, "ambiguous"],
  ] as const)("%s -> %s", (_label, identityKnown, counts, expected) => {
    expect(classifyBackend(identityKnown, counts)).toBe(expected);
  });
});
