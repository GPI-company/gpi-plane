/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: project whiteboard page layout. The canvas fills the whole content area and scrolls itself.

import { Outlet } from "react-router";
import { AppHeader } from "@/components/core/app-header";
import { ProjectWhiteboardHeader } from "@/components/gpi/whiteboard/header";

export default function ProjectWhiteboardLayout() {
  return (
    <>
      <AppHeader header={<ProjectWhiteboardHeader />} />
      <div className="relative h-full w-full overflow-hidden">
        <Outlet />
      </div>
    </>
  );
}
