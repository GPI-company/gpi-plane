// GPI: tests of the brand substitution in translation strings (src/core/gpi-brand.ts).
// Run: node --test packages/i18n/test/gpi-brand.test.mts. Outside src/: the package's tsc does not allow .ts imports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { GPI_BRAND_NAME, rebrandMessages, rebrandText } from "../src/core/gpi-brand.ts";

test("replaces the brand as a whole word", () => {
  assert.equal(rebrandText("Всё начинается с проекта в Plane"), "Всё начинается с проекта в GPI Group");
  assert.equal(rebrandText("Plane не запустился. Сервисы Plane"), "GPI Group не запустился. Сервисы GPI Group");
  assert.equal(rebrandText("Welcome to Plane!"), "Welcome to GPI Group!");
  assert.equal(rebrandText("Plane's API"), "GPI Group's API");
  assert.equal(rebrandText("「Plane」へようこそ"), "「GPI Group」へようこそ");
});

test("leaves other words, domains and ICU syntax alone", () => {
  assert.equal(rebrandText("e.g. plane.so"), "e.g. plane.so");
  assert.equal(rebrandText("Airplane, Planes, PlaneX"), "Airplane, Planes, PlaneX");
  assert.equal(
    rebrandText("{count, plural, one {# задача в Plane} other {# задачи}}"),
    "{count, plural, one {# задача в GPI Group} other {# задачи}}"
  );
  assert.equal(rebrandText("{workspace} - Intake"), "{workspace} - Intake");
});

test("rebrands nested values and keeps keys and other types", () => {
  const source = { plane: "Plane", nested: { title: "Новое в Plane", list: ["Plane", 1, null] }, flag: true };
  const result = rebrandMessages(source);
  assert.deepEqual(result, {
    plane: GPI_BRAND_NAME,
    nested: { title: "Новое в GPI Group", list: [GPI_BRAND_NAME, 1, null] },
    flag: true,
  });
  assert.equal(source.nested.title, "Новое в Plane", "the loaded module is not mutated");
});

test("no capitalised Plane survives in any locale file", () => {
  const root = new URL("../src/locales/", import.meta.url);
  for (const locale of readdirSync(root)) {
    for (const file of readdirSync(new URL(`${locale}/`, root))) {
      if (!file.endsWith(".json")) continue;
      const messages = JSON.parse(readFileSync(new URL(`${locale}/${file}`, root), "utf8"));
      const text = JSON.stringify(rebrandMessages(messages));
      assert.ok(!/\bPlane\b/.test(text), `${locale}/${file}`);
    }
  }
});
