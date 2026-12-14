/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: pages linked to tasks. A page keeps the ids of its tasks in its view_props (the web app does not
// use that field for pages), so no backend change is needed. The record also names the page and the
// project: a duplicated page (copied with its view_props) or a page moved to another project does not
// inherit the links.
// No runtime imports on purpose: tested with `node --test` (see logic.test.mts).

export const PAGE_LINKS_VIEW_PROP = "gpi_task_links";

type TPageLike = { id?: string | null; view_props?: unknown };

export type TPageLinkChange = { pageId: string; link: boolean };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Ids of the tasks the page is linked to. */
export const getLinkedIssueIds = (page: TPageLike | null | undefined, projectId: string): string[] => {
  if (!page?.id || !isRecord(page.view_props)) return [];
  const links = page.view_props[PAGE_LINKS_VIEW_PROP];
  if (!isRecord(links) || links.page !== page.id || links.project !== projectId || !Array.isArray(links.issues))
    return [];
  const ids = links.issues.filter((id): id is string => typeof id === "string" && id !== "");
  return [...new Set(ids)];
};

/** The page's view_props with its task ids replaced; every other key is kept. */
export const withLinkedIssueIds = (
  viewProps: unknown,
  pageId: string,
  projectId: string,
  issueIds: string[]
): Record<string, unknown> => {
  const next: Record<string, unknown> = isRecord(viewProps) ? { ...viewProps } : {};
  const ids = [...new Set(issueIds)];
  if (ids.length === 0) delete next[PAGE_LINKS_VIEW_PROP];
  else next[PAGE_LINKS_VIEW_PROP] = { page: pageId, project: projectId, issues: ids };
  return next;
};

/** Adds or removes one task, keeping the order of the others. */
export const setIssueLinked = (issueIds: string[], issueId: string, linked: boolean): string[] => {
  if (!linked) return issueIds.filter((id) => id !== issueId);
  return issueIds.includes(issueId) ? issueIds : [...issueIds, issueId];
};

/** Ids of the pages linked to the task, in the order of `pages`. */
export const getPageIdsLinkedToIssue = (pages: TPageLike[], projectId: string, issueId: string): string[] =>
  pages
    .filter((page) => getLinkedIssueIds(page, projectId).includes(issueId))
    .map((page) => page.id)
    .filter((id): id is string => !!id);

/**
 * Pages to change so that, among `pages`, the task is linked to exactly `selectedPageIds`.
 * Pages missing from `pages` (e.g. archived ones the picker does not offer) are left alone.
 */
export const getPageLinkChanges = (
  pages: TPageLike[],
  projectId: string,
  issueId: string,
  selectedPageIds: string[]
): TPageLinkChange[] => {
  const linked = new Set(getPageIdsLinkedToIssue(pages, projectId, issueId));
  const selected = new Set(selectedPageIds);
  const changes: TPageLinkChange[] = [];
  for (const page of pages) {
    if (!page.id) continue;
    const isLinked = linked.has(page.id);
    const isSelected = selected.has(page.id);
    if (isLinked !== isSelected) changes.push({ pageId: page.id, link: isSelected });
  }
  return changes;
};
