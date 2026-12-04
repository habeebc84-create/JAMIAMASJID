import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const script = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");

function worker() {
  type Listener = (event: { waitUntil: (result: Promise<unknown>) => void; respondWith: (result: Promise<Response>) => void; request: { url: string; method: string; mode: string } }) => void;
  const listeners = new Map<string, Listener>();
  const fallback = () => new Response("Offline shell");
  const match = vi.fn(async () => fallback());
  const deleteCache = vi.fn(async () => true);
  const fetch = vi.fn(async () => new Response("live"));
  runInNewContext(script, {
    URL, Response, fetch,
    caches: { keys: async () => ["jm-v1", "jamia-masjid-shell-v2", "another-app"], delete: deleteCache, match },
    self: { location: { origin: "https://masjid.example" }, addEventListener: (name: string, fn: Listener) => listeners.set(name, fn), clients: { claim: async () => {} } },
  });
  const dispatch = (name: string, path = "/", method = "GET", mode = "navigate") => {
    let pending: Promise<unknown> | undefined;
    listeners.get(name)?.({
      waitUntil: (result) => { pending = result; },
      respondWith: (result) => { pending = result; },
      request: { url: new URL(path, "https://masjid.example").href, method, mode },
    });
    return pending;
  };
  return { dispatch, fetch, match, deleteCache };
}

describe("public offline shell", () => {
  it("deletes only older Jamia Masjid caches, not others on the same site", async () => {
    const w = worker();
    await w.dispatch("activate");
    expect(w.deleteCache.mock.calls).toEqual([["jm-v1"]]);
  });

  it("uses the network for visitor pages and the generic offline shell on failure", async () => {
    const w = worker();
    const response = await w.dispatch("fetch", "/en/prayer-times") as Response;
    expect(await response.text()).toBe("live");
    expect(w.fetch).toHaveBeenCalledWith(expect.objectContaining({ method: "GET" }), { cache: "no-store" });
    expect(w.match).not.toHaveBeenCalled();
    w.fetch.mockRejectedValueOnce(new Error("offline"));
    const offline = await w.dispatch("fetch", "/te/donate") as Response;
    expect(await offline.text()).toBe("Offline shell");
    expect(w.match).toHaveBeenCalledWith("/offline.html", { cacheName: "jamia-masjid-shell-v2" });
  });

  it("ignores staff, other apps, outside origins and mutations", () => {
    const w = worker();
    expect(w.dispatch("fetch", "/admin/donations")).toBeUndefined();
    expect(w.dispatch("fetch", "/api/event")).toBeUndefined();
    expect(w.dispatch("fetch", "https://other.example/en")).toBeUndefined();
    expect(w.dispatch("fetch", "/en", "POST")).toBeUndefined();
    expect(w.dispatch("fetch", "/en", "GET", "cors")).toBeUndefined();
    expect(w.fetch).not.toHaveBeenCalled();
  });
});
