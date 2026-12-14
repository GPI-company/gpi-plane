/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: picker of the project pages linked to a task. Ticking a page links it, clearing the tick unlinks it.
// Built like ProjectMultiSelectModal (components/project/multi-select-modal.tsx).

import { useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import { Combobox, ComboboxItem, ComboboxList, ComboboxSearch } from "@makeplane/propel/components/combobox";
import { Dialog, DialogActions, DialogContent, DialogMain, DialogTitle } from "@makeplane/propel/components/dialog";
import { LockOutline, PagesOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import { getPageName } from "@plane/utils";
import { SwitcherIcon } from "@/components/common/switcher-label";
import { getPageIdsLinkedToIssue, getPageLinkChanges } from "./logic";
import type { TLinkablePage } from "./store";
import { gpiPageLinksStore } from "./store";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  isOpen: boolean;
  onClose: () => void;
};

type TLoadState = "loading" | "ready" | "error";

export const GpiPageLinkModal = observer(function GpiPageLinkModal(props: Props) {
  const { workspaceSlug, projectId, issueId, isOpen, onClose } = props;
  const { t } = useTranslation();
  const [loadState, setLoadState] = useState<TLoadState>("loading");
  const [pages, setPages] = useState<TLinkablePage[]>([]);
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // read the pages again on every opening: colleagues may have added pages or links meanwhile
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadState("loading");
    setSearchTerm("");
    const load = async () => {
      try {
        const allPages = await gpiPageLinksStore.fetchPages(workspaceSlug, projectId);
        if (cancelled) return;
        // archived pages are read-only, so they are not offered (their links stay as they are)
        const linkable = allPages.filter((page) => !page.archived_at);
        setPages(linkable);
        setSelectedPageIds(getPageIdsLinkedToIssue(linkable, projectId, issueId));
        setLoadState("ready");
      } catch {
        if (!cancelled) setLoadState("error");
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, workspaceSlug, projectId, issueId]);

  const filteredPages = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return pages;
    return pages.filter((page) => getPageName(page.name).toLowerCase().includes(query));
  }, [pages, searchTerm]);

  const changes = getPageLinkChanges(pages, projectId, issueId, selectedPageIds);

  const handleSelectionChange = (value: string[]) => {
    setSelectedPageIds(value);
    // focus stays in the search field: Esc then closes only this window, not the task side panel
    setSearchTerm("");
  };

  const handleSubmit = async () => {
    if (changes.length === 0) {
      onClose();
      return;
    }
    setIsSubmitting(true);
    const failedIds = await gpiPageLinksStore.applyChanges(workspaceSlug, projectId, issueId, changes);
    setIsSubmitting(false);
    if (failedIds.length > 0) {
      const names = failedIds.map((id) => `«${getPageName(pages.find((page) => page.id === id)?.name)}»`).join(", ");
      setToast({ type: "error", title: t("gpi.page_links.save_error_title"), message: names });
    }
    onClose();
  };

  if (!isOpen) return null;

  const title = t("gpi.page_links.modal_title");

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent size="sm">
        <div className="sr-only">
          <DialogTitle>{title}</DialogTitle>
        </div>
        <Combobox<string, true>
          inline
          multiple
          open={isOpen}
          onOpenChange={(open) => {
            if (!open && !isSubmitting) onClose();
          }}
          value={selectedPageIds}
          onValueChange={handleSelectionChange}
          inputValue={searchTerm}
          onInputValueChange={(next, details) => {
            // Base UI clears the query after every pick in multiple mode; the pick handler already does it
            if (details.reason === "input-clear") return;
            setSearchTerm(next);
          }}
        >
          <ComboboxSearch placeholder={t("gpi.page_links.search_placeholder")} aria-label={title} />
          <DialogMain>
            <div className="vertical-scrollbar scrollbar-md max-h-80 scroll-py-2 overflow-x-hidden overflow-y-auto overscroll-contain text-primary">
              {loadState === "loading" && (
                <p className="px-3 py-8 text-center text-body-xs-regular text-tertiary">
                  {t("gpi.page_links.loading")}
                </p>
              )}
              {loadState === "error" && (
                <p className="px-3 py-8 text-center text-body-xs-regular text-tertiary">
                  {t("gpi.page_links.load_error")}
                </p>
              )}
              {loadState === "ready" && filteredPages.length === 0 && (
                <p className="px-3 py-8 text-center text-body-xs-regular text-tertiary">
                  {pages.length === 0 ? t("gpi.page_links.no_pages") : t("gpi.page_links.no_results")}
                </p>
              )}
              {loadState === "ready" && filteredPages.length > 0 && (
                <ComboboxList aria-label={title}>
                  {filteredPages.map((page) => (
                    <ComboboxItem
                      key={page.id}
                      value={page.id as string}
                      selection="checkbox"
                      label={getPageName(page.name)}
                      // a locked page cannot be changed, so its link cannot be changed either
                      disabled={!!page.is_locked}
                      icon={<SwitcherIcon logo_props={page.logo_props} LabelIcon={PagesOutline} size={16} />}
                      trailing={
                        page.is_locked ? (
                          <span className="flex items-center gap-1 text-caption-sm-regular text-tertiary">
                            <LockOutline className="size-3" />
                            {t("gpi.page_links.locked")}
                          </span>
                        ) : undefined
                      }
                    />
                  ))}
                </ComboboxList>
              )}
            </div>
          </DialogMain>
        </Combobox>
        <DialogActions>
          <Button
            variant="secondary"
            size="md"
            stretch="auto"
            label={t("common.cancel")}
            onClick={onClose}
            disabled={isSubmitting}
          />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={isSubmitting ? t("saving") : t("save")}
            onClick={() => void handleSubmit()}
            loading={isSubmitting}
            disabled={loadState !== "ready" || changes.length === 0}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
});
