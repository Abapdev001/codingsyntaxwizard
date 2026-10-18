import { describe, it, expect } from "vitest";
import { trialState } from "./code-wizard";

describe("trial", () => {
  const now = Date.parse("2026-01-01T00:00:00Z");
  it("is active with hours left before end", () => {
    expect(trialState("2026-01-02T00:00:00Z", "trialing", now)).toEqual({ expired: false, hoursLeft: 24 });
  });
  it("expires once the 3 days pass", () => {
    expect(trialState("2025-12-31T23:59:00Z", "trialing", now).expired).toBe(true);
  });
  it("founder email never expires", () => {
    expect(trialState("2020-01-01T00:00:00Z", "trialing", now, "JamalAdeoye075@gmail.com").expired).toBe(false);
  });
  it("never locks paid users", () => {
    expect(trialState("2020-01-01T00:00:00Z", "active", now).expired).toBe(false);
  });
});
