/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: pure logic of the project whiteboard (no React, no Excalidraw), tested in logic.test.mts.
//
// A project's whiteboard is stored as a hidden Plane page (marked in view_props). Its Yjs document is
// synced by Plane's live server like any page, so the whiteboard needs no backend changes. The board
// keeps its data in its own Yjs maps, next to the page editor's fragments, which stay unused:
// - ELEMENTS_MAP: element id -> encoded element JSON
// - FILES_MAP: image file id -> encoded file record (the image itself is a Plane asset)

export const WHITEBOARD_VIEW_PROP = "gpi_whiteboard";
export const ELEMENTS_MAP = "gpi_whiteboard_elements";
export const FILES_MAP = "gpi_whiteboard_files";
export const AWARENESS_FIELD = "gpi_whiteboard";

/** Deleted elements are kept this long, so late editors can still see the deletion, then removed. */
export const PRUNE_DELETED_AFTER_MS = 24 * 60 * 60 * 1000;

type TPageLike = {
  id?: string | null;
  created_at?: string | Date | null;
  view_props?: unknown;
  archived_at?: string | null;
};

export const isWhiteboardPage = (page: TPageLike | null | undefined): boolean => {
  const viewProps = page?.view_props;
  return (
    typeof viewProps === "object" &&
    viewProps !== null &&
    (viewProps as Record<string, unknown>)[WHITEBOARD_VIEW_PROP] === true
  );
};

export const getWhiteboardViewProps = () => ({ full_width: true, [WHITEBOARD_VIEW_PROP]: true });

const getCreatedTime = (page: TPageLike): number => {
  const value = page.created_at ? new Date(page.created_at).getTime() : Number.NaN;
  return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value;
};

/**
 * The project's whiteboard among its pages: the oldest whiteboard page that is not archived.
 * If two members created one at the same moment, everyone still lands on the same (oldest) one.
 */
export const pickWhiteboardPage = <P extends TPageLike>(pages: readonly P[] | null | undefined): P | undefined => {
  let best: P | undefined;
  for (const page of pages ?? []) {
    if (!page?.id || page.archived_at || !isWhiteboardPage(page)) continue;
    const time = getCreatedTime(page);
    const bestTime = best ? getCreatedTime(best) : Number.POSITIVE_INFINITY;
    if (!best || time < bestTime || (time === bestTime && String(page.id) < String(best.id))) {
      best = page;
    }
  }
  return best;
};

// Plane's API rejects a page binary whose first bytes contain "<script", "data:", "javascript:" and the like
// (apps/api/plane/utils/content_validator.py). Text on the board ("Metadata: ...") would then make the board
// unsaveable, so ":" and "<" are swapped for control characters, which JSON.stringify never emits raw.
const COLON_SUBSTITUTE = "\u0001";
const LESS_THAN_SUBSTITUTE = "\u0002";

export const encodeRecord = (value: unknown): string =>
  JSON.stringify(value).replaceAll(":", COLON_SUBSTITUTE).replaceAll("<", LESS_THAN_SUBSTITUTE);

export const decodeRecord = <T = unknown>(raw: unknown): T | null => {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw.replaceAll(COLON_SUBSTITUTE, ":").replaceAll(LESS_THAN_SUBSTITUTE, "<")) as T;
  } catch {
    return null;
  }
};

/** What the sync needs to know about an element. */
export type TElementMeta = {
  id: string;
  version: number;
  versionNonce: number;
  isDeleted?: boolean;
  updated?: number;
};

export const toElementMeta = (element: TElementMeta): TElementMeta => ({
  id: element.id,
  version: element.version,
  versionNonce: element.versionNonce,
  isDeleted: element.isDeleted,
  updated: element.updated,
});

/**
 * Whether a local element must replace the shared one. Same rule as Excalidraw's reconcileElements: a higher
 * version wins, and on equal versions the lower versionNonce wins. Both sides apply it, so they converge.
 */
export const isLocalNewer = (local: TElementMeta, shared: TElementMeta | undefined): boolean => {
  if (!shared) return true;
  if (local.version !== shared.version) return local.version > shared.version;
  return local.versionNonce < shared.versionNonce;
};

