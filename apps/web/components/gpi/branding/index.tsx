/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: GPI Group branding in place of Plane's (name, logo, loading spinner).
// Interface strings get the name through the i18n loader (packages/i18n/src/core/gpi-brand.ts).

// Only next-themes and assets: app/root.tsx renders the spinner, and root imports are evaluated in Node
// at build time, so nothing heavier belongs here.
import { useTheme } from "next-themes";
// assets
import GpiLogoDark from "@/app/assets/gpi/logo-dark.png?url";
import GpiLogoLight from "@/app/assets/gpi/logo.png?url";

export const GPI_BRAND_NAME = "GPI Group";

/**
 * Source code of what runs on plane.gpi.kz (branch gpi). AGPL-3.0 section 13: users working with the
 * modified program over the network must be offered its source; the help menu links here.
 */
export const GPI_SOURCE_CODE_URL = "https://github.com/GPI-company/gpi-plane/tree/gpi";

/** Window title: "<page> - GPI Group", or the name alone. */
export const gpiPageTitle = (page?: string) => (page ? `${page} - ${GPI_BRAND_NAME}` : GPI_BRAND_NAME);

type TGpiLogoProps = {
  /** Size it by height, e.g. "h-10 w-auto". */
  className?: string;
};

/** GPI Group logo; grey letters turn light in dark themes. */
export function GpiLogo({ className }: TGpiLogoProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme?.startsWith("dark") ?? false;

  return (
    <img
      src={isDark ? GpiLogoDark : GpiLogoLight}
      alt={GPI_BRAND_NAME}
      draggable={false}
      className={`object-contain select-none ${className ?? ""}`}
    />
  );
}
