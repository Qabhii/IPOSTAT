import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vitest";
import { toHaveNoViolations } from "jest-axe";

expect.extend(toHaveNoViolations);

// vitest has no built-in jsdom teardown between tests the way Jest does;
// without this, elements from one test leak into the next (caught by
// Milestone 1 remediation Finding 5's regression-test requirement).
afterEach(() => {
  cleanup();
});
