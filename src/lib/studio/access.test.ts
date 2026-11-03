import { describe, it, expect } from "vitest";
import { studioAccess, TRIAL_DAYS } from "./access";
describe("Studio entitlement rules", () => {
  const now = Date.parse("2026-10-31T00:00:00Z");
  it("grants 14 trial days and expires exactly at the boundary", () => {
    expect(TRIAL_DAYS).toBe(14);
    expect(
      studioAccess("user@example.com", true, "trialing", "2026-11-14T00:00:00Z", now).daysLeft,
    ).toBe(14);
    expect(
      studioAccess(
        "user@example.com",
        true,
        "trialing",
        "2026-11-14T00:00:00Z",
        now + 14 * 86400000,
      ).allowed,
    ).toBe(false);
  });
  it("grants the founder lifetime even after expiry", () =>
    expect(
      studioAccess("jamaladeoye075@gmail.com", true, "trialing", "2020-01-01", now).lifetime,
    ).toBe(true));
  it("grants Jamiu lifetime even after expiry", () =>
    expect(studioAccess("Jamiu2009@gmail.com", true, "trialing", "2020-01-01", now).lifetime).toBe(
      true,
    ));
  it("does not grant an unverified email lifetime", () =>
    expect(studioAccess("Jamiu2009@gmail.com", false, "trialing", "2020-01-01", now).allowed).toBe(
      false,
    ));
  it("does not match email prefixes", () =>
    expect(
      studioAccess("xjamaladeoye075@gmail.com", true, "trialing", "2020-01-01", now).allowed,
    ).toBe(false));
});
