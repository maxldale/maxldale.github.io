import assert from "node:assert/strict";
import crypto from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const readRepo = rel => readFileSync(join(ROOT, rel), "utf8");
const sha256 = buf => crypto.createHash("sha256").update(buf).digest("hex");
const {
  SITE_WASM_URL, MODAL_WASM_URL, THEME_CSS_URL,
  SITE_STATES, SITE_EVENTS, MODAL_STATES, MODAL_EVENTS,
  createWasmBridge,
} = require("../site/assets/koban-bridge.js");

test("maxldale koban-shell emit receipt matches disk and koban-bridge passes hygiene", () => {
  const src = readRepo("site/assets/koban-bridge.js");
  assert.ok(src.trimEnd().split(/\r?\n/).length <= 110);
  assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b|document\.write\b/.test(src), false);
  assert.equal(src.includes("8" + "8"), false);
  assert.equal(src.includes("/" + "Users" + "/"), false);

  const siteReceipt = JSON.parse(readRepo("site/koban-shell/maxldale_site.site.emit.json"));
  assert.equal(siteReceipt.schema, "atc.emit.v1");
  for (const f of siteReceipt.files) {
    const buf = readFileSync(join(ROOT, "site/koban-shell", f.file));
    assert.equal(buf.length, f.bytes, `${f.file} byte drift`);
    assert.equal(sha256(buf), f.sha256, `${f.file} sha256 drift`);
  }

  const modalReceipt = JSON.parse(readRepo("minted/project_modal/project_modal.wasm-ui.emit.json"));
  const modalFile = modalReceipt.files.find(f => f.file === "project_modal.wasm");
  assert.equal(sha256(readFileSync(join(ROOT, MODAL_WASM_URL.slice(1)))), modalFile.sha256);

  const cssReceipt = JSON.parse(readRepo("minted/site_theme/site_theme.style.emit.json"));
  const cssFile = cssReceipt.files.find(f => f.file === "site_theme.css");
  assert.equal(sha256(readFileSync(join(ROOT, THEME_CSS_URL.slice(1)))), cssFile.sha256);

  const html = readRepo("site/pages/index.html");
  assert.ok(html.includes('data-kbn-machine="project_modal"'));
  assert.ok(html.includes('src="/koban-bridge.js"'));
});

test("koban-bridge instantiates real maxldale_site.wasm and project_modal.wasm and fails silently offline", async () => {
  const loadBuf = rel => {
    const raw = readFileSync(join(ROOT, rel));
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  };

  const site = createWasmBridge({
    wasmUrl: SITE_WASM_URL, states: SITE_STATES, events: SITE_EVENTS,
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => loadBuf("site/koban-shell/maxldale_site.wasm") }),
  });
  assert.equal(await site.load(), true);
  assert.equal(site.getStateName(), "Home");
  assert.equal(site.step(), 1);
  assert.equal(site.getStateName(), "Memoirs");
  assert.equal(site.send(SITE_EVENTS.research), 2);
  assert.equal(site.getStateName(), "Research");
  assert.equal(site.reset(), 0);

  const modal = createWasmBridge({
    wasmUrl: MODAL_WASM_URL, states: MODAL_STATES, events: MODAL_EVENTS,
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => loadBuf("minted/project_modal/project_modal.wasm") }),
  });
  assert.equal(await modal.load(), true);
  assert.equal(modal.getStateName(), "closed");
  assert.equal(modal.step(), 1);
  assert.equal(modal.getStateName(), "open");
  assert.equal(modal.send(MODAL_EVENTS.inspect), 2);
  assert.equal(modal.getStateName(), "inspecting");
  assert.equal(modal.send(MODAL_EVENTS.back), 1);
  assert.equal(modal.reset(), 0);
  const host = { dataset: {} };
  modal.syncElement(host);
  assert.equal(host.dataset.kbnState, "closed");

  const offline = createWasmBridge({ fetchImpl: async () => { throw new Error("offline"); } });
  assert.equal(await offline.load(), false);
  assert.equal(offline.step(), 1);
  assert.equal(offline.reset(), 0);

  assert.ok(existsSync(join(ROOT, "dist/koban-bridge.js")));
  assert.ok(existsSync(join(ROOT, "dist/koban-shell/maxldale_site.wasm")));
  assert.ok(existsSync(join(ROOT, "dist/minted/project_modal/project_modal.wasm")));
  assert.ok(readRepo("dist/index.html").includes('src="/koban-bridge.js"'));
});
