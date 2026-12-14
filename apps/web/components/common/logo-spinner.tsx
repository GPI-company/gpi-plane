/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: the loading spinner was Plane's animated logo (assets/images/logo-spinner-{light,dark}.gif);
// it is the GPI Group logo, pulsing.
import { GpiLogo } from "@/components/gpi/branding";

export function LogoSpinner() {
  return (
    <div className="flex items-center justify-center">
      <GpiLogo className="h-8 w-auto animate-pulse sm:h-14" />
    </div>
  );
}
