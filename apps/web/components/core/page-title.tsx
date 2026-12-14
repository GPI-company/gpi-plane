/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import { GPI_BRAND_NAME } from "@/components/gpi/branding";

type PageHeadTitleProps = {
  title?: string;
  description?: string;
};

export function PageHead(props: PageHeadTitleProps) {
  const { title } = props;

  useEffect(() => {
    if (title) {
      // GPI: fallback was Plane's slogan; title is always set here anyway
      document.title = title ?? GPI_BRAND_NAME;
    }
  }, [title]);

  return null;
}
