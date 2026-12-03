import { expect, test } from "vite-plus/test";
import { decodeHtmlEntities } from "./text.ts";

test("decodes named and numeric entities", () => {
  expect(decodeHtmlEntities("Astronomy &amp; Computing")).toBe("Astronomy & Computing");
  expect(decodeHtmlEntities("the world&#39;s &quot;leading&quot; journal")).toBe(
    'the world\'s "leading" journal',
  );
  expect(decodeHtmlEntities("a &lt; b &gt; c &#x27;d&#X27;")).toBe("a < b > c 'd'");
});

test("decodes text that was escaped more than once", () => {
  expect(decodeHtmlEntities("Taylor &amp;amp;amp; Francis")).toBe("Taylor & Francis");
  expect(decodeHtmlEntities("the world&amp;#39;s leading")).toBe("the world's leading");
  expect(decodeHtmlEntities("&amp;quot;IEEE Open Journal&amp;quot;")).toBe('"IEEE Open Journal"');
});

test("leaves plain text and unknown or invalid entities alone", () => {
  expect(decodeHtmlEntities("R&D, AT&T; and Q&A")).toBe("R&D, AT&T; and Q&A");
  expect(decodeHtmlEntities("&notanentity; &#0; &#xD800; &#99999999;")).toBe(
    "&notanentity; &#0; &#xD800; &#99999999;",
  );
  expect(decodeHtmlEntities("")).toBe("");
});
