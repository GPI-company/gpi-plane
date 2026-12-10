/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: column header controls on the board: inline rename and the column menu.

import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import {
  CheckDoneOutline,
  DeleteOutline,
  EditOutline,
  MoreHorizontalOutline,
  StarOutline,
} from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IState } from "@plane/types";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@makeplane/propel/components/menu";
import { useProjectState } from "@/hooks/store/use-project-state";
import { DeleteBoardColumnDialog } from "./delete-column-dialog";
import { DONE_GROUP, OPEN_GROUP, getColumnErrorKey, isDoneState } from "./helpers";

type TitleProps = {
  state: IState;
  isEditing: boolean;
  onEditEnd: () => void;
};

/** Column title that turns into an input while renaming. Enter saves, Esc cancels. */
export const BoardColumnTitle = observer(function BoardColumnTitle(props: TitleProps) {
  const { state, isEditing, onEditEnd } = props;
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();
  const { updateState } = useProjectState();
  const [value, setValue] = useState(state.name);
  const inputRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!isEditing) return;
    setValue(state.name);
    requestAnimationFrame(() => inputRef.current?.select());
  }, [isEditing, state.name]);

  const save = async () => {
    if (savingRef.current) return;
    const name = value.trim();
    if (!workspaceSlug || !name || name === state.name) {
      onEditEnd();
      return;
    }
    savingRef.current = true;
    try {
      await updateState(workspaceSlug.toString(), state.project_id, state.id, { name });
      onEditEnd();
    } catch (error) {
      setToast({ type: "error", title: t(getColumnErrorKey(error)) });
      requestAnimationFrame(() => inputRef.current?.focus());
    } finally {
      savingRef.current = false;
    }
  };

  if (!isEditing)
    return (
      <div className="line-clamp-1 inline-block truncate overflow-hidden text-body-sm-medium text-primary">
        {state.name}
      </div>
    );

  return (
    <input
      ref={inputRef}
      className="w-full min-w-0 rounded-sm border border-accent-strong bg-layer-1 px-1 text-body-sm-medium text-primary outline-none"
      value={value}
      maxLength={100}
      aria-label={t("gpi.board.column_name_placeholder")}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") void save();
        if (e.key === "Escape") onEditEnd();
      }}
      onBlur={() => void save()}
      // keep the column's drag handle from starting a drag while selecting text
      draggable={false}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
});

type MenuProps = {
  state: IState;
  onRename: () => void;
};

export const BoardColumnMenu = observer(function BoardColumnMenu(props: MenuProps) {
  const { state, onRename } = props;
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();
  const { updateState, markStateAsDefault } = useProjectState();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const slug = workspaceSlug?.toString();
  const isDone = isDoneState(state);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch {
      setToast({ type: "error", title: t("gpi.board.error_generic") });
    }
  };

  return (
    <>
      <DeleteBoardColumnDialog state={state} isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)} />
      <Menu>
        <MenuTrigger
          render={
            <IconButton
              variant="ghost"
              size="xs"
              aria-label={t("gpi.board.column_menu")}
              icon={<Icon icon={MoreHorizontalOutline} />}
            />
          }
        />
        <MenuContent side="bottom" align="end">
          <MenuItem label={t("gpi.board.rename")} icon={<Icon icon={EditOutline} />} onClick={onRename} />
          <MenuCheckboxItem
            label={t("gpi.board.mark_done")}
            icon={<Icon icon={CheckDoneOutline} />}
            checked={isDone}
            onCheckedChange={(checked) => {
              if (!slug) return;
              void run(() =>
                updateState(slug, state.project_id, state.id, { group: checked ? DONE_GROUP : OPEN_GROUP })
              );
            }}
          />
          {state.default ? (
            <MenuItem label={t("gpi.board.default_column")} icon={<Icon icon={StarOutline} />} disabled />
          ) : (
            <MenuItem
              label={t("gpi.board.make_default")}
              icon={<Icon icon={StarOutline} />}
              onClick={() => {
                if (!slug) return;
                void run(() => markStateAsDefault(slug, state.project_id, state.id));
              }}
            />
          )}
          <MenuSeparator />
          <MenuItem
            variant="danger"
            label={t("gpi.board.delete")}
            description={state.default ? t("gpi.board.delete_default_blocked") : undefined}
            icon={<Icon icon={DeleteOutline} />}
            disabled={state.default}
            onClick={() => setIsDeleteOpen(true)}
          />
        </MenuContent>
      </Menu>
    </>
  );
});
