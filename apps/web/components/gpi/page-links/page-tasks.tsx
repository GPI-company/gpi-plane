/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: page header button listing the tasks the page is linked to. Shown only when there are such tasks.
// Tasks open in a new tab.

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Menu, MenuContent, MenuLinkItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { Button as ButtonElement } from "@makeplane/propel/elements/button";
import { ChevronDownOutline, WorkItemsOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { TIssue } from "@plane/types";
import { generateWorkItemLink } from "@plane/utils";
import { IssueIdentifier } from "@/components/issues/issue-detail/issue-identifier";
import { useProject } from "@/hooks/store/use-project";
import { IssueService } from "@/services/issue";
import { gpiPageLinksStore } from "./store";

const issueService = new IssueService();

type Props = {
  workspaceSlug: string;
  projectId: string;
  pageId: string;
};

export const GpiPageTasksControl = observer(function GpiPageTasksControl(props: Props) {
  const { workspaceSlug, projectId, pageId } = props;
  const { t } = useTranslation();
  const { getProjectById } = useProject();
  const [issues, setIssues] = useState<TIssue[]>([]);

  useEffect(() => {
    if (!workspaceSlug || !projectId || !pageId) return;
    gpiPageLinksStore.fetchPages(workspaceSlug, projectId).catch(() => {
      // no button when the pages cannot be read
    });
  }, [workspaceSlug, projectId, pageId]);

  const issueIds = gpiPageLinksStore.getIssueIdsForPage(projectId, pageId);
  const issueIdsKey = issueIds.join(",");

  useEffect(() => {
    if (!issueIdsKey) {
      setIssues([]);
      return;
    }
    let cancelled = false;
    const ids = issueIdsKey.split(",");
    const load = async () => {
      try {
        const fetched = await issueService.retrieveIssues(workspaceSlug, projectId, ids);
        if (cancelled) return;
        // deleted and archived tasks are not returned, so they drop out of the list
        const byId = new Map((fetched ?? []).map((issue) => [issue.id, issue]));
        setIssues(ids.map((id) => byId.get(id)).filter((issue): issue is TIssue => !!issue));
      } catch {
        if (!cancelled) setIssues([]);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectId, issueIdsKey]);

  if (issues.length === 0) return null;

  const projectIdentifier = getProjectById(projectId)?.identifier;

  return (
    <Menu>
      <MenuTrigger
        render={<ButtonElement variant="ghost" size="md" stretch="auto" />}
        aria-label={t("gpi.page_links.page_tasks_hint")}
      >
        <WorkItemsOutline className="size-3.5" />
        {t("gpi.page_links.page_tasks", { count: issues.length })}
        <ChevronDownOutline className="size-3" />
      </MenuTrigger>
      <MenuContent side="bottom" align="end">
        {issues.map((issue) => (
          <MenuLinkItem
            key={issue.id}
            href={generateWorkItemLink({
              workspaceSlug,
              projectId,
              issueId: issue.id,
              projectIdentifier,
              sequenceId: issue.sequence_id,
            })}
            external
            icon={
              projectIdentifier ? (
                <IssueIdentifier
                  projectId={projectId}
                  issueTypeId={issue.type_id}
                  projectIdentifier={projectIdentifier}
                  issueSequenceId={issue.sequence_id}
                  size="xs"
                />
              ) : undefined
            }
            label={issue.name}
          />
        ))}
      </MenuContent>
    </Menu>
  );
});
