/**
 * Exact monetary representation per docs/ARCHITECTURE.md: "Use exact decimal
 * representations for prices and amounts; serialize explicitly rather than
 * silently rounding with binary floating-point arithmetic."
 *
 * INR amounts are stored as integer paise (1 INR = 100 paise), never as a
 * raw JS float. All conversion goes through string parsing with explicit
 * bigint arithmetic so no amount is ever produced by float division or
 * multiplication. `Paise` and `Multiple` are nominal (branded) types so a
 * plain `number` cannot be passed where a validated value is required.
 */

export type Paise = number & { readonly __brand: "Paise" };

const INR_DECIMAL_STRING = /^\d{1,15}(\.\d{1,2})?$/;

export function isValidInrDecimalString(value: string): boolean {
  return INR_DECIMAL_STRING.test(value);
}

/** Parses a validated INR decimal string (e.g. "1500.50") into exact paise. */
export function parseInrToPaise(value: string): Paise {
  if (!isValidInrDecimalString(value)) {
    throw new RangeError(`Invalid INR amount string: ${JSON.stringify(value)}`);
  }
  const parts = value.split(".");
  const rupeesPart = parts[0] ?? "0";
  const fractionPart = parts[1] ?? "";
  const paddedFraction = (fractionPart + "00").slice(0, 2);
  const paise = BigInt(rupeesPart) * 100n + BigInt(paddedFraction);
  if (paise > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`INR amount exceeds safe integer range: ${value}`);
  }
  return Number(paise) as Paise;
}

export function isValidPaise(value: number): value is Paise {
  return Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

export function paise(value: number): Paise {
  if (!isValidPaise(value)) {
    throw new RangeError(`Invalid paise value: ${value}`);
  }
  return value as Paise;
}

/** Formats paise for display. Uses integer division/modulo only — no float rounding. */
export function formatPaiseAsInr(value: Paise): string {
  if (!isValidPaise(value)) {
    throw new RangeError(`Invalid paise value: ${value}`);
  }
  const rupees = Math.trunc(value / 100);
  const subunits = value % 100;
  return `₹${rupees.toLocaleString("en-IN")}.${String(subunits).padStart(2, "0")}`;
}

/** Dimensionless ratio (e.g. subscription multiple: 2.3x). Never a currency amount. */
export type Multiple = number & { readonly __brand: "Multiple" };

export function isValidMultiple(value: number): value is Multiple {
  return Number.isFinite(value) && value >= 0;
}

export function multiple(value: number): Multiple {
  if (!isValidMultiple(value)) {
    throw new RangeError(`Invalid subscription multiple: ${value}`);
  }
  return value as Multiple;
}

/**
 * Wraps a research value that may be genuinely missing or not yet observed,
 * per docs/PRODUCT_SPEC.md: "never imply a missing observation is zero."
 *
 * Used for single-snapshot fields (e.g. a subscription multiple) where the
 * observation's own timestamp only exists when a value was actually
 * recorded. For a *time series* (e.g. GMP history), where the attempt's
 * timestamp is known even when no value resulted, keep that timestamp
 * outside this type instead (see `GmpObservation.observedAt` in ipo.ts) —
 * otherwise an unavailable point has no temporal position of its own and
 * sorting it can only ever push it to one end, destroying real gaps in the
 * middle of a sequence.
 */
export type Observation<T> =
  | { readonly status: "available"; readonly value: T; readonly observedAt: string }
  | { readonly status: "unavailable"; readonly reason: string };

export function availableAt<T>(value: T, observedAt: string): Observation<T> {
  return { status: "available", value, observedAt };
}

export function unavailable<T>(reason: string): Observation<T> {
  return { status: "unavailable", reason };
}

/**
 * Like `Observation<T>` but without an internal timestamp — for use where
 * the caller already tracks the observation's time separately (see the
 * doc comment on `Observation<T>` above).
 */
export type ValueOutcome<T> =
  | { readonly status: "available"; readonly value: T }
  | { readonly status: "unavailable"; readonly reason: string };

export function available<T>(value: T): ValueOutcome<T> {
  return { status: "available", value };
}

export function unavailableValue<T>(reason: string): ValueOutcome<T> {
  return { status: "unavailable", reason };
}

/**
 * Formats a signed paise amount (e.g. a grey-market premium, which can be
 * negative) exactly, dropping ".00" for whole rupees: "₹7.50", "₹32",
 * "-₹12.50", "₹0". Integer arithmetic only; never rounds.
 */
export function formatSignedPaise(value: number): string {
  if (!Number.isSafeInteger(value)) throw new RangeError(`Invalid paise value: ${value}`);
  const magnitude = Math.abs(value);
  const rupees = Math.trunc(magnitude / 100).toLocaleString("en-IN");
  const subunits = magnitude % 100;
  const body = subunits === 0 ? `₹${rupees}` : `₹${rupees}.${String(subunits).padStart(2, "0")}`;
  return value < 0 ? `-${body}` : body;
}
