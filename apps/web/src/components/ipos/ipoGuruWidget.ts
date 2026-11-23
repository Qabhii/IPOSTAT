/**
 * IPO Guru GMP widget — embed configuration (Approval A07, local only).
 *
 * Provenance of every constant below: the provider's official widget builder
 * at https://www.ipoguru.in/ipo-widgets, read on 2026-11-23. The builder's own
 * page script defines the GMP widget source as
 * `https://www.ipoguru.in/widget/gmp`, the title "IPO GMP today by IPO Guru",
 * the options type ∈ {all, mainboard, sme}, rows ∈ {5, 8, 12},
 * theme ∈ {light, dark}, and, for its "iframe" mode, the fixed height
 * `130 + 92 × min(rows, 5)` px with `width:100%; max-width:480px; border:0`.
 * The provider's recommended "script" mode loads https://www.ipoguru.in/widget.js
 * (read on 2026-11-23), which builds the same URL with a leading
 * `id=<frame id>` parameter and then sizes the frame from
 * `{ ipoguru: "resize", id, height }` messages, accepted only when
 * `event.source` is that frame's window and `0 < height < 5000`. IPO STAT
 * implements that documented parent side itself instead of running the
 * provider's script on its own origin, so the credit in the widget footer is
 * never cropped by a fixed height.
 * Nothing here is guessed: if the provider changes the builder or loader,
 * re-read them and update this file rather than inventing parameters.
 *
 * The provider's response for that URL carries
 * `Content-Security-Policy: frame-ancestors *` (framing explicitly allowed)
 * and renders its own "Data by IPO Guru" credit, which must stay visible.
 * IPO STAT never fetches, parses or stores the widget's figures: the browser
 * loads the provider's page directly inside a sandboxed iframe.
 */

export const IPO_GURU_GMP_WIDGET_SRC = "https://www.ipoguru.in/widget/gmp";
export const IPO_GURU_GMP_WIDGET_TITLE = "IPO GMP today by IPO Guru";
export const IPO_GURU_HOME = "https://www.ipoguru.in";
export const IPO_GURU_DISCLAIMER_URL = "https://www.ipoguru.in/disclaimer";

export const IPO_GURU_TYPES = ["all", "mainboard", "sme"] as const;
export const IPO_GURU_ROWS = [5, 8, 12] as const;
export const IPO_GURU_THEMES = ["light", "dark"] as const;

export type IpoGuruType = (typeof IPO_GURU_TYPES)[number];
export type IpoGuruRows = (typeof IPO_GURU_ROWS)[number];
export type IpoGuruTheme = (typeof IPO_GURU_THEMES)[number];

export interface IpoGuruGmpOptions {
  type?: IpoGuruType;
  rows?: IpoGuruRows;
  theme?: IpoGuruTheme;
}

/** Frame ids are `[a-z0-9]`, like the loader's `"w" + base36` ids. */
export const IPO_GURU_FRAME_ID = /^[a-z0-9]{1,32}$/;
/** The loader's accepted height range (exclusive), in px. */
export const IPO_GURU_MAX_HEIGHT_PX = 5000;

export interface IpoGuruGmpEmbed {
  src: string;
  title: string;
  heightPx: number;
}

/** Builder row height for the GMP widget (`HEIGHTS.gmp` in the builder). */
const GMP_ROW_HEIGHT_PX = 92;
const FRAME_CHROME_PX = 130;

/**
 * Builds the embed exactly as the official builder's iframe mode does.
 * Options are checked against the builder's allowlists at runtime too, so an
 * untyped caller cannot inject arbitrary query parameters or hosts.
 */
export function buildIpoGuruGmpEmbed(options: IpoGuruGmpOptions = {}, frameId?: string): IpoGuruGmpEmbed {
  const type = options.type ?? "all";
  const rows = options.rows ?? 8;
  const theme = options.theme ?? "light";
  if (!IPO_GURU_TYPES.includes(type)) throw new RangeError(`Unsupported IPO Guru widget type: ${String(type)}`);
  if (!IPO_GURU_ROWS.includes(rows)) throw new RangeError(`Unsupported IPO Guru widget rows: ${String(rows)}`);
  if (!IPO_GURU_THEMES.includes(theme)) throw new RangeError(`Unsupported IPO Guru widget theme: ${String(theme)}`);

  if (frameId !== undefined && !IPO_GURU_FRAME_ID.test(frameId)) {
    throw new RangeError("IPO Guru frame id must match [a-z0-9]{1,32}");
  }

  // Same parameter order as the builder (type, rows, theme); the loader
  // puts its frame id first.
  const options_ = `type=${type}&rows=${rows}&theme=${theme}`;
  const query = frameId === undefined ? options_ : `id=${frameId}&${options_}`;
  return {
    src: `${IPO_GURU_GMP_WIDGET_SRC}?${query}`,
    title: IPO_GURU_GMP_WIDGET_TITLE,
    heightPx: FRAME_CHROME_PX + GMP_ROW_HEIGHT_PX * Math.min(rows, 5),
  };
}

/**
 * Validates a resize message the way the provider's loader does. Returns the
 * height in px, or null if the message is not a resize for this frame.
 */
export function readIpoGuruResize(data: unknown, frameId: string): number | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { ipoguru?: unknown; id?: unknown; height?: unknown };
  if (message.ipoguru !== "resize" || message.id !== frameId) return null;
  const height = typeof message.height === "number" ? Math.ceil(message.height) : Number.NaN;
  if (!Number.isFinite(height) || height <= 0 || height >= IPO_GURU_MAX_HEIGHT_PX) return null;
  return height;
}

/**
 * Release gate. A07 authorizes local development and testing only, so the
 * widget is ON by default only under `next dev`. Any other build (including
 * `next start`) shows a "turned off" notice unless the operator sets
 * `IPOSTAT_IPOGURU_WIDGET=enabled` for a local run. `disabled` always wins.
 * Enabling it in a deployed environment still needs owner release approval.
 */
export function isIpoGuruWidgetEnabled(env: Record<string, string | undefined>): boolean {
  const flag = env.IPOSTAT_IPOGURU_WIDGET;
  if (flag === "disabled") return false;
  if (flag === "enabled") return true;
  return env.NODE_ENV === "development";
}
