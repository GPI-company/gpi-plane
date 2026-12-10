/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: a board column that can be dragged by its header to change the column order.

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { draggable, dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
import { useProjectState } from "@/hooks/store/use-project-state";
import { GPI_COLUMN_DRAG_TYPE, getSequenceForMove, isColumnDragData } from "./helpers";

type Props = {
  stateId: string;
  projectId: string;
  /** Turns dragging on; when off the column renders exactly as before. */
  enabled: boolean;
  className: string;
  header: ReactNode;
  children: ReactNode;
};

export const DraggableBoardColumn = observer(function DraggableBoardColumn(props: Props) {
  const { stateId, projectId, enabled, className, header, children } = props;
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();
  const { getProjectStates, moveStatePosition } = useProjectState();
  const columnRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dropSide, setDropSide] = useState<"left" | "right" | null>(null);

  useEffect(() => {
    const element = columnRef.current;
    const dragHandle = handleRef.current;
    if (!enabled || !element || !dragHandle) return;

    const sideFor = (sourceId: unknown): "left" | "right" | null => {
      const states = getProjectStates(projectId) ?? [];
      const from = states.findIndex((state) => state.id === sourceId);
      const to = states.findIndex((state) => state.id === stateId);
      if (from === -1 || to === -1 || from === to) return null;
      return from < to ? "right" : "left";
    };

    return combine(
      draggable({
        element,
        dragHandle,
        getInitialData: () => ({ type: GPI_COLUMN_DRAG_TYPE, stateId }),
        onDragStart: () => setIsDragging(true),
        onDrop: () => setIsDragging(false),
      }),
      dropTargetForElements({
        element,
        canDrop: ({ source }) => isColumnDragData(source.data) && source.data.stateId !== stateId,
        getData: () => ({ type: GPI_COLUMN_DRAG_TYPE, stateId }),
        onDragEnter: ({ source }) => setDropSide(sideFor(source.data.stateId)),
        onDragLeave: () => setDropSide(null),
        onDrop: ({ source }) => {
          setDropSide(null);
          const slug = workspaceSlug?.toString();
          const movingId = source.data.stateId as string;
          const states = getProjectStates(projectId) ?? [];
          const sequence = getSequenceForMove(states, movingId, stateId);
          if (!slug || sequence === undefined) return;
          moveStatePosition(slug, projectId, movingId, { sequence }).catch(() =>
            setToast({ type: "error", title: t("gpi.board.error_generic") })
          );
        },
      })
    );
  }, [enabled, stateId, projectId, workspaceSlug, getProjectStates, moveStatePosition, t]);

  return (
    <div ref={columnRef} className={cn(className, { "opacity-40": isDragging })}>
      {dropSide && (
        <span
          aria-hidden
          className={cn("pointer-events-none absolute inset-y-0 z-[3] w-1 rounded-full bg-accent-primary", {
            "-left-2.5": dropSide === "left",
            "-right-2.5": dropSide === "right",
          })}
        />
      )}
      <div
        ref={handleRef}
        className={cn("sticky top-0 z-[2] w-full flex-shrink-0 bg-layer-1 px-1 py-1.5", { "cursor-grab": enabled })}
        title={enabled ? t("gpi.board.drag_column") : undefined}
      >
        {header}
      </div>
      {children}
    </div>
  );
});
