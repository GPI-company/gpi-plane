/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: the interface says "GPI Group" wherever Plane's strings say "Plane", in every language.
// Applied to the translation files as they load (core/instance.ts), so values substituted into a
// string later (names of projects, tasks, people) are never touched, and strings added by future
// Plane releases are covered without editing the locale files.
// Pure: no imports, tested by packages/i18n/test/gpi-brand.test.mts (node --test).

export const GPI_BRAND_NAME = "GPI Group";

// Capitalised whole word only: lowercase "plane" appears in example domains (plane.so) of
// placeholders and stays as it is.
const PLANE_WORD = /\bPlane\b/g;

export const rebrandText = (text: string): string => text.replace(PLANE_WORD, GPI_BRAND_NAME);

/** A copy of a loaded translation file with every string value rebranded; keys are kept. */
export const rebrandMessages = (messages: unknown): unknown => {
  if (typeof messages === "string") return rebrandText(messages);
  if (Array.isArray(messages)) return messages.map(rebrandMessages);
  if (messages && typeof messages === "object") {
    return Object.fromEntries(Object.entries(messages).map(([key, value]) => [key, rebrandMessages(value)]));
  }
  return messages;
};
