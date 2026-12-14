/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Outlet } from "react-router";
import type { Route } from "./+types/layout";
// GPI: GPI Group in the window title instead of Plane
import { gpiPageTitle } from "@/components/gpi/branding";

export const meta: Route.MetaFunction = () => [
  { title: gpiPageTitle("Sign up") },
  { name: "robots", content: "index, nofollow" },
];

export default function SignUpLayout() {
  return <Outlet />;
}
