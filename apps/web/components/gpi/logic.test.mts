/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: unit tests for logic.ts. Run: node --test apps/web/components/gpi/logic.test.mts

import assert from "node:assert/strict";
import { describe, it } from "node:test";
// Node runs this file directly, so it imports logic.ts with its extension.
// @ts-ignore TS5097: allowImportingTsExtensions is off for the app build
import * as logic from "./logic.ts";
import type { TStateGroups } from "@plane/types";

const {
  computeProjectStatistics,
  getColumnErrorKey,
  getSequenceForMove,
  isDoneState,
  pickColumnColor,
  toLocalDateKey,
} = logic;
type TStatsIssue = logic.TStatsIssue;

const col = (id: string, sequence: number, group: TStateGroups = "unstarted", color = "#000000") => ({
  id,
  name: id.toUpperCase(),
  sequence,
  group,
  color,
});

describe("isDoneState", () => {
  it("treats completed and cancelled columns as done", () => {
    assert.equal(isDoneState({ group: "completed" }), true);
    assert.equal(isDoneState({ group: "cancelled" }), true);
    assert.equal(isDoneState({ group: "started" }), false);
    assert.equal(isDoneState(undefined), false);
  });
});

describe("getSequenceForMove", () => {
  const board = [col("a", 1000), col("b", 2000), col("c", 3000), col("d", 4000)];

  it("moving right places the column after the target", () => {
    // a onto c -> b, c, a, d
    assert.equal(getSequenceForMove(board, "a", "c"), 3500);
  });

  it("moving left places the column before the target", () => {
    // d onto b -> a, d, b, c
    assert.equal(getSequenceForMove(board, "d", "b"), 1500);
  });

  it("handles the board edges", () => {
    assert.equal(getSequenceForMove(board, "b", "d"), 4000 + 15000); // to the end
    assert.equal(getSequenceForMove(board, "c", "a"), 500); // to the start
  });

  it("ignores no-op and unknown moves", () => {
    assert.equal(getSequenceForMove(board, "a", "a"), undefined);
    assert.equal(getSequenceForMove(board, "x", "a"), undefined);
  });

  it("produces the expected order after the move", () => {
    const sequence = getSequenceForMove(board, "a", "c")!;
    const order = board
      .map((c) => (c.id === "a" ? Object.assign({}, c, { sequence }) : c))
      // oxlint-disable-next-line unicorn/no-array-sort -- sorts the fresh array from map()
      .sort((x, y) => x.sequence - y.sequence)
      .map((c) => c.id)
      .join("");
    assert.equal(order, "bcad");
  });
});

describe("pickColumnColor", () => {
  it("picks a color not used yet", () => {
    assert.equal(pickColumnColor([]), "#60646C");
    assert.equal(pickColumnColor([{ color: "#60646c" }]), "#3B82F6");
  });
});

describe("getColumnErrorKey", () => {
  it("detects duplicate names from both error shapes", () => {
    assert.equal(
      getColumnErrorKey({ data: { name: "The state name is already taken" } }),
      "gpi.board.error_name_taken"
    );
    assert.equal(getColumnErrorKey({ name: ["The state name is already taken"] }), "gpi.board.error_name_taken");
    assert.equal(getColumnErrorKey({ status: 500 }), "gpi.board.error_generic");
    assert.equal(getColumnErrorKey(undefined), "gpi.board.error_generic");
  });
});

describe("toLocalDateKey", () => {
  it("formats a local date", () => {
    assert.equal(toLocalDateKey(new Date(2026, 0, 5)), "2026-01-05");
  });
});

describe("computeProjectStatistics", () => {
  const states = [col("new", 1), col("work", 2, "started"), col("done", 3, "completed"), col("closed", 4, "completed")];
  const issue = (id: string, state_id: string, assignee_ids: string[] | null, target_date: string | null) =>
    ({ id, name: id, sequence_id: 1, state_id, assignee_ids, target_date }) satisfies TStatsIssue;
  const today = "2026-12-10";

  const stats = computeProjectStatistics(
    [
      issue("1", "new", ["ann"], "2026-12-01"), // overdue 9 days
      issue("2", "work", ["ann", "bob"], "2026-12-09"), // overdue 1 day, two assignees
      issue("3", "work", ["bob"], "2026-12-10"), // due today: not overdue
      issue("4", "done", ["bob"], "2026-11-01"), // done: never overdue
      issue("5", "closed", null, null), // done, unassigned
      issue("6", "new", [], "2026-12-20"), // unassigned, future
    ],
    states,
    today
  );

  it("counts totals", () => {
    assert.deepEqual(
      { total: stats.total, done: stats.done, open: stats.open, overdue: stats.overdue },
      { total: 6, done: 2, open: 4, overdue: 2 }
    );
  });

  it("counts tasks per column in board order", () => {
    assert.deepEqual(
      stats.byColumn.map((c) => [c.state.id, c.count]),
      [
        ["new", 2],
        ["work", 2],
        ["done", 1],
        ["closed", 1],
      ]
    );
  });

  it("counts tasks per member, busiest first, unassigned last", () => {
    assert.deepEqual(stats.byMember, [
      // same open count: more tasks in total goes first
      { memberId: "bob", total: 3, open: 2, done: 1, overdue: 1 },
      { memberId: "ann", total: 2, open: 2, done: 0, overdue: 2 },
      { memberId: null, total: 2, open: 1, done: 1, overdue: 0 },
    ]);
  });

  it("lists overdue tasks, most overdue first", () => {
    assert.deepEqual(
      stats.overdueIssues.map((i) => [i.id, i.daysOverdue]),
      [
        ["1", 9],
        ["2", 1],
      ]
    );
  });

  it("handles a project without tasks", () => {
    const empty = computeProjectStatistics([], states, today);
    assert.equal(empty.total, 0);
    assert.equal(empty.byMember.length, 0);
    assert.equal(
      empty.byColumn.every((c) => c.count === 0),
      true
    );
  });
});
