import { Hono } from "hono";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { isInternalRequest } from "./rate-limit.ts";

const app = new Hono().get("/", (c) => c.json(isInternalRequest(c)));

async function isInternal(headers: Record<string, string> = {}) {
  return (await app.request("/", { headers })).json();
}

afterEach(() => vi.unstubAllEnvs());

test("only a request without a forwarded address is internal, and only behind a proxy", async () => {
  vi.stubEnv("TRUST_PROXY_HEADERS", "true");
  expect(await isInternal()).toBe(true);
  expect(await isInternal({ "x-forwarded-for": "203.0.113.5" })).toBe(false);
  expect(await isInternal({ "cf-connecting-ip": "203.0.113.5" })).toBe(false);

  vi.stubEnv("TRUST_PROXY_HEADERS", "false");
  expect(await isInternal()).toBe(false);
});
