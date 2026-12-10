/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: decides whether column management is shown on the current board.

import { useParams } from "next/navigation";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import type { TIssueGroupByOptions } from "@plane/types";
import { EIssuesStoreType } from "@plane/types";
import { useUserPermissions } from "@/hooks/store/user";
import { useIssueStoreType } from "@/hooks/use-issue-layout-store";

/**
 * Columns can be managed on the project board grouped by state (no swimlanes), by project admins only:
 * the backend allows creating, editing and deleting states for project admins only.
 */
export const useCanManageBoardColumns = (
  group_by: TIssueGroupByOptions | undefined,
  sub_group_by: TIssueGroupByOptions | undefined
): boolean => {
  const { workspaceSlug, projectId } = useParams();
  const storeType = useIssueStoreType();
  const { allowPermissions } = useUserPermissions();

  if (storeType !== EIssuesStoreType.PROJECT) return false;
  if (group_by !== "state" || !!sub_group_by) return false;
  if (!workspaceSlug || !projectId) return false;

  return allowPermissions(
    [EUserPermissions.ADMIN],
    EUserPermissionsLevel.PROJECT,
    workspaceSlug.toString(),
    projectId.toString()
  );
};
