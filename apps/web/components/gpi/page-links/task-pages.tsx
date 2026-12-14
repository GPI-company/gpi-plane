/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: pages linked to a task. The toolbar button opens the picker; the "Pages" block lists the linked
// pages (shown once there is at least one, like Plane's links and attachments). Pages open in a new tab;
// the cross next to a page unlinks it.

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { AddOutline, CloseOutline, PagesOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { EntityDetailWidgetSection, EntityDetailWidgetToolbarTextButton } from "@plane/blocks/entity-detail";
import { useTranslation } from "@plane/i18n";
import { getPageName } from "@plane/utils";
import { SwitcherIcon } from "@/components/common/switcher-label";
import type { TLinkablePage } from "./store";
import { GpiPageLinkModal } from "./page-link-modal";
import { gpiPageLinksStore } from "./store";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled: boolean;
};

/** Toolbar action under the task description. */
export function GpiTaskPagesButton(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled } = props;
  const { t } = useTranslation();
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <EntityDetailWidgetToolbarTextButton
        icon={<PagesOutline className="size-3.5 shrink-0" />}
        label={t("gpi.page_links.attach")}
        disabled={disabled}
        onClick={() => setIsModalOpen(true)}
      />
      <GpiPageLinkModal
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        issueId={issueId}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}

/** "Pages" block among the task widgets. */
export const GpiTaskPagesSection = observer(function GpiTaskPagesSection(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled } = props;
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [unlinkingIds, setUnlinkingIds] = useState<string[]>([]);

  useEffect(() => {
    if (!workspaceSlug || !projectId) return;
    gpiPageLinksStore.fetchPages(workspaceSlug, projectId).catch(() => {
      // no block when the pages cannot be read
    });
  }, [workspaceSlug, projectId, issueId]);

  const pages = gpiPageLinksStore.getPagesForIssue(projectId, issueId);
  if (pages.length === 0) return null;

  const addLabel = t("gpi.page_links.attach");

  const handleUnlink = async (page: TLinkablePage) => {
    const pageId = page.id;
    if (!pageId) return;
    setUnlinkingIds((ids) => [...ids, pageId]);
    const failedIds = await gpiPageLinksStore.applyChanges(workspaceSlug, projectId, issueId, [
      { pageId, link: false },
    ]);
    setUnlinkingIds((ids) => ids.filter((id) => id !== pageId));
    if (failedIds.length > 0)
      setToast({ type: "error", title: t("gpi.page_links.save_error_title"), message: `«${getPageName(page.name)}»` });
  };

  return (
    <>
      <EntityDetailWidgetSection
        title={t("gpi.page_links.section_title")}
        count={pages.length}
        isOpen={isOpen}
        onToggle={() => setIsOpen((value) => !value)}
        actions={
          !disabled ? (
            <Tooltip label={addLabel}>
              <IconButton
                variant="ghost"
                size="sm"
                aria-label={addLabel}
                icon={<Icon icon={AddOutline} />}
                onClick={() => setIsModalOpen(true)}
              />
            </Tooltip>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-2">
          {pages.map((page) => {
            const pageId = page.id as string;
            // the backend does not let a locked page change, so its link cannot be removed either
            const isLocked = !!page.is_locked;
            const unlinkLabel = isLocked ? t("gpi.page_links.locked_hint") : t("gpi.page_links.unlink");
            return (
              <div
                key={pageId}
                className="flex h-10 items-center gap-2 rounded-lg border-[0.5px] border-subtle bg-surface-2 pr-1.5 pl-3 hover:bg-layer-1"
              >
                <a
                  href={`/${workspaceSlug}/projects/${projectId}/pages/${pageId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-full w-0 flex-1 items-center gap-2.5 text-body-xs-regular"
                >
                  <span className="grid size-4 flex-shrink-0 place-items-center text-secondary">
                    <SwitcherIcon logo_props={page.logo_props} LabelIcon={PagesOutline} size={16} />
                  </span>
                  <span className="w-0 flex-1 truncate">{getPageName(page.name)}</span>
                  {page.archived_at && (
                    <span className="flex-shrink-0 text-caption-sm-regular text-placeholder">
                      {t("gpi.page_links.archived")}
                    </span>
                  )}
                </a>
                {!disabled && (
                  <Tooltip label={unlinkLabel}>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      aria-label={unlinkLabel}
                      icon={<Icon icon={CloseOutline} />}
                      disabled={isLocked || unlinkingIds.includes(pageId)}
                      onClick={() => void handleUnlink(page)}
                    />
                  </Tooltip>
                )}
              </div>
            );
          })}
        </div>
      </EntityDetailWidgetSection>
      <GpiPageLinkModal
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        issueId={issueId}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
});
