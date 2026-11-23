/**
 * Exact decimal handling for provider values (A07/master directive).
 *
 * Providers publish money as text ("7.5", "1,234.50", "-12") and sometimes as
 * JSON numbers (140, 155.5). Every amount is converted to integer paise with
 * string and bigint arithmetic only, never float multiplication. Values with
 * more than two decimal places are rejected rather than rounded, because a
 * silently rounded rupee amount would no longer be the published figure.
 *
 * Null and empty strings mean "no value" and stay null. Zero is a real value
 * ("0" GMP is a reading of nil premium), never confused with null.
 */

const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;
const MAX_PAISE = BigInt(Number.MAX_SAFE_INTEGER);

export type DecimalResult<T> = { ok: true; value: T | null } | { ok: false };

function canonicalText(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return undefined;
    // JSON numbers here are published decimal literals (e.g. 155.5); the
    // shortest round-trip representation is that literal.
    return String(raw);
  }
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  // Indian digit grouping ("1,00,000") is only grouping; remove it.
  const ungrouped = trimmed.replace(/,/g, "");
  return /e/i.test(ungrouped) ? undefined : ungrouped;
}

/** Rupees (text or number) to signed integer paise. */
export function toPaise(raw: unknown): DecimalResult<number> {
  const text = canonicalText(raw);
  if (text === null) return { ok: true, value: null };
  if (text === undefined) return { ok: false };
  const match = DECIMAL.exec(text);
  if (!match) return { ok: false };
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > 2) return { ok: false };
  const magnitude = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (magnitude > MAX_PAISE) return { ok: false };
  const value = Number(magnitude);
  return { ok: true, value: sign === "-" && value !== 0 ? -value : value };
}

/**
 * A dimensionless decimal (percentage, subscription "times", crore amount)
 * kept as canonical decimal text so it is shown exactly as published.
 */
export function toDecimalText(raw: unknown, maxFractionDigits = 4): DecimalResult<string> {
  const text = canonicalText(raw);
  if (text === null) return { ok: true, value: null };
  if (text === undefined) return { ok: false };
  const match = DECIMAL.exec(text);
  if (!match) return { ok: false };
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > maxFractionDigits || whole!.length > 15) return { ok: false };
  const intPart = whole!.replace(/^0+(?=\d)/, "");
  const fracPart = fraction.replace(/0+$/, "");
  const isZero = /^0$/.test(intPart) && fracPart === "";
  const body = fracPart === "" ? intPart : `${intPart}.${fracPart}`;
  return { ok: true, value: sign === "-" && !isZero ? `-${body}` : body };
}
