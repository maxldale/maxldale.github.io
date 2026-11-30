/** @typedef {[key: string, start: number, end: number, quote: string]} HighlightPart */
/** @typedef {{ id: string, parts: HighlightPart[] }} SavedHighlight */
/** @typedef {{ parts: HighlightPart[], votes: number }} ReaderPassage */
/** @typedef {{ access_token: string }} Session */
/** @typedef {{ data: { session: Session | null }, error: Error | null }} AuthResult */

/**
 * @typedef {object} SupabaseBrowser
 * @property {(url: string, key: string) => { auth: {
 *   getSession: () => Promise<AuthResult>,
 *   signInAnonymously: (credentials: { options: { captchaToken: string } }) => Promise<AuthResult>
 * } }} createClient
 */

/**
 * @typedef {object} TurnstileOptions
 * @property {string} sitekey
 * @property {"auto"} retry
 * @property {(token: string) => void} callback
 * @property {(code: string) => boolean} error-callback
 * @property {() => void} expired-callback
 * @property {() => void} timeout-callback
 */

/**
 * @typedef {object} TurnstileBrowser
 * @property {(container: HTMLElement, options: TurnstileOptions) => string} render
 * @property {(widgetId: string) => void} remove
 */

const browserWindow = /** @type {Window & {
  supabase?: SupabaseBrowser,
  turnstile?: TurnstileBrowser
}} */ (window);
const { supabase } = browserWindow;
const highlightPanel = document.querySelector("#essay-highlights");
const essayBody = document.querySelector(".essay-body");

