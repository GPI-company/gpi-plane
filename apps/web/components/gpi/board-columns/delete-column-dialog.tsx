/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: delete a board column; tasks in it are moved to a column the user picks.

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IState } from "@plane/types";
import { EIssuesStoreType } from "@plane/types";
import { useIssues } from "@/hooks/store/use-issues";
import { useProjectState } from "@/hooks/store/use-project-state";
import { fetchColumnIssueIds, moveIssuesToState } from "./helpers";

type Props = {
  state: IState;
  isOpen: boolean;
  onClose: () => void;
};

export const DeleteBoardColumnDialog = observer(function DeleteBoardColumnDialog(props: Props) {
  const { state, isOpen, onClose } = props;
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();
  const { getProjectStates, deleteState } = useProjectState();
  const { issues } = useIssues(EIssuesStoreType.PROJECT);
  // local state
  const [issueIds, setIssueIds] = useState<string[] | undefined>(undefined);
  const [targetId, setTargetId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);

  const slug = workspaceSlug?.toString() ?? "";
  const projectId = state.project_id;
  const otherColumns = (getProjectStates(projectId) ?? []).filter((column) => column.id !== state.id);

  // load the real number of tasks in the column when the dialog opens
  useEffect(() => {
    if (!isOpen || !slug) return;
    let cancelled = false;
    setIssueIds(undefined);
    setProgress(0);
    setTargetId("");
    const load = async () => {
      try {
        const ids = await fetchColumnIssueIds(slug, projectId, state.id);
        if (!cancelled) setIssueIds(ids);
      } catch {
        if (!cancelled) setIssueIds([]);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, slug, projectId, state.id]);

  const issueCount = issueIds?.length ?? 0;
  const needsTarget = issueCount > 0;

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    if (!slug || issueIds === undefined) return;
    if (needsTarget && !targetId) return;
    setIsSubmitting(true);
    try {
      if (needsTarget) await moveIssuesToState(slug, projectId, issueIds, targetId, setProgress);
      await deleteState(slug, projectId, state.id);
      if (needsTarget) await issues.fetchIssuesWithExistingPagination(slug, projectId, "mutation");
      setToast({ type: "success", title: t("gpi.board.column_deleted") });
      onClose();
    } catch {
      setToast({ type: "error", title: t("gpi.board.error_generic") });
      // tasks may have moved already: show the board as it is now
      await issues.fetchIssuesWithExistingPagination(slug, projectId, "mutation").catch(() => undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ConfirmDialog
      isOpen={isOpen}
      handleClose={handleClose}
      handleSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      isDisabled={issueIds === undefined || (needsTarget && !targetId)}
      title={t("gpi.board.delete_title")}
      primaryButtonText={{ default: t("gpi.board.delete"), loading: t("gpi.board.delete") }}
      content={
        <span className="flex flex-col gap-3">
          <span>{t("gpi.board.delete_confirm", { name: state.name })}</span>
          {needsTarget && (
            <span className="flex flex-col gap-2">
              <span>{t("gpi.board.delete_move_to", { count: issueCount })}</span>
              <select
                className="w-full rounded-md border border-subtle-1 bg-layer-1 px-2 py-1.5 text-body-sm-regular text-primary"
                value={targetId}
                disabled={isSubmitting}
                onChange={(e) => setTargetId(e.target.value)}
              >
                <option value="" disabled>
                  —
                </option>
                {otherColumns.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.name}
                  </option>
                ))}
              </select>
              {isSubmitting && (
                <span className="text-body-xs-regular text-tertiary">
                  {t("gpi.board.delete_moving", { done: progress, total: issueCount })}
                </span>
              )}
            </span>
          )}
        </span>
      }
    />
  );
});
