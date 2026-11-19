/**
 * Service authentication tested on its own, with no HTTP layer and no Origin
 * header involved (owner condition under A06: authentication must be
 * independently tested and never rely on Origin rejection).
 */
import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ServiceAuthenticator } from "../../src/http/service-auth.ts";

const TOKEN = "Zk3s9-synthetic_token.value~0123456789+/=";

describe("ServiceAuthenticator.verify", () => {
  const auth = new ServiceAuthenticator(TOKEN);

  it("accepts the exact bearer token as svc-web", () => {
    expect(auth.verify(`Bearer ${TOKEN}`)).toEqual({ ok: true, identity: "svc-web" });
  });

  it("accepts the scheme case-insensitively", () => {
    expect(auth.verify(`bearer ${TOKEN}`).ok).toBe(true);
  });

  it.each([
    ["absent", undefined, "missing"],
    ["empty", "", "missing"],
    ["wrong token", "Bearer " + "x".repeat(TOKEN.length), "invalid"],
    ["token prefix", `Bearer ${TOKEN.slice(0, -1)}`, "invalid"],
    ["token with suffix", `Bearer ${TOKEN}x`, "invalid"],
    ["different case token", `Bearer ${TOKEN.toUpperCase()}`, "invalid"],
    ["no scheme", TOKEN, "malformed"],
    ["Basic scheme", `Basic ${TOKEN}`, "malformed"],
    ["two spaces", `Bearer  ${TOKEN}`, "malformed"],
    ["trailing space", `Bearer ${TOKEN} `, "malformed"],
    ["extra field", `Bearer ${TOKEN} extra`, "malformed"],
    ["disallowed character", `Bearer ${TOKEN}"`, "malformed"],
    ["oversized header", `Bearer ${"a".repeat(400)}`, "malformed"],
  ] as const)("rejects %s", (_name, header, reason) => {
    expect(auth.verify(header)).toEqual({ ok: false, reason });
  });

  it("rejects repeated Authorization headers instead of choosing one", () => {
    expect(auth.verify([`Bearer ${TOKEN}`, `Bearer ${TOKEN}`])).toEqual({ ok: false, reason: "malformed" });
  });

  it("compares fixed-length digests with crypto.timingSafeEqual", () => {
    const spy = vi.spyOn(crypto, "timingSafeEqual");
    try {
      // Different-length tokens would make a raw timingSafeEqual throw; the
      // digest step makes every comparison 32 bytes against 32 bytes.
      auth.verify("Bearer short-token");
      auth.verify(`Bearer ${TOKEN}`);
      expect(spy).toHaveBeenCalledTimes(2);
      for (const [a, b] of spy.mock.calls) {
        expect((a as Buffer).length).toBe(32);
        expect((b as Buffer).length).toBe(32);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it("does not keep the raw token on the instance", () => {
    expect(JSON.stringify(auth)).not.toContain(TOKEN);
    expect(Object.values(auth).some((v) => v === TOKEN)).toBe(false);
  });
});

describe("ServiceAuthenticator.verifyRawHeaders (F06)", () => {
  const auth = new ServiceAuthenticator(TOKEN);

  it("accepts exactly one valid header, any name case", () => {
    expect(auth.verifyRawHeaders(["Host", "x", "authorization", `Bearer ${TOKEN}`]).ok).toBe(true);
    expect(auth.verifyRawHeaders(["AUTHORIZATION", `Bearer ${TOKEN}`]).ok).toBe(true);
  });

  it("treats no header as missing", () => {
    expect(auth.verifyRawHeaders(["Host", "x"])).toEqual({ ok: false, reason: "missing" });
  });

  it.each([
    ["valid then invalid", [`Bearer ${TOKEN}`, "Bearer nope"]],
    ["invalid then valid", ["Bearer nope", `Bearer ${TOKEN}`]],
    ["valid twice", [`Bearer ${TOKEN}`, `Bearer ${TOKEN}`]],
  ])("rejects duplicates: %s", (_label, values) => {
    const raw = values.flatMap((v, i) => [i === 0 ? "Authorization" : "authorization", v]);
    expect(auth.verifyRawHeaders(raw)).toEqual({ ok: false, reason: "malformed" });
  });
});
