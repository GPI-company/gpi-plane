/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React from "react";
import { TooltipProvider } from "@makeplane/propel/components/tooltip";
import { AttachOutline, LinkOutline, RelationsOutline, SubWorkItemsOutline } from "@makeplane/propel/icons";
// plane imports
import {
  EntityDetailWidgetToolbar,
  EntityDetailWidgetToolbarGroup,
  EntityDetailWidgetToolbarIconButton,
  EntityDetailWidgetToolbarMenuButton,
  EntityDetailWidgetToolbarTextButton,
} from "@plane/blocks/entity-detail";
import { useTranslation } from "@plane/i18n";
import { EIssueServiceType } from "@plane/types";
import type { TIssueServiceType, TWorkItemWidgets } from "@plane/types";
// GPI: pages linked to the task
import { GpiTaskPagesButton } from "@/components/gpi/page-links/task-pages";
// local imports
import { IssueAttachmentActionButton } from "./attachments";
import { IssueLinksActionButton } from "./links";
import { RelationActionButton } from "./relations";
import { SubIssuesActionButton } from "./sub-issues";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled: boolean;
  issueServiceType: TIssueServiceType;
  hideWidgets?: TWorkItemWidgets[];
};

export function IssueDetailWidgetActionButtons(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled, issueServiceType, hideWidgets } = props;
  // translation
  const { t } = useTranslation();
  // derived values
  const showLinks = !hideWidgets?.includes("links");
  const showAttachments = !hideWidgets?.includes("attachments");

  return (
    <TooltipProvider>
      <EntityDetailWidgetToolbar aria-label={t("entity_detail_toolbar")}>
        {!hideWidgets?.includes("sub-work-items") && (
          <EntityDetailWidgetToolbarGroup>
            <SubIssuesActionButton
              issueId={issueId}
              customButton={
                <EntityDetailWidgetToolbarTextButton
                  icon={<SubWorkItemsOutline className="size-3.5 shrink-0" />}
                  label={t("issue.add.sub_issue")}
                  disabled={disabled}
                />
              }
              disabled={disabled}
              issueServiceType={issueServiceType}
            />
          </EntityDetailWidgetToolbarGroup>
        )}
        {!hideWidgets?.includes("relations") && (
          <EntityDetailWidgetToolbarGroup>
            <RelationActionButton
              issueId={issueId}
              customButton={
                <EntityDetailWidgetToolbarMenuButton
                  icon={<RelationsOutline className="size-3.5 shrink-0" />}
                  aria-label={t("issue.add.relation")}
                  disabled={disabled}
                />
              }
              disabled={disabled}
              issueServiceType={issueServiceType}
            />
          </EntityDetailWidgetToolbarGroup>
        )}
        {(showLinks || showAttachments) && (
          <EntityDetailWidgetToolbarGroup>
            {showLinks && (
              <IssueLinksActionButton
                tooltip={t("issue.add.link")}
                customButton={
                  <EntityDetailWidgetToolbarIconButton
                    icon={<LinkOutline className="size-3.5 shrink-0" />}
                    aria-label={t("issue.add.link")}
                  />
                }
                disabled={disabled}
                issueServiceType={issueServiceType}
              />
            )}
            {showAttachments && (
              <IssueAttachmentActionButton
                workspaceSlug={workspaceSlug}
                projectId={projectId}
                issueId={issueId}
                // GPI: the paperclip carries a caption, so the attach action is easy to find
                customButton={
                  <EntityDetailWidgetToolbarTextButton
                    icon={<AttachOutline className="size-3.5 shrink-0" />}
                    label={t("gpi.task.attach_file")}
                  />
                }
                disabled={disabled}
                issueServiceType={issueServiceType}
              />
            )}
          </EntityDetailWidgetToolbarGroup>
        )}
        {/* GPI: link project pages to the task */}
        {issueServiceType === EIssueServiceType.ISSUES && (
          <EntityDetailWidgetToolbarGroup>
            <GpiTaskPagesButton
              workspaceSlug={workspaceSlug}
              projectId={projectId}
              issueId={issueId}
              disabled={disabled}
            />
          </EntityDetailWidgetToolbarGroup>
        )}
      </EntityDetailWidgetToolbar>
    </TooltipProvider>
  );
}
