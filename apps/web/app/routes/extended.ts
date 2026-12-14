/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { layout, route } from "@react-router/dev/routes";
import type { RouteConfigEntry } from "@react-router/dev/routes";

// GPI: extra routes, merged into the core route tree by layout file (see ./helper.ts).
export const extendedRoutes: RouteConfigEntry[] = [
  layout("./(all)/layout.tsx", [
    layout("./(all)/[workspaceSlug]/layout.tsx", [
      layout("./(all)/[workspaceSlug]/(projects)/layout.tsx", [
        layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/layout.tsx", [
          // Project statistics (board statistics)
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/statistics/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/statistics",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/statistics/page.tsx"
            ),
          ]),
          // Project whiteboard
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/whiteboard/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/whiteboard",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/whiteboard/page.tsx"
            ),
          ]),
        ]),
      ]),
    ]),
  ]),
];
