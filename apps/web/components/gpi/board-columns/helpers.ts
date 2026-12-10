/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: helpers for managing board columns (project states) right from the kanban board.

import { IssueService } from "@/services/issue";

export {
  DONE_GROUP,
  DONE_GROUPS,
  OPEN_GROUP,
  getColumnErrorKey,
  getSequenceForMove,
  isDoneState,
  pickColumnColor,
} from "../logic";

/** Drag payload type of a board column; issue drop targets ignore it. */
export const GPI_COLUMN_DRAG_TYPE = "GPI_BOARD_COLUMN";

export const isColumnDragData = (data: Record<string | symbol, unknown> | undefined): boolean =>
  data?.type === GPI_COLUMN_DRAG_TYPE;

type TIssueListPage = {
  results?: { id: string }[];
  next_cursor?: string;
  next_page_results?: boolean;
};

const issueService = new IssueService();

/** Ids of every task in a column, read from the server (the board itself only holds loaded pages). */
export const fetchColumnIssueIds = async (
  workspaceSlug: string,
  projectId: string,
  stateId: string
): Promise<string[]> => {
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 100; page++) {
    // pages follow a cursor, so they are read one after another
    // oxlint-disable-next-line no-await-in-loop
    const response = (await issueService.getIssuesWithParams(workspaceSlug, projectId, {
      state: stateId,
      per_page: 1000,
      ...(cursor ? { cursor } : {}),
    })) as TIssueListPage;
    (response?.results ?? []).forEach((issue) => ids.push(issue.id));
    if (!response?.next_page_results || !response.next_cursor) break;
    cursor = response.next_cursor;
  }
  return ids;
};

/** Moves tasks to another column one by one (keeps each task's activity history). */
export const moveIssuesToState = async (
  workspaceSlug: string,
  projectId: string,
  issueIds: string[],
  targetStateId: string,
  onProgress?: (done: number) => void
): Promise<void> => {
  const concurrency = 4;
  let done = 0;
  for (let i = 0; i < issueIds.length; i += concurrency) {
    const batch = issueIds.slice(i, i + concurrency);
    // a few requests at a time, so a big column does not flood the API
    // oxlint-disable-next-line no-await-in-loop
    await Promise.all(
      batch.map((issueId) => issueService.patchIssue(workspaceSlug, projectId, issueId, { state_id: targetStateId }))
    );
    done += batch.length;
    onProgress?.(done);
  }
};