if (
  highlightPanel instanceof HTMLElement &&
  essayBody instanceof HTMLElement &&
  supabase &&
  window.CSS?.highlights &&
  window.Highlight
) {
  const panel = highlightPanel;
  const article = essayBody;
  const { url, publishableKey: supabasePublishableKey, siteKey } = readConfiguration(panel);

  const db = supabase.createClient(url, supabasePublishableKey);
  const show = requiredElement(panel, "#show-reader-highlights", HTMLInputElement);
  const readingCue = requiredElement(document, "#highlight-reading-cue", HTMLElement);
  const intro = requiredElement(panel, "#highlight-intro", HTMLElement);
  const counts = requiredElement(panel, "#highlight-counts", HTMLElement);
  const mine = requiredElement(panel, "#my-highlights", HTMLElement);
  const status = requiredElement(panel, "#highlight-status", HTMLElement);
  const action = requiredElement(panel, "#highlight-action", HTMLElement);
  const save = requiredElement(action, "button", HTMLButtonElement);
  const saveError = requiredElement(action, "#highlight-save-error", HTMLElement);
  const challenge = requiredElement(action, "#highlight-challenge", HTMLElement);
  const mineList = requiredElement(mine, "ul", HTMLUListElement);
  const readerList = requiredElement(counts, "ul", HTMLUListElement);
  const highlightsRegistry = window.CSS.highlights;

  /** @type {Map<string, HTMLParagraphElement>} */
  const blocks = new Map();
  /** @type {Map<string, number>} */
  const occurrences = new Map();

  /** @type {SavedHighlight | undefined} */
  let pending;
  let busy = false;
  let heatRequest = 0;
  /** @type {string | undefined} */
  let widget;

  await buildParagraphIndex();

  /** @param {number} votes */
  function highlightNameForVoteCount(votes) {
    if (votes >= 10) return 3;
    if (votes >= 5) return 2;
    if (votes >= 2) return 1;
    return 0;
  }

  async function buildParagraphIndex() {
    for (const block of article.querySelectorAll("p")) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(block.textContent ?? ""),
      );
      const hash = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const occurrence = (occurrences.get(hash) ?? 0) + 1;
      occurrences.set(hash, occurrence);
      blocks.set(`${hash}-${occurrence}`, block);
    }
  }

  /**
   * @param {"mine" | "passages" | "remove" | "save"} op
   * @param {{ id?: string, parts?: HighlightPart[] }} [body]
   * @param {string} [token]
   * @returns {Promise<unknown>}
   */
  async function request(op, body = {}, token) {
    const response = await fetch(`${url}/functions/v1/essay-highlights`, {
      method: "POST",
      headers: {
        apikey: supabasePublishableKey,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ op, ...body }),
    });
    /** @type {unknown} */
    const result = await response.json();

    if (!response.ok) {
      const message = result !== null && typeof result === "object" &&
        "error" in result && typeof result.error === "string" ? result.error : "";
      throw new Error(message || "Highlights are temporarily unavailable.");
    }

    return result;
  }

  /** @param {HighlightPart} part */
  function rangeFor([key, start, end]) {
    const block = blocks.get(key);
    if (!block || end > (block.textContent ?? "").length) return;

    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let offset = 0;
    let started = false;

    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!(node instanceof Text)) continue;
      const nextOffset = offset + node.length;
      if (!started && start < nextOffset) {
        range.setStart(node, start - offset);
        started = true;
      }
      if (started && end <= nextOffset) {
        range.setEnd(node, end - offset);
        return range;
      }
      offset = nextOffset;
    }
  }

  /** @param {Range[]} ranges */
  function jumpToPassage(ranges, personal = false) {
    const rects = ranges.flatMap((range) => Array.from(range.getClientRects()));
    if (!rects.length) return;

    const passage = new Highlight(...ranges);
    highlightsRegistry.delete("resonated-passage");
    highlightsRegistry.delete("resonated-my-passage");

    passage.priority = personal ? 2 : 0;
    highlightsRegistry.set(
      personal ? "resonated-my-passage" : "resonated-passage",
      passage,
    );

    const top = Math.min(...rects.map((rect) => rect.top));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    window.scrollTo({
      top: window.scrollY + (top + bottom - window.innerHeight) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  /** @param {boolean} hasPersonalHighlights */
  function placeHighlightPanel(hasPersonalHighlights) {
    const before = article.getBoundingClientRect();
    readingCue.hidden = hasPersonalHighlights;
    intro.hidden = hasPersonalHighlights;

    if (hasPersonalHighlights) {
      if (article.previousElementSibling !== panel) article.before(panel);
    } else if (article.nextElementSibling !== panel) {
      article.after(panel);
    }

    if (before.top < 0 && before.bottom > 0) {
      const offset = article.getBoundingClientRect().top - before.top;
      if (offset) window.scrollBy({ top: offset, behavior: "instant" });
    }
  }

  /** @param {string} token */
  async function loadMine(token) {
    const rows = /** @type {SavedHighlight[]} */ (await request("mine", {}, token));
    const highlights = new Highlight();
    highlights.priority = 1;

    mineList.replaceChildren();

    for (const { id, parts } of rows) {
      const ranges = parts.map(rangeFor);
      const canJump = ranges.length > 0 && ranges.every(isRange);
      if (canJump) ranges.forEach((range) => highlights.add(range));

      const item = document.createElement("li");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";

      const quote = parts.map((part) => part[3]).join(" ");
      if (canJump) {
        const jump = document.createElement("button");
        jump.type = "button";
        jump.textContent = quote;
        jump.onclick = () => jumpToPassage(ranges, true);
        item.append(jump, " ", remove);
      } else {
        item.append(`${quote} `, remove);
      }

      remove.onclick = async () => {
        remove.disabled = true;
        try {
          const currentToken = await getToken();
          await request("remove", { id }, currentToken);
          highlightsRegistry.delete("resonated-my-passage");
          await loadMine(currentToken);
          if (show.checked) await loadHeat();
          status.textContent = "Highlight removed.";
        } catch (error) {
          remove.disabled = false;
          status.textContent = errorMessage(error);
        }
      };

      mineList.append(item);
    }

    mine.hidden = !rows.length;
    highlightsRegistry.set("resonated-mine", highlights);
    placeHighlightPanel(rows.length > 0);
  }

  async function loadHeat() {
    const version = ++heatRequest;
    counts.hidden = true;
    highlightsRegistry.delete("resonated-passage");

    for (let level = 1; level <= 4; level++) {
      highlightsRegistry.delete(`resonated-${level}`);
    }

    if (!show.checked) return;

    try {
      const rows = /** @type {ReaderPassage[]} */ (await request("passages"));
      if (version !== heatRequest) return;

      const bins = Array.from({ length: 4 }, (_, index) => {
        const highlight = new Highlight();
        highlight.priority = index - 4;
        return highlight;
      });
      readerList.replaceChildren();

      for (const { parts, votes } of rows) {
        const ranges = parts.map(rangeFor);
        if (!ranges.length || !ranges.every(isRange)) continue;

        const bin = bins[highlightNameForVoteCount(votes)];
        ranges.forEach((range) => bin.add(range));

        const quote = ranges.map((range) => range.toString().trim()).join(" ");
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = `${votes} ${votes === 1 ? "reader" : "readers"} · ${quote}`;
        button.onclick = () => jumpToPassage(ranges);
        item.append(button);
        readerList.append(item);
      }

      bins.forEach((bin, index) =>
        highlightsRegistry.set(`resonated-${index + 1}`, bin),
      );
      counts.hidden = !readerList.childElementCount;
      status.textContent = readerList.childElementCount ? "" : "No reader highlights yet.";
    } catch (error) {
      if (version === heatRequest) status.textContent = errorMessage(error);
    }
  }

  /**
   * @param {Range} range
   * @returns {HighlightPart[]}
   */
  function selectionParts(range) {
    /** @type {HighlightPart[]} */
    const parts = [];

    for (const [key, block] of blocks) {
      if (!range.intersectsNode(block)) continue;

      const from = document.createRange();
      from.selectNodeContents(block);

      if (block.contains(range.startContainer)) {
        from.setEnd(range.startContainer, range.startOffset);
      }
      const start = block.contains(range.startContainer)
        ? from.toString().length
        : 0;

      if (block.contains(range.endContainer)) {
        from.setEnd(range.endContainer, range.endOffset);
      }
      const text = block.textContent ?? "";
      const end = block.contains(range.endContainer) ? from.toString().length : text.length;
      const quote = text.slice(start, end);
      if (quote.trim()) parts.push([key, start, end, quote]);
    }

    return parts;
  }

  function clearPendingSelection() {
    pending = undefined;
    action.hidden = true;
  }

  document.addEventListener("selectionchange", () => {
    if (busy) return;

    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return;

    const range = selection.getRangeAt(0);
    pending = undefined;

    if (
      article.contains(range.startContainer) &&
      article.contains(range.endContainer)
    ) {
      const parts = selectionParts(range);
      if (parts.length) {
        pending = { id: crypto.randomUUID(), parts };
        save.textContent = "This resonated";
      }
    }

    action.hidden = !pending;
  });

  document.addEventListener("pointerdown", (event) => {
    if (!busy && event.target instanceof Node && !action.contains(event.target)) {
      clearPendingSelection();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !busy) {
      clearPendingSelection();
    }
  });

  /** @param {string} message */
  function verificationError(message) {
    const { userAgent: ua, userAgentData, brave } = /** @type {Navigator & {
      userAgentData?: { mobile?: boolean, brands?: { brand: string }[] },
      brave?: unknown
    }} */ (navigator);
    const mobile =
      userAgentData?.mobile ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

    const chrome = userAgentData?.brands
      ? userAgentData.brands.some(
          ({ brand }) => brand === "Google Chrome",
        )
      : /\bChrome\//.test(ua) &&
        !/\b(?:Edg|OPR|Vivaldi|Electron|SamsungBrowser|YaBrowser)\//.test(ua) &&
        !brave;

    const hint =
      !mobile && chrome
        ? "Turnstile can fail in desktop Chrome on this site. Please try a different browser, such as Firefox."
        : "Please try again.";

    return new Error(`${message} ${hint}`);
  }

  async function getToken() {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    if (data.session) return data.session.access_token;

    const { turnstile } = browserWindow;
    if (!turnstile) {
      throw verificationError("Verification could not load.");
    }

    /** @type {number | undefined} */
    let verificationTimeout;
    /** @type {Promise<string>} */
    const verification = new Promise((resolve, reject) => {
      /** @param {string} message */
      const fail = (message) => reject(verificationError(message));
      verificationTimeout = window.setTimeout(() => {
        fail("Verification timed out.");
      }, 45_000);

      console.info(
        "[Essay Highlights] Starting Cloudflare Turnstile verification. Console messages from " +
          "normal?lang=… or challenges.cloudflare.com come from the widget iframe.",
      );

      let retryCount = 0;
      widget = turnstile.render(challenge, {
        sitekey: siteKey,
        retry: "auto",
        callback: resolve,
        "error-callback": (code) => {
          if (String(code) === "300030" && retryCount < 2) {
            retryCount += 1;
            return false;
          }

          fail(`Cloudflare Turnstile verification failed (code ${code}).`);
          return false;
        },
        "expired-callback": () => fail("Verification expired."),
        "timeout-callback": () => fail("Verification timed out."),
      });
    });
    const captchaToken = await verification.finally(() => {
      window.clearTimeout(verificationTimeout);
    });

    const result = await db.auth.signInAnonymously({
      options: { captchaToken },
    });
    if (result.error) throw result.error;
    if (!result.data.session) {
      throw new Error("Verification did not create a session. Please try again.");
    }
    return result.data.session.access_token;
  }

  save.onpointerdown = (event) => {
    if (event.pointerType === "mouse") event.preventDefault();
  };

  save.onclick = async () => {
    if (!pending || busy) return;

    const selection = pending;
    busy = save.disabled = true;
    save.textContent = "Saving…";
    status.textContent = "";
    saveError.textContent = "";

    try {
      const token = await getToken();
      await request("save", selection, token);
      clearPendingSelection();
      window.getSelection()?.removeAllRanges();
      status.textContent = "Highlight saved.";
      await Promise.allSettled([
        loadMine(token),
        ...(show.checked ? [loadHeat()] : []),
      ]);
    } catch (error) {
      const message = errorMessage(error);
      saveError.textContent = message;
      console.warn("[Essay highlights] Save failed:", message);
      save.textContent = "Try again";
    } finally {
      if (widget !== undefined) {
        browserWindow.turnstile?.remove(widget);
        widget = undefined;
      }
      busy = save.disabled = false;
      if (!pending) save.textContent = "This resonated";
    }
  };

  show.onchange = loadHeat;

  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      await loadMine(data.session.access_token);
    } else {
      placeHighlightPanel(false);
    }
  } catch (error) {
    placeHighlightPanel(false);
    status.textContent = errorMessage(error);
  } finally {
    panel.hidden = false;
  }
}

/** @param {HTMLElement} panel */
function readConfiguration(panel) {
  const { url, publishableKey, siteKey } = panel.dataset;
  if (!url || !publishableKey || !siteKey) {
    throw new Error("Essay highlights are missing required configuration.");
  }
  return { url, publishableKey, siteKey };
}

/**
 * @template {HTMLElement} T
 * @param {ParentNode} root
 * @param {string} selector
 * @param {{ new (): T }} elementType
 * @returns {T}
 */
function requiredElement(root, selector, elementType) {
  const element = root.querySelector(selector);
  if (!(element instanceof elementType)) {
    throw new Error(`Essay highlights are missing a required element: ${selector}.`);
  }
  return element;
}

/**
 * @param {Range | undefined} range
 * @returns {range is Range}
 */
function isRange(range) {
  return range !== undefined;
}

/** @param {unknown} error */
function errorMessage(error) {
  if (error && typeof error === "object" &&
    "message" in error && typeof error.message === "string") {
    return error.message;
  }

  return typeof error === "string" ? error : "Highlights are temporarily unavailable.";
}

export {};
