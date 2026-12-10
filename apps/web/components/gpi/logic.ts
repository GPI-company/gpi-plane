/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: pure logic for board columns and project statistics.
// No runtime imports on purpose: tested with `node --test` (see logic.test.mts).

import type { IState, TStateGroups } from "@plane/types";

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

/** Groups whose tasks count as finished ("Tasks here are done"). */
export const DONE_GROUPS: TStateGroups[] = ["completed", "cancelled"];
/** Group given to a column when it is created from the board or unmarked as done. */
export const OPEN_GROUP: TStateGroups = "unstarted";
/** Group given to a column when it is marked as done. */
export const DONE_GROUP: TStateGroups = "completed";

export const isDoneState = (state: Pick<IState, "group"> | undefined): boolean =>
  !!state && DONE_GROUPS.includes(state.group);

type TSequenced = Pick<IState, "id" | "sequence">;

/**
 * Sequence for a column dropped onto `targetId`. Moving right puts it after the target, moving left before it.
 * `states` must be sorted by sequence (board order).
 */
export const getSequenceForMove = (states: TSequenced[], movingId: string, targetId: string): number | undefined => {
  const fromIndex = states.findIndex((state) => state.id === movingId);
  const targetIndex = states.findIndex((state) => state.id === targetId);
  if (fromIndex === -1 || targetIndex === -1 || fromIndex === targetIndex) return;

  const others = states.filter((state) => state.id !== movingId);
  const targetPos = others.findIndex((state) => state.id === targetId);
  const insertAt = fromIndex < targetIndex ? targetPos + 1 : targetPos;

  const prev = others[insertAt - 1];
  const next = others[insertAt];
  if (prev && next) return (prev.sequence + next.sequence) / 2;
  if (prev) return prev.sequence + 15000;
  if (next) return next.sequence / 2;
  return;
};

const COLUMN_COLORS = ["#60646C", "#3B82F6", "#F59E0B", "#10B981", "#8B5CF6", "#EF4444", "#06B6D4", "#EC4899"];

export const pickColumnColor = (existing: Pick<IState, "color">[] | undefined): string => {
  const used = new Set((existing ?? []).map((state) => state.color?.toUpperCase()));
  return COLUMN_COLORS.find((color) => !used.has(color.toUpperCase())) ?? COLUMN_COLORS[0];
};

/** Error message key for a failed column create / rename. */
export const getColumnErrorKey = (error: unknown): string => {
  // createState rejects with the axios response, patchState with its data.
  const err = error as { name?: unknown; data?: { name?: unknown } } | undefined;
  const name = err?.data?.name ?? err?.name;
  const text = Array.isArray(name) ? name.join(" ") : typeof name === "string" ? name : "";
  return text.toLowerCase().includes("already") ? "gpi.board.error_name_taken" : "gpi.board.error_generic";
};

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export type TStatsIssue = {
  id: string;
  name: string;
  sequence_id: number;
  state_id: string | null;
  assignee_ids: string[] | null;
  target_date: string | null;
};

type TStatsState = Pick<IState, "id" | "name" | "color" | "group">;

export type TColumnStat<S extends TStatsState = TStatsState> = { state: S; count: number };

export type TMemberStat = {
  /** null = tasks without an assignee */
  memberId: string | null;
  total: number;
  open: number;
  done: number;
  overdue: number;
};

export type TOverdueIssue = TStatsIssue & { daysOverdue: number };

export type TProjectStatistics<S extends TStatsState = TStatsState> = {
  total: number;
  done: number;
  open: number;
  overdue: number;
  byColumn: TColumnStat<S>[];
  byMember: TMemberStat[];
  overdueIssues: TOverdueIssue[];
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD, comparable with the API's target_date. */
export const toLocalDateKey = (date: Date): string => {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const daysBetween = (fromKey: string, toKey: string): number => {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
};

/**
 * @param states project columns in board order
 * @param today local date key; a task is overdue when its due date is before today and it is not done
 */
export const computeProjectStatistics = <S extends TStatsState>(
  issues: TStatsIssue[],
  states: S[],
  today: string
): TProjectStatistics<S> => {
  const stateById = new Map(states.map((state) => [state.id, state]));
  const columnCounts = new Map<string, number>();
  const members = new Map<string | null, TMemberStat>();
  const overdueIssues: TOverdueIssue[] = [];
  let done = 0;

  const memberStat = (memberId: string | null): TMemberStat => {
    let stat = members.get(memberId);
    if (!stat) {
      stat = { memberId, total: 0, open: 0, done: 0, overdue: 0 };
      members.set(memberId, stat);
    }
    return stat;
  };

  for (const issue of issues) {
    const state = issue.state_id ? stateById.get(issue.state_id) : undefined;
    const isDone = isDoneState(state);
    const target = issue.target_date ? issue.target_date.slice(0, 10) : null;
    const isOverdue = !isDone && !!target && target < today;

    if (issue.state_id) columnCounts.set(issue.state_id, (columnCounts.get(issue.state_id) ?? 0) + 1);
    if (isDone) done++;
    if (isOverdue && target) overdueIssues.push({ ...issue, daysOverdue: daysBetween(target, today) });

    const assignees = issue.assignee_ids?.length ? issue.assignee_ids : [null];
    for (const memberId of assignees) {
      const stat = memberStat(memberId);
      stat.total++;
      if (isDone) stat.done++;
      else stat.open++;
      if (isOverdue) stat.overdue++;
    }
  }

  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
  const byMember = [...members.values()].sort((a, b) => {
    // unassigned last, then by workload
    if (a.memberId === null) return 1;
    if (b.memberId === null) return -1;
    return b.open - a.open || b.total - a.total;
  });

  return {
    total: issues.length,
    done,
    open: issues.length - done,
    overdue: overdueIssues.length,
    byColumn: states.map((state) => ({ state, count: columnCounts.get(state.id) ?? 0 })),
    byMember,
    // oxlint-disable-next-line unicorn/no-array-sort -- local array
    overdueIssues: overdueIssues.sort((a, b) => b.daysOverdue - a.daysOverdue),
  };
};
