/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: project whiteboard page (one shared whiteboard per project).

import { observer } from "mobx-react";
import { ProjectWhiteboardRoot } from "@/components/gpi/whiteboard/root";
import type { Route } from "./+types/page";

function ProjectWhiteboardPage({ params }: Route.ComponentProps) {
  const { workspaceSlug, projectId } = params;
  return <ProjectWhiteboardRoot workspaceSlug={workspaceSlug} projectId={projectId} />;
}

export default observer(ProjectWhiteboardPage);
