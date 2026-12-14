/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: unit tests for whiteboard/logic.ts. Run: node --test apps/web/components/gpi/whiteboard/logic.test.mts

import assert from "node:assert/strict";
import { describe, it } from "node:test";
// Node runs this file directly, so it imports logic.ts with its extension.
// @ts-ignore TS5097: allowImportingTsExtensions is off for the app build
import * as logic from "./logic.ts";

const {
  decodeRecord,
  encodeRecord,
  getElementIdsToPrune,
  getElementsToPush,
  getWhiteboardLangCode,
  getWhiteboardViewProps,
  isFileRecord,
  isLocalNewer,
  isWhiteboardPage,
  pickWhiteboardPage,
  PRUNE_DELETED_AFTER_MS,
} = logic;

const el = (id: string, version: number, versionNonce: number) => ({ id, version, versionNonce });

describe("isWhiteboardPage", () => {
  it("recognises the marker set at creation", () => {
    assert.equal(isWhiteboardPage({ view_props: getWhiteboardViewProps() }), true);
  });
  it("ignores ordinary pages", () => {
    assert.equal(isWhiteboardPage({ view_props: { full_width: true } }), false);
    assert.equal(isWhiteboardPage({ view_props: null }), false);
    assert.equal(isWhiteboardPage({}), false);
    assert.equal(isWhiteboardPage(undefined), false);
    assert.equal(isWhiteboardPage({ view_props: { gpi_whiteboard: "true" } }), false);
  });
});

describe("pickWhiteboardPage", () => {
  const board = (id: string, created_at: string, extra: object = {}) => ({
    id,
    created_at,
    view_props: getWhiteboardViewProps(),
    ...extra,
  });

  it("returns undefined when there is no whiteboard", () => {
    assert.equal(pickWhiteboardPage([]), undefined);
    assert.equal(pickWhiteboardPage(undefined), undefined);
    assert.equal(pickWhiteboardPage([{ id: "p", created_at: "2026-01-01", view_props: {} }]), undefined);
  });
  it("picks the oldest whiteboard, so concurrent creators agree", () => {
    const pages = [board("b", "2026-12-14T10:00:01Z"), board("a", "2026-12-14T10:00:00Z"), { id: "x", view_props: {} }];
    assert.equal(pickWhiteboardPage(pages)?.id, "a");
    assert.equal(pickWhiteboardPage([pages[2], pages[1], pages[0]])?.id, "a");
  });
  it("breaks ties by id", () => {
    const pages = [board("b", "2026-12-14T10:00:00Z"), board("a", "2026-12-14T10:00:00Z")];
    assert.equal(pickWhiteboardPage(pages)?.id, "a");
  });
  it("skips archived whiteboards", () => {
    const pages = [board("a", "2026-01-01", { archived_at: "2026-02-01" }), board("b", "2026-03-01")];
    assert.equal(pickWhiteboardPage(pages)?.id, "b");
  });
});

describe("encodeRecord / decodeRecord", () => {
  it("round-trips any JSON value", () => {
    const value = {
      id: "x",
      text: "Metadata: <script>alert(1)</script> data:image javascript: ::<<",
      n: 1.5,
      a: [1, "b"],
    };
    assert.deepEqual(decodeRecord(encodeRecord(value)), value);
  });
  it("leaves nothing Plane's binary validator rejects", () => {
    const encoded = encodeRecord({ text: "<html><!doctype><iframe> data: javascript:" }).toLowerCase();
    for (const pattern of ["<html", "<!doctype", "<script", "javascript:", "data:", "<iframe"]) {
      assert.equal(encoded.includes(pattern), false, pattern);
    }
  });
  it("keeps control characters typed by users", () => {
    const value = { text: "a\u0001b\u0002c" };
    assert.deepEqual(decodeRecord(encodeRecord(value)), value);
  });
  it("returns null for garbage", () => {
    assert.equal(decodeRecord("{not json"), null);
    assert.equal(decodeRecord(42), null);
    assert.equal(decodeRecord(undefined), null);
  });
});

describe("isLocalNewer / getElementsToPush", () => {
  it("pushes elements that are not shared yet", () => {
    assert.equal(isLocalNewer(el("a", 1, 5), undefined), true);
  });
  it("a higher version wins", () => {
    assert.equal(isLocalNewer(el("a", 3, 9), el("a", 2, 1)), true);
    assert.equal(isLocalNewer(el("a", 2, 1), el("a", 3, 9)), false);
  });
  it("on equal versions the lower nonce wins, the same way on both sides", () => {
    const mine = el("a", 4, 10);
    const theirs = el("a", 4, 20);
    assert.equal(isLocalNewer(mine, theirs), true);
    assert.equal(isLocalNewer(theirs, mine), false);
    assert.equal(isLocalNewer(mine, mine), false);
  });
  it("selects only what changed", () => {
    const shared = new Map([
      ["a", el("a", 1, 1)],
      ["b", el("b", 5, 1)],
    ]);
    const local = [el("a", 2, 7), el("b", 5, 1), el("c", 1, 3)];
    assert.deepEqual(
      getElementsToPush(local, shared).map((e) => e.id),
      ["a", "c"]
    );
  });
  it("sends deletions of shared elements but never revives pruned ones", () => {
    const shared = new Map([["a", el("a", 1, 1)]]);
    const local = [
      { ...el("a", 2, 1), isDeleted: true },
      { ...el("pruned", 9, 1), isDeleted: true },
    ];
    assert.deepEqual(
      getElementsToPush(local, shared).map((e) => e.id),
      ["a"]
    );
  });
});

