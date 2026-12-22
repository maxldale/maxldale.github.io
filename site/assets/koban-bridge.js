/* Fail-silent bridge wiring site + modal WASM bundles into maxldale.com. */
(function (global) {
  "use strict";

  const SITE_WASM_URL = "/koban-shell/maxldale_site.wasm";
  const MODAL_WASM_URL = "/minted/project_modal/project_modal.wasm";
  const THEME_CSS_URL = "/minted/site_theme/site_theme.css";
  const SITE_STATES = Object.freeze(["Home", "Memoirs", "Research"]);
  const SITE_EVENTS = Object.freeze({ reset: 0, step: 1, research: 2 });
  const MODAL_STATES = Object.freeze(["closed", "open", "inspecting"]);
  const MODAL_EVENTS = Object.freeze({ back: 0, close: 1, inspect: 2, open: 3 });

  function createWasmBridge(opts = {}) {
    const wasmUrl = opts.wasmUrl || MODAL_WASM_URL;
    const states = opts.states || MODAL_STATES;
    const events = opts.events || MODAL_EVENTS;
    const fetchImpl = opts.fetchImpl || (typeof global.fetch === "function" ? global.fetch.bind(global) : null);
    const instantiateImpl = opts.instantiateImpl || (typeof global.WebAssembly === "object" ? global.WebAssembly.instantiate.bind(global.WebAssembly) : null);
    let exportsApi = null;
    let stateCode = 0;
    const loadFsm = opts.lifecycleFsm || global.MaxldaleBridgeFsm || null;
    let loadState = loadFsm ? loadFsm.INITIAL_STATE : "idle";

    function advanceLoad(ev) {
      if (loadFsm && typeof loadFsm.tryStep === "function") {
        const res = loadFsm.tryStep(loadState, ev, loadFsm.defaultContext());
        if (res && res.ok) loadState = res.next;
        return loadState;
      }
      if (ev === "begin_load" && (loadState === "idle" || loadState === "fallback")) loadState = "loading";
      else if (ev === "load_ok" && loadState === "loading") loadState = "ready";
      else if (ev === "load_fail" && loadState === "loading") loadState = "fallback";
      else if (ev === "dispose" && loadState === "ready") loadState = "idle";
      return loadState;
    }

    const getState = () => stateCode;
    const getLoadState = () => loadState;
    const getStateName = () => states[stateCode] || String(stateCode);
    const syncElement = el => {
      if (el && el.dataset) el.dataset.kbnState = getStateName();
      return getStateName();
    };

    async function load() {
      if (exportsApi) return true;
      advanceLoad("begin_load");
      if (!fetchImpl || !instantiateImpl) { advanceLoad("load_fail"); return false; }
      try {
        const res = await fetchImpl(wasmUrl);
        if (!res || (typeof res.ok === "boolean" && !res.ok)) { advanceLoad("load_fail"); return false; }
        const result = await instantiateImpl(await res.arrayBuffer(), {});
        const inst = result && result.instance ? result.instance : result;
        exportsApi = inst && inst.exports ? inst.exports : null;
        if (!exportsApi) { advanceLoad("load_fail"); return false; }
        if (typeof exportsApi.initial === "function") stateCode = Number(exportsApi.initial()) || 0;
        advanceLoad("load_ok");
        return true;
      } catch (_err) {
        advanceLoad("load_fail");
        return false;
      }
    }

    function send(eventCode) {
      if (exportsApi && typeof exportsApi.step === "function") stateCode = Number(exportsApi.step(stateCode, eventCode)) || 0;
      else if (eventCode === events.close || eventCode === events.reset) stateCode = 0;
      else if (eventCode === events.open || eventCode === events.step) stateCode = (stateCode + 1) % states.length;
      advanceLoad(eventCode === events.close || eventCode === events.reset ? "reset" : "step");
      return stateCode;
    }

    function dispose() {
      exportsApi = null;
      stateCode = 0;
      return advanceLoad("dispose");
    }

    return {
      wasmUrl,
      load,
      getState,
      getLoadState,
      getStateName,
      send,
      step: () => send(events.open ?? events.step),
      reset: () => send(events.close ?? events.reset),
      dispose,
      syncElement,
    };
  }

  function autoMount(doc = global.document) {
    const has_doc = Boolean(doc && typeof doc.querySelector === "function"), host = has_doc ? doc.querySelector('[data-kbn-machine="project_modal"]') : null;
    const mp = global.MaxldaleBridgeMountPolicy;
    const decision = mp ? mp.tryStep(mp.INITIAL_STATE, mp.Event.Mount, { has_doc, has_host: Boolean(host) }).next : (!has_doc ? "no_doc" : host ? "mount" : "no_host");
    if (decision !== "mount") return null;
    const modal = createWasmBridge({ wasmUrl: MODAL_WASM_URL, states: MODAL_STATES, events: MODAL_EVENTS });
    const site = createWasmBridge({ wasmUrl: SITE_WASM_URL, states: SITE_STATES, events: SITE_EVENTS });
    modal.syncElement(host);
    void modal.load().then(() => modal.syncElement(host));
    void site.load();
    return { modal, site };
  }

  const api = { SITE_WASM_URL, MODAL_WASM_URL, THEME_CSS_URL, SITE_STATES, SITE_EVENTS, MODAL_STATES, MODAL_EVENTS, createWasmBridge, autoMount };
  global.MaxldaleKoban = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (global.document && !global.__MAXLDALE_NO_AUTO__) autoMount(global.document);
})(typeof window !== "undefined" ? window : globalThis);
