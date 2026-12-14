/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: project whiteboard. Finds the project's whiteboard page (creating it on first visit) and opens the
// canvas. The canvas (Excalidraw, ~1 MB) is loaded only when a whiteboard is opened.

import { lazy, Suspense, useEffect, useState } from "react";
import { observer } from "mobx-react";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { TPage } from "@plane/types";
import { EPageAccess } from "@plane/types";
import { LogoSpinner } from "@/components/common/logo-spinner";
import { PageHead } from "@/components/core/page-title";
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { ProjectPageService } from "@/services/page";
import { getWhiteboardViewProps, pickWhiteboardPage } from "./logic";

const WhiteboardCanvas = lazy(() => import("./canvas"));

const pageService = new ProjectPageService();

type TBoardState = { kind: "loading" } | { kind: "ready"; pageId: string } | { kind: "missing" } | { kind: "error" };

type Props = {
  workspaceSlug: string;
  projectId: string;
};

export const ProjectWhiteboardRoot = observer(function ProjectWhiteboardRoot(props: Props) {
  const { workspaceSlug, projectId } = props;
  const { t } = useTranslation();
  const { getProjectById } = useProject();
  const { allowPermissions, getProjectRoleByWorkspaceSlugAndProjectId } = useUserPermissions();
  const [board, setBoard] = useState<TBoardState>({ kind: "loading" });

  const project = getProjectById(projectId);
  const projectRole = getProjectRoleByWorkspaceSlugAndProjectId(workspaceSlug, projectId);
  const canEdit = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.PROJECT,
    workspaceSlug,
    projectId
  );
  const pageName = t("gpi.whiteboard.page_name");

  useEffect(() => {
    // wait for the user's project role: it decides whether a missing whiteboard may be created
    if (projectRole === undefined) return;
    let cancelled = false;
    setBoard({ kind: "loading" });
    const load = async () => {
      try {
        let page = pickWhiteboardPage(await pageService.fetchAll(workspaceSlug, projectId));
        if (!page && canEdit) {
          await pageService.create(workspaceSlug, projectId, {
            name: pageName,
            access: EPageAccess.PUBLIC,
            view_props: getWhiteboardViewProps(),
          } as Partial<TPage>);
          // read the list again: if someone created a whiteboard at the same moment, everyone takes the oldest
          page = pickWhiteboardPage(await pageService.fetchAll(workspaceSlug, projectId));
        }
        if (cancelled) return;
        setBoard(page?.id ? { kind: "ready", pageId: page.id } : { kind: "missing" });
      } catch {
        if (!cancelled) setBoard({ kind: "error" });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectId, projectRole, canEdit, pageName]);

  const pageTitle = project?.name ? t("gpi.whiteboard.page_title", { project: project.name }) : undefined;

  const loader = (
    <div className="grid size-full place-items-center">
      <LogoSpinner />
    </div>
  );

  return (
    <>
      <PageHead title={pageTitle} />
      {board.kind === "loading" && loader}
      {board.kind === "missing" && (
        <div className="grid size-full place-items-center p-6 text-center text-body-sm-regular text-tertiary">
          {t("gpi.whiteboard.not_created")}
        </div>
      )}
      {board.kind === "error" && (
        <div className="grid size-full place-items-center p-6 text-center text-body-sm-regular text-tertiary">
          {t("gpi.whiteboard.error")}
        </div>
      )}
      {board.kind === "ready" && (
        <Suspense fallback={loader}>
          <WhiteboardCanvas
            key={board.pageId}
            workspaceSlug={workspaceSlug}
            projectId={projectId}
            pageId={board.pageId}
            readOnly={!canEdit}
          />
        </Suspense>
      )}
    </>
  );
});