describe("getElementIdsToPrune", () => {
  it("drops only elements deleted long ago", () => {
    const now = Date.UTC(2026, 11, 14);
    const shared = new Map([
      ["old", { id: "old", version: 3, versionNonce: 1, isDeleted: true, updated: now - PRUNE_DELETED_AFTER_MS - 1 }],
      ["recent", { id: "recent", version: 3, versionNonce: 1, isDeleted: true, updated: now - 1000 }],
      ["alive", { id: "alive", version: 3, versionNonce: 1, isDeleted: false, updated: 0 }],
      ["no-date", { id: "no-date", version: 3, versionNonce: 1, isDeleted: true }],
    ]);
    assert.deepEqual(getElementIdsToPrune(shared, now), ["old"]);
  });
});

describe("isFileRecord", () => {
  it("accepts records written by the board", () => {
    assert.equal(isFileRecord({ assetId: "x", mimeType: "image/png", created: 1 }), true);
  });
  it("rejects anything else", () => {
    assert.equal(isFileRecord(null), false);
    assert.equal(isFileRecord({ assetId: 1, mimeType: "image/png" }), false);
    assert.equal(isFileRecord("x"), false);
  });
});

describe("getWhiteboardLangCode", () => {
  it("maps Plane locales to Excalidraw ones", () => {
    assert.equal(getWhiteboardLangCode("ru"), "ru-RU");
    assert.equal(getWhiteboardLangCode("ua"), "uk-UA");
    assert.equal(getWhiteboardLangCode("en"), "en");
    assert.equal(getWhiteboardLangCode(undefined), "en");
    assert.equal(getWhiteboardLangCode("xx"), "en");
  });
});

describe("board theme", () => {
  const { parseThemeChoice, resolveWhiteboardTheme } = logic;

  it("accepts only known choices from storage", () => {
    assert.equal(parseThemeChoice("dark"), "dark");
    assert.equal(parseThemeChoice("system"), "system");
    assert.equal(parseThemeChoice("blue"), null);
    assert.equal(parseThemeChoice(null), null);
  });
  it("follows Plane's theme until the user chooses", () => {
    assert.equal(resolveWhiteboardTheme(null, "dark", false), "dark");
    assert.equal(resolveWhiteboardTheme(null, "dark-contrast", false), "dark");
    assert.equal(resolveWhiteboardTheme(null, "light", true), "light");
    assert.equal(resolveWhiteboardTheme(null, undefined, true), "light");
  });
  it("applies the user's choice, system following the OS", () => {
    assert.equal(resolveWhiteboardTheme("light", "dark", true), "light");
    assert.equal(resolveWhiteboardTheme("dark", "light", false), "dark");
    assert.equal(resolveWhiteboardTheme("system", "light", true), "dark");
    assert.equal(resolveWhiteboardTheme("system", "dark", false), "light");
  });
});

const key = (overrides: object = {}) => ({
  code: "KeyN",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  ...overrides,
});

describe("sticky notes", () => {
  const { getStickyOrigin, isStickyShortcut, STICKY_SIZE } = logic;

  it("N places a sticky, in any keyboard layout", () => {
    assert.equal(isStickyShortcut(key()), true);
  });
  it("ignores N with modifiers, held keys and other keys", () => {
    assert.equal(isStickyShortcut(key({ ctrlKey: true })), false);
    assert.equal(isStickyShortcut(key({ metaKey: true })), false);
    assert.equal(isStickyShortcut(key({ altKey: true })), false);
    assert.equal(isStickyShortcut(key({ shiftKey: true })), false);
    assert.equal(isStickyShortcut(key({ repeat: true })), false);
    assert.equal(isStickyShortcut(key({ code: "KeyM" })), false);
  });
  it("centres the sticky on the given point", () => {
    assert.deepEqual(getStickyOrigin({ x: 500, y: 300 }), { x: 500 - STICKY_SIZE / 2, y: 300 - STICKY_SIZE / 2 });
    assert.deepEqual(getStickyOrigin({ x: 0.4, y: -0.6 }), { x: -100, y: -101 });
  });
});
