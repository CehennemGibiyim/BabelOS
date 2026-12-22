import { test } from "node:test";
import assert from "node:assert/strict";
import { storeProxyFetch } from "../vite.config";

test("mağaza proxy'si her yönlendirme adımında whitelist uygular", async () => {
  const seen: string[] = [];
  const fake = (responses: Record<string, Response>) => (async (input: URL | RequestInfo, init?: RequestInit) => {
    assert.equal(init?.redirect, "manual");
    seen.push(String(input));
    return responses[String(input)] ?? new Response("yok", { status: 404 });
  }) as typeof fetch;
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

  const blocked = await storeProxyFetch("https://github.com/a", fake({ "https://github.com/a": redirect("http://127.0.0.1:1777/health") }));
  assert.equal(blocked.ok, false);
  assert.equal(seen.length, 1, "engellenen hedefe istek gitmemeli");

  const escaped = await storeProxyFetch("https://github.com/a", fake({ "https://github.com/a": redirect("https://evil.example/") }));
  assert.match(escaped.error ?? "", /whitelist/);

  const followed = await storeProxyFetch("https://github.com/a", fake({
    "https://github.com/a": redirect("/b"),
    "https://github.com/b": new Response("<title>Tamam</title>"),
  }));
  assert.deepEqual([followed.ok, followed.title, followed.url], [true, "Tamam", "https://github.com/b"]);

  const loop = await storeProxyFetch("https://github.com/a", fake({ "https://github.com/a": redirect("/a") }));
  assert.equal(loop.ok, false);
});
