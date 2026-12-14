/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: unit tests for page-links/logic.ts. Run: node --test apps/web/components/gpi/page-links/logic.test.mts

import assert from "node:assert/strict";
import { describe, it } from "node:test";
// Node runs this file directly, so it imports logic.ts with its extension.
// @ts-ignore TS5097: allowImportingTsExtensions is off for the app build
import * as logic from "./logic.ts";

const {
  PAGE_LINKS_VIEW_PROP,
  getLinkedIssueIds,
  getPageIdsLinkedToIssue,
  getPageLinkChanges,
  setIssueLinked,
  withLinkedIssueIds,
} = logic;

const page = (id: string, issues: unknown, project = "p1", pageId = id) => ({
  id,
  view_props: { full_width: true, [PAGE_LINKS_VIEW_PROP]: { page: pageId, project, issues } },
});

describe("getLinkedIssueIds", () => {
  it("reads the task ids of the page", () => {
    assert.deepEqual(getLinkedIssueIds(page("a", ["t1", "t2"]), "p1"), ["t1", "t2"]);
  });

  it("drops duplicates and values that are not ids", () => {
    assert.deepEqual(getLinkedIssueIds(page("a", ["t1", "", 5, null, "t1", "t2"]), "p1"), ["t1", "t2"]);
  });

  it("ignores links copied from another page (a duplicated page)", () => {
    assert.deepEqual(getLinkedIssueIds(page("copy", ["t1"], "p1", "original"), "p1"), []);
  });

  it("ignores links made in another project (a moved page)", () => {
    assert.deepEqual(getLinkedIssueIds(page("a", ["t1"], "p2"), "p1"), []);
  });

  it("returns nothing for pages without links or with broken data", () => {
    assert.deepEqual(getLinkedIssueIds({ id: "a" }, "p1"), []);
    assert.deepEqual(getLinkedIssueIds({ id: "a", view_props: null }, "p1"), []);
    assert.deepEqual(getLinkedIssueIds({ id: "a", view_props: { [PAGE_LINKS_VIEW_PROP]: "t1" } }, "p1"), []);
    assert.deepEqual(getLinkedIssueIds(page("a", "t1"), "p1"), []);
    assert.deepEqual(getLinkedIssueIds(undefined, "p1"), []);
  });
});

describe("withLinkedIssueIds", () => {
  it("keeps the other view props", () => {
    const next = withLinkedIssueIds({ full_width: true, gpi_whiteboard: false }, "a", "p1", ["t1"]);
    assert.deepEqual(next, {
      full_width: true,
      gpi_whiteboard: false,
      [PAGE_LINKS_VIEW_PROP]: { page: "a", project: "p1", issues: ["t1"] },
    });
  });

  it("removes the record when no tasks are left", () => {
    assert.deepEqual(withLinkedIssueIds(page("a", ["t1"]).view_props, "a", "p1", []), { full_width: true });
  });

  it("starts from scratch when view props are missing", () => {
    assert.deepEqual(withLinkedIssueIds(undefined, "a", "p1", ["t1", "t1"]), {
      [PAGE_LINKS_VIEW_PROP]: { page: "a", project: "p1", issues: ["t1"] },
    });
  });

  it("round-trips with getLinkedIssueIds", () => {
    const viewProps = withLinkedIssueIds({}, "a", "p1", ["t1", "t2"]);
    assert.deepEqual(getLinkedIssueIds({ id: "a", view_props: viewProps }, "p1"), ["t1", "t2"]);
  });
});

describe("setIssueLinked", () => {
  it("adds a task once", () => {
    assert.deepEqual(setIssueLinked(["t1"], "t2", true), ["t1", "t2"]);
    assert.deepEqual(setIssueLinked(["t1", "t2"], "t2", true), ["t1", "t2"]);
  });

  it("removes a task", () => {
    assert.deepEqual(setIssueLinked(["t1", "t2", "t3"], "t2", false), ["t1", "t3"]);
    assert.deepEqual(setIssueLinked(["t1"], "t2", false), ["t1"]);
  });
});

describe("getPageIdsLinkedToIssue", () => {
  it("finds the pages of a task", () => {
    const pages = [page("a", ["t1"]), page("b", ["t2"]), page("c", ["t1", "t2"]), { id: "d" }];
    assert.deepEqual(getPageIdsLinkedToIssue(pages, "p1", "t1"), ["a", "c"]);
    assert.deepEqual(getPageIdsLinkedToIssue(pages, "p1", "t3"), []);
  });
});

describe("getPageLinkChanges", () => {
  const pages = [page("a", ["t1"]), page("b", []), page("c", ["t1", "t2"])];

  it("links new pages and unlinks cleared ones", () => {
    assert.deepEqual(getPageLinkChanges(pages, "p1", "t1", ["a", "b"]), [
      { pageId: "b", link: true },
      { pageId: "c", link: false },
    ]);
  });

  it("changes nothing when the selection is the same", () => {
    assert.deepEqual(getPageLinkChanges(pages, "p1", "t1", ["c", "a"]), []);
  });

  it("leaves pages the picker did not offer alone", () => {
    // page "c" is archived and not offered: it stays linked
    assert.deepEqual(getPageLinkChanges(pages.slice(0, 2), "p1", "t1", []), [{ pageId: "a", link: false }]);
  });
});
