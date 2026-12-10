/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: project statistics page (project admins only).

import { observer } from "mobx-react";
import { ProjectStatisticsRoot } from "@/components/gpi/statistics/root";
import type { Route } from "./+types/page";

function ProjectStatisticsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug, projectId } = params;
  return <ProjectStatisticsRoot workspaceSlug={workspaceSlug} projectId={projectId} />;
}

export default observer(ProjectStatisticsPage);
