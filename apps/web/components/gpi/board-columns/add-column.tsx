/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: "Add column" at the end of the board.

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { AddOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import { Icon } from "@makeplane/propel/components/icon";
import { useProjectState } from "@/hooks/store/use-project-state";
import { OPEN_GROUP, getColumnErrorKey, pickColumnColor } from "./helpers";

type Props = {
  projectId: string;
};

export const AddBoardColumn = observer(function AddBoardColumn(props: Props) {
  const { projectId } = props;
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();
  const { getProjectStates, createState } = useProjectState();
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const close = () => {
    setIsAdding(false);
    setName("");
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!workspaceSlug || !trimmed || isSaving) return;
    setIsSaving(true);
    try {
      // no sequence: the backend puts a new state after the last one
      await createState(workspaceSlug.toString(), projectId, {
        name: trimmed,
        group: OPEN_GROUP,
        color: pickColumnColor(getProjectStates(projectId)),
      });
      setToast({ type: "success", title: t("gpi.board.column_created") });
      close();
    } catch (error) {
      setToast({ type: "error", title: t(getColumnErrorKey(error)) });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdding)
    return (
      <button
        type="button"
        className="flex h-10 w-[280px] flex-shrink-0 items-center gap-2 rounded-lg border border-dashed border-subtle-1 px-3 text-body-sm-medium text-secondary hover:bg-layer-1 hover:text-primary"
        onClick={() => setIsAdding(true)}
      >
        <Icon icon={AddOutline} />
        {t("gpi.board.add_column")}
      </button>
    );

  return (
    <div className="flex w-[280px] flex-shrink-0 flex-col gap-2 self-start rounded-lg bg-layer-1 p-2">
      <input
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field appears only after an explicit "Add column" click
        autoFocus
        className="w-full rounded-md border border-subtle-1 bg-surface-1 px-2 py-1.5 text-body-sm-regular text-primary outline-none focus:border-accent-strong"
        placeholder={t("gpi.board.column_name_placeholder")}
        value={name}
        maxLength={100}
        disabled={isSaving}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
          if (e.key === "Escape") close();
        }}
        onBlur={() => {
          if (!name.trim()) close();
        }}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="rounded-md bg-accent-primary px-3 py-1 text-body-xs-medium text-on-color disabled:opacity-60"
          disabled={!name.trim() || isSaving}
          // keep the input from blurring (and closing) before the click lands
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void save()}
        >
          {t("gpi.board.add_column")}
        </button>
        <button
          type="button"
          className="rounded-md px-3 py-1 text-body-xs-medium text-secondary hover:bg-layer-1-hover"
          onMouseDown={(e) => e.preventDefault()}
          onClick={close}
        >
          {t("cancel")}
        </button>
      </div>
    </div>
  );
});
