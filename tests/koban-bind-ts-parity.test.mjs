import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import * as mtp from "../koban_gen/memoirs_theme_policy.mjs";
import * as scp from "../koban_gen/sw_cache_policy.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readRepo = rel => fs.readFileSync(path.join(rootDir, rel), "utf8");

test("bind-ts memoirs_theme_policy matches memoirs.js theme resolve, toggle, and T shortcut gate", () => {
  assert.equal(mtp.KOBAN_BIND_SCHEMA, "atc.koban.bind-ts.v1");
  assert.equal(mtp.KOBAN_MODULE_NAME, "memoirs_theme_policy");
  assert.match(mtp.KOBAN_SOURCE_HASH, /^[0-9a-f]{64}$/);

  for (const storedBlack of [false, true]) {
    const r = mtp.tryStep(mtp.INITIAL_STATE, mtp.Event.Resolve, { ...mtp.defaultContext(), stored_black: storedBlack });
    assert.equal(r.next, storedBlack ? "black_label" : "default");
  }
  for (const isBlack of [false, true]) {
    const r = mtp.tryStep(mtp.INITIAL_STATE, mtp.Event.Toggle, { ...mtp.defaultContext(), is_black: isBlack });
    assert.equal(r.next, isBlack ? "default" : "black_label");
  }

  // Verify real memoirs.js keydown gating matches shortcut_gate across editable/dialog/modifier cases
  class FakeElement { constructor(tag, editable = false) { this.tagName = tag; this.editable = editable; } hasAttribute(n) { return n === "contenteditable" && this.editable; } }
  const docListeners = new Map();
  let curTheme = null;
  let dialogOpen = false;
  const rootEl = { getAttribute: () => curTheme, setAttribute: (_k, v) => { curTheme = v; }, removeAttribute: () => { curTheme = null; } };
  const doc = {
    documentElement: rootEl,
    querySelector: sel => (sel.includes("dialog") ? (dialogOpen ? {} : null) : null),
    addEventListener: (t, fn) => docListeners.set(t, fn),
  };
  const ctx = vm.createContext({
    document: doc, window: { location: { origin: "https://maxldale.com", pathname: "/" } },
    localStorage: { getItem: () => null, setItem: () => {} }, navigator: {}, Element: FakeElement,
  });
  vm.runInContext(readRepo("site/assets/memoirs.js"), ctx, { filename: "memoirs.js" });
  const onKey = docListeners.get("keydown");

  for (const [key, ctrl, prevented, target, open, expectAllow] of [
    ["t", false, false, new FakeElement("DIV"), false, true],
    ["T", false, false, new FakeElement("DIV"), false, true],
    ["x", false, false, new FakeElement("DIV"), false, false],
    ["t", true, false, new FakeElement("DIV"), false, false],
    ["t", false, true, new FakeElement("DIV"), false, false],
    ["t", false, false, new FakeElement("INPUT"), false, false],
    ["t", false, false, new FakeElement("DIV", true), false, false],
    ["t", false, false, new FakeElement("DIV"), true, false],
  ]) {
    curTheme = null;
    dialogOpen = open;
    onKey({ key, ctrlKey: ctrl, metaKey: false, altKey: false, defaultPrevented: prevented, target, preventDefault() {} });
    const res = mtp.tryStep(mtp.INITIAL_STATE, mtp.Event.ShortcutGate, {
      ...mtp.defaultContext(),
      is_t: key === "t" || key === "T", no_mod: !ctrl, not_prevented: !prevented,
      not_editable: !(target.tagName === "INPUT" || target.editable), no_dialog: !open,
    });
    assert.equal(res.next, expectAllow ? "allow_toggle" : "ignore");
    assert.equal(curTheme === "black-label", expectAllow);
  }
  assert.equal(mtp.tryStep(mtp.State.Default, mtp.Event.Toggle, mtp.defaultContext()).ok, false);
});

test("bind-ts sw_cache_policy matches public/sw.js isCacheable and request classification", () => {
  assert.equal(scp.KOBAN_BIND_SCHEMA, "atc.koban.bind-ts.v1");
  assert.equal(scp.KOBAN_MODULE_NAME, "sw_cache_policy");
  assert.match(scp.KOBAN_SOURCE_HASH, /^[0-9a-f]{64}$/);

  const ctx = vm.createContext({
    self: { location: { origin: "https://maxldale.com" }, addEventListener() {}, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    URL, Set, Promise, caches: { open: async () => ({}), keys: async () => [] }, fetch: async () => ({}), Response: { error: () => ({}) },
  });
  vm.runInContext(`${readRepo("public/sw.js")}\nthis.__sw = { isBypassedPath, isStaticAsset, isCacheable };`, ctx);
  const { isBypassedPath, isStaticAsset, isCacheable } = ctx.__sw;

  assert.equal(isBypassedPath("/api/x"), true);
  assert.equal(isBypassedPath("/memoirs/"), false);
  assert.equal(isStaticAsset("/memoirs.css"), true);
  assert.equal(isStaticAsset("/memoirs/"), false);

  const mk = ({ headers = {}, ...rest } = {}) => ({ ok: true, status: 200, redirected: false, type: "basic", headers: new Map(Object.entries(headers)), ...rest });
  for (const res of [
    mk(),
    mk({ status: 404 }),
    mk({ headers: { "set-cookie": "a=1" } }),
    mk({ headers: { "cache-control": "no-store" } }),
    mk({ headers: { vary: "Authorization" } }),
  ]) {
    const h = res.headers;
    const f = scp.tryStep(scp.INITIAL_STATE, scp.Event.CheckResponse, {
      ...scp.defaultContext(),
      ok_200_basic: res.ok && res.status === 200 && !res.redirected && res.type === "basic",
      no_set_cookie: !h.get("set-cookie"),
      cc_cacheable: !/\b(no-store|private)\b/.test((h.get("cache-control") || "").toLowerCase()),
      vary_safe: !/(?:^|,)\s*(\*|authorization|cookie)\s*(?:,|$)/.test((h.get("vary") || "").toLowerCase()),
    });
    assert.equal(f.next === "cacheable", isCacheable(res));
  }

  assert.equal(scp.tryStep(scp.INITIAL_STATE, scp.Event.ClassifyReq, { ...scp.defaultContext(), is_get: false }).next, "network_only");
  assert.equal(scp.tryStep(scp.INITIAL_STATE, scp.Event.ClassifyReq, { ...scp.defaultContext(), is_bypassed: true, is_static: true }).next, "bypass");
  assert.equal(scp.tryStep(scp.INITIAL_STATE, scp.Event.ClassifyReq, { ...scp.defaultContext(), is_navigate: true }).next, "nav_net_first");
  assert.equal(scp.tryStep(scp.INITIAL_STATE, scp.Event.ClassifyReq, { ...scp.defaultContext(), is_static: true }).next, "static_cache_first");
});

test("bind-ts generated modules satisfy <=110L, zero empty catch, and zero double-eight", () => {
  for (const rel of ["koban_gen/memoirs_theme_policy.mjs", "koban_gen/sw_cache_policy.mjs"]) {
    const src = readRepo(rel);
    assert.ok(src.trimEnd().split(/\r?\n/).length <= 110);
    assert.equal(/catch\s*\{\s*\}/.test(src), false);
    assert.equal(src.includes("8" + "8"), false);
  }
});