/**
 * Local elements that are newer than what is shared. A deleted element that is not shared is skipped: it was
 * either never shared or already pruned (see getElementIdsToPrune), and sending it would bring it back.
 */
export const getElementsToPush = <E extends TElementMeta>(
  localElements: readonly E[],
  shared: ReadonlyMap<string, TElementMeta>
): E[] =>
  localElements.filter((element) => {
    const sharedElement = shared.get(element.id);
    if (!sharedElement && element.isDeleted) return false;
    return isLocalNewer(element, sharedElement);
  });

/** Shared elements deleted long enough ago to drop from the document for good. */
export const getElementIdsToPrune = (shared: ReadonlyMap<string, TElementMeta>, now: number): string[] => {
  const ids: string[] = [];
  for (const [id, meta] of shared) {
    if (meta.isDeleted && typeof meta.updated === "number" && now - meta.updated > PRUNE_DELETED_AFTER_MS) {
      ids.push(id);
    }
  }
  return ids;
};

/** An image on the board: the Plane asset that holds it. */
export type TFileRecord = {
  assetId: string;
  mimeType: string;
  created: number;
};

export const isFileRecord = (value: unknown): value is TFileRecord =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as TFileRecord).assetId === "string" &&
  typeof (value as TFileRecord).mimeType === "string";

/** Excalidraw's language code for a Plane locale. */
export const getWhiteboardLangCode = (locale: string | undefined): string => {
  const map: Record<string, string> = {
    ru: "ru-RU",
    ua: "uk-UA",
    de: "de-DE",
    fr: "fr-FR",
    es: "es-ES",
    it: "it-IT",
    "pt-BR": "pt-BR",
    pl: "pl-PL",
    cs: "cs-CZ",
    sk: "sk-SK",
    nl: "nl-NL",
    ro: "ro-RO",
    bg: "bg-BG",
    "tr-TR": "tr-TR",
    ja: "ja-JP",
    ko: "ko-KR",
    "zh-CN": "zh-CN",
    "zh-TW": "zh-TW",
    "vi-VN": "vi-VN",
    id: "id-ID",
  };
  return (locale && map[locale]) || "en";
};

/** Collaborator colour for a user, stable across sessions. */
export const getCollaboratorColor = (userId: string): { background: string; stroke: string } => {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  const hue = Math.abs(hash) % 360;
  return { background: `hsl(${hue}, 80%, 85%)`, stroke: `hsl(${hue}, 70%, 40%)` };
};

/** Board theme as the user picks it in the board menu. */
export type TThemeChoice = "light" | "dark" | "system";

// Personal view settings of the board, kept in the browser (they are not shared with other users).
export const THEME_STORAGE_KEY = "gpi.whiteboard.theme";
export const GRID_STORAGE_KEY = "gpi.whiteboard.grid";

export const parseThemeChoice = (value: unknown): TThemeChoice | null =>
  value === "light" || value === "dark" || value === "system" ? value : null;

/** The theme the board shows: the user's choice, or Plane's theme until they make one. */
export const resolveWhiteboardTheme = (
  choice: TThemeChoice | null,
  planeTheme: string | undefined,
  systemIsDark: boolean
): "light" | "dark" => {
  const effective: TThemeChoice = choice ?? (planeTheme?.includes("dark") ? "dark" : "light");
  if (effective === "system") return systemIsDark ? "dark" : "light";
  return effective;
};

// Sticky notes: a filled square shape; its text is typed right after it is placed (Excalidraw binds it to the shape).
export const STICKY_SIZE = 200;
export const STICKY_COLOR = "#ffec99";

/** Shortcut N places a sticky note. By key position, so it works with the Russian layout too ("т"). */
export const isStickyShortcut = (event: {
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
}): boolean =>
  event.code === "KeyN" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.repeat;

/** Top-left corner of a sticky note centred on a scene point. */
export const getStickyOrigin = (center: { x: number; y: number }): { x: number; y: number } => ({
  x: Math.round(center.x - STICKY_SIZE / 2),
  y: Math.round(center.y - STICKY_SIZE / 2),
});
