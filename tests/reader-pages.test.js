import assert from "node:assert/strict";
import test from "node:test";

import {
  pageCharacterLimit,
  pageIndexForPosition,
  pagePosition,
  paginateText,
  parsePageRange
} from "../src/reader-pages.js";

test("larger fonts produce smaller logical pages", () => {
  const small = pageCharacterLimit({ viewportWidth: 390, viewportHeight: 844, readerFont: 16 });
  const large = pageCharacterLimit({ viewportWidth: 390, viewportHeight: 844, readerFont: 28 });
  assert.ok(small > large);
  assert.ok(large >= 180);
});

test("pagination retains all paragraph text", () => {
  const content = `${"第一段。".repeat(80)}\n\n${"Second paragraph. ".repeat(60)}`;
  const pages = paginateText(content, 220);
  const restored = pages.flat().join("");
  assert.equal(restored.replace(/\s/g, ""), content.replace(/\s/g, ""));
  assert.ok(pages.length > 1);
});

test("stored page positions round-trip across large books", () => {
  const pageCount = 3200;
  for (const index of [0, 1, 319, 1599, 3199]) {
    assert.equal(pageIndexForPosition(pagePosition(index, pageCount), pageCount), index);
  }
});

test("print ranges use one-based pages and clamp to the book", () => {
  assert.deepEqual(parsePageRange("20-25", 3, 100), { from: 20, to: 25 });
  assert.deepEqual(parsePageRange("98-500", 3, 100), { from: 98, to: 100 });
  assert.deepEqual(parsePageRange("", 7, 100), { from: 7, to: 9 });
});
