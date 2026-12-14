/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: project pages with their task links, shared by the task view (block "Pages", the picker) and the
// page header ("Work items"). Read from the page list endpoint, which returns view_props.

import { observable, runInAction } from "mobx";
import type { TPage } from "@plane/types";
import { ProjectPageService } from "@/services/page";
import { isWhiteboardPage } from "../whiteboard/logic";
import type { TPageLinkChange } from "./logic";
import { getLinkedIssueIds, setIssueLinked, withLinkedIssueIds } from "./logic";

export type TLinkablePage = TPage & { view_props?: unknown };

const pageService = new ProjectPageService();

class GpiPageLinksStore {
  /** Project id -> its pages (the whiteboard excluded). */
  pagesByProject = observable.map<string, TLinkablePage[]>({}, { deep: false });

  fetchPages = async (workspaceSlug: string, projectId: string): Promise<TLinkablePage[]> => {
    const pages = ((await pageService.fetchAll(workspaceSlug, projectId)) as TLinkablePage[]).filter(
      (page) => !!page?.id && !isWhiteboardPage(page)
    );
    runInAction(() => this.pagesByProject.set(projectId, pages));
    return pages;
  };

  getPages = (projectId: string): TLinkablePage[] | undefined => this.pagesByProject.get(projectId);

  getPagesForIssue = (projectId: string, issueId: string): TLinkablePage[] =>
    (this.pagesByProject.get(projectId) ?? []).filter((page) => getLinkedIssueIds(page, projectId).includes(issueId));

  getIssueIdsForPage = (projectId: string, pageId: string): string[] =>
    getLinkedIssueIds(
      this.pagesByProject.get(projectId)?.find((page) => page.id === pageId),
      projectId
    );

  /**
   * Links the task to pages / unlinks it. Each page is read again right before it is written, so links
   * made meanwhile by colleagues (to other tasks) are kept. Returns the ids of the pages that failed.
   */
  applyChanges = async (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    changes: TPageLinkChange[]
  ): Promise<string[]> => {
    // every change touches its own page, so they can run side by side
    const results = await Promise.all(
      changes.map(async ({ pageId, link }) => {
        try {
          const page = (await pageService.fetchById(workspaceSlug, projectId, pageId, false)) as TLinkablePage;
          const issueIds = setIssueLinked(getLinkedIssueIds(page, projectId), issueId, link);
          await pageService.update(workspaceSlug, projectId, pageId, {
            view_props: withLinkedIssueIds(page.view_props, pageId, projectId, issueIds),
          } as Partial<TPage>);
          return undefined;
        } catch {
          return pageId;
        }
      })
    );
    const failed = results.filter((pageId): pageId is string => !!pageId);
    try {
      await this.fetchPages(workspaceSlug, projectId);
    } catch {
      // the list is refreshed the next time a task or a page is opened
    }
    return failed;
  };
}

export const gpiPageLinksStore = new GpiPageLinksStore();
