/**
 * DOM element picker and stable CSS selector generator for react-layout-editor.
 * Used only in dev edit mode (tree-shaken out of production builds).
 */

const IGNORED_CLASS_RE =
  /^(rle-|active$|hover$|focus$|focused$|open$|closed$|locked$|unlocked$|selected$|disabled$|dragging$|pressed$|visible$|hidden$|show$|hide$|is-|has-)/i;

const UTILITY_CLASS_RE =
  /^(size-|variant-|btn-|col-|row-|flex$|grid$|gap-|p-|px-|py-|m-|mx-|my-|w-|h-|text-|bg-|border-|rounded|shadow)/i;

const SCREEN_CLASS_RE =
  /(screen|page|view|home|menu|modal|dialog|cover|hub|chapter|minigame|scene)/i;

const SLOT_CLASS_RE =
  /(^|-)(stage|slot|top|bottom|left|right|hud|bar|wrap|wrapper|inner|outer|content|container|viewport|frame)$/i;

function cssEscape(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return String(value).replace(/([^\w-])/g, '\\$1');
}

function getStableClasses(el) {
  if (!el || !el.classList) return [];
  const out = [];
  for (const cls of el.classList) {
    if (!cls || IGNORED_CLASS_RE.test(cls)) continue;
    // Skip CSS-module-like random hash suffixes if there are cleaner classes,
    // but keep normal semantic classes.
    out.push(cls);
  }
  return out;
}

function isUniqueSelector(sel) {
  if (!sel || typeof document === 'undefined') return false;
  try {
    return document.querySelectorAll(sel).length === 1;
  } catch {
    return false;
  }
}

function isEditorNode(el) {
  if (!el || el.nodeType !== 1) return true;
  if (el.closest('.rle-root, .rle-pin-toggle')) return true;
  return false;
}

function isRootContainer(el) {
  if (!el || el.nodeType !== 1) return true;
  const tag = el.tagName.toLowerCase();
  if (tag === 'html' || tag === 'body' || tag === 'head' || tag === 'script' || tag === 'style') {
    return true;
  }
  if (el.id === 'root' || el.id === 'app' || el.id === '__next') return true;
  return false;
}

/**
 * Find the outermost screen-level ancestor container to scope selectors
 * so shared class names / HUD slots never collide across screens.
 * If no ancestor carries a screen class (e.g. shared HUD slots mounted as
 * siblings of the active screen inside a stage container), falls back to
 * scoping the nearest stage ancestor via CSS `:has(<sibling-screen>)`.
 */
function findScreenScope(el) {
  let cur = el.parentElement;
  let best = null;
  while (cur && !isRootContainer(cur)) {
    if (cur.dataset?.layoutScope) {
      const sel = `[data-layout-scope="${cssEscape(cur.dataset.layoutScope)}"]`;
      if (isUniqueSelector(sel)) return { el: cur, selector: sel };
    }
    const classes = getStableClasses(cur);
    for (const cls of classes) {
      if (SCREEN_CLASS_RE.test(cls) && !SLOT_CLASS_RE.test(cls)) {
        const sel = `.${cssEscape(cls)}`;
        if (isUniqueSelector(sel)) {
          best = { el: cur, selector: sel };
          break;
        }
      }
    }
    cur = cur.parentElement;
  }
  if (best) return best;

  // Fallback for shared HUD slots mounted alongside a sibling screen view:
  // scope the ancestor container with `:has(.active-screen)`
  const findScreenClassOn = (node) => {
    if (!node || node.nodeType !== 1 || isEditorNode(node)) return null;
    if (node.dataset?.layoutScope) {
      const sel = `[data-layout-scope="${cssEscape(node.dataset.layoutScope)}"]`;
      if (isUniqueSelector(sel)) return sel;
    }
    for (const cls of getStableClasses(node)) {
      if (SCREEN_CLASS_RE.test(cls) && !SLOT_CLASS_RE.test(cls)) {
        const sel = `.${cssEscape(cls)}`;
        if (isUniqueSelector(sel)) return sel;
      }
    }
    return null;
  };

  let childBranch = el;
  cur = el.parentElement;
  while (cur && !isRootContainer(cur)) {
    const curClasses = getStableClasses(cur);
    const curPart =
      cur.id && cur.id !== 'root' && cur.id !== 'app'
        ? `#${cssEscape(cur.id)}`
        : curClasses.length > 0
          ? `.${cssEscape(curClasses[curClasses.length - 1])}`
          : null;

    if (curPart && isUniqueSelector(curPart)) {
      for (const sibling of cur.children) {
        if (sibling === childBranch || isEditorNode(sibling)) continue;
        let siblingScreenSel = findScreenClassOn(sibling);
        if (!siblingScreenSel) {
          for (const grandChild of sibling.children) {
            siblingScreenSel = findScreenClassOn(grandChild);
            if (siblingScreenSel) break;
          }
        }
        if (siblingScreenSel) {
          const scopeSel = `${curPart}:has(${siblingScreenSel})`;
          if (isUniqueSelector(scopeSel)) {
            return { el: cur, selector: scopeSel };
          }
        }
      }
    }
    childBranch = cur;
    cur = cur.parentElement;
  }

  return null;
}

function buildLocalPart(el) {
  if (el.dataset?.layoutId) {
    return `[data-layout-id="${cssEscape(el.dataset.layoutId)}"]`;
  }
  if (el.id && el.id !== 'root' && el.id !== 'app') {
    return `#${cssEscape(el.id)}`;
  }

  const tag = el.tagName.toLowerCase();
  const classes = getStableClasses(el);
  const semanticClasses = classes.filter((c) => !UTILITY_CLASS_RE.test(c));
  const preferredClasses = semanticClasses.length > 0 ? semanticClasses : classes;

  // Prefer the most specific semantic class first
  for (let i = preferredClasses.length - 1; i >= 0; i--) {
    const sel = `.${cssEscape(preferredClasses[i])}`;
    if (isUniqueSelector(sel)) return sel;
  }

  if (preferredClasses.length >= 2) {
    const combined = preferredClasses.slice(0, 2).map((c) => `.${cssEscape(c)}`).join('');
    if (isUniqueSelector(combined)) return combined;
  }

  if (classes.length >= 2) {
    const combined = classes.slice(0, 2).map((c) => `.${cssEscape(c)}`).join('');
    if (isUniqueSelector(combined)) return combined;
  }

  // Fallback with nth-of-type among siblings, preserving semantic class when available
  const base =
    preferredClasses.length > 0
      ? `.${cssEscape(preferredClasses[preferredClasses.length - 1])}`
      : tag;
  const parent = el.parentElement;
  if (!parent) return base;
  const sameTag = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
  if (sameTag.length > 1) {
    const idx = sameTag.indexOf(el) + 1;
    return base === tag ? `${tag}:nth-of-type(${idx})` : `${tag}${base}:nth-of-type(${idx})`;
  }
  return base;
}

/**
 * Generate a clean, stable, unique CSS selector for a DOM element.
 */
export function generateSelector(el) {
  if (!el || isRootContainer(el)) return null;

  // 1. Explicit data-layout-id wins unconditionally
  if (el.dataset?.layoutId) {
    const sel = `[data-layout-id="${cssEscape(el.dataset.layoutId)}"]`;
    if (isUniqueSelector(sel)) return sel;
  }

  // 2. Explicit unique #id
  if (el.id && el.id !== 'root' && el.id !== 'app') {
    const sel = `#${cssEscape(el.id)}`;
    if (isUniqueSelector(sel)) return sel;
  }

  const scope = findScreenScope(el);
  const local = buildLocalPart(el);

  // 3. Try scoped selector first (prevents cross-screen collisions)
  if (scope && scope.el !== el) {
    const scoped = `${scope.selector} ${local}`;
    if (isUniqueSelector(scoped)) return scoped;
  }

  // 4. Walk up parent chain within scope (or globally) until unique
  const parts = [local];
  let cur = el.parentElement;
  while (cur && !isRootContainer(cur) && parts.length < 6) {
    if (scope && scope.el === cur) {
      parts.unshift(scope.selector);
      const candidate = parts.join(' > ');
      if (isUniqueSelector(candidate)) return candidate;
      break;
    }
    const parentPart = buildLocalPart(cur);
    parts.unshift(parentPart);
    const chain = parts.join(' > ');
    if (scope && scope.el !== el) {
      const scopedChain = `${scope.selector} ${chain}`;
      if (isUniqueSelector(scopedChain)) return scopedChain;
    }
    if (isUniqueSelector(chain)) return chain;
    cur = cur.parentElement;
  }

  // 5. Try unscoped local if unique
  if (isUniqueSelector(local)) return local;

  // 6. Final fallback: full nth-child path from nearest root
  const fullParts = [];
  cur = el;
  while (cur && !isRootContainer(cur) && fullParts.length < 8) {
    const tag = cur.tagName.toLowerCase();
    const parent = cur.parentElement;
    if (parent) {
      const idx = Array.from(parent.children).indexOf(cur) + 1;
      fullParts.unshift(`${tag}:nth-child(${idx})`);
    } else {
      fullParts.unshift(tag);
    }
    const candidate = fullParts.join(' > ');
    if (isUniqueSelector(candidate)) return candidate;
    cur = parent;
  }

  return fullParts.join(' > ') || null;
}

/**
 * Resolve a raw hit element to the most intuitive editable target:
 * - Skips SVG internals, decorative aria-hidden children, and button inner labels.
 */
export function resolveEditableElement(rawEl) {
  if (!rawEl || isEditorNode(rawEl) || isRootContainer(rawEl)) return null;

  let el = rawEl;

  // Step out of SVG internal nodes (<textPath>, <text>, <path>, <g>, etc.)
  if (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg') {
    const svg = el.closest('svg');
    if (svg) el = svg;
  }

  // If inside a button or link (e.g. clicking an icon or label inside a card button),
  // prefer the button/link itself unless an inner element explicitly has data-layout-id.
  const interactive = el.closest('button, a');
  const validInteractive =
    interactive && !isEditorNode(interactive) && !isRootContainer(interactive) ? interactive : null;

  const explicit = el.closest('[data-layout-id]');
  if (explicit && !isEditorNode(explicit) && !isRootContainer(explicit)) {
    if (!validInteractive || validInteractive.contains(explicit)) {
      return explicit;
    }
  }

  if (validInteractive) {
    return validInteractive;
  }

  // Step out of decorative aria-hidden="true" children (e.g. banner bg img / svg)
  while (
    el &&
    el.parentElement &&
    !isRootContainer(el.parentElement) &&
    el.getAttribute('aria-hidden') === 'true'
  ) {
    el = el.parentElement;
  }

  if (isEditorNode(el) || isRootContainer(el)) return null;
  return el;
}

function isEffectivelyHidden(el) {
  let cur = el;
  while (cur && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      Number(style.opacity) === 0
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

/**
 * Pick the topmost real DOM element at viewport coordinates (x, y),
 * ignoring the layout editor overlay and root containers.
 */
export function pickElementAtPoint(x, y) {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
    return null;
  }
  const stack = document.elementsFromPoint(x, y);
  let fallback = null;
  for (const el of stack) {
    if (isEditorNode(el) || isRootContainer(el)) continue;
    if (isEffectivelyHidden(el)) continue;

    const resolved = resolveEditableElement(el);
    if (!resolved) continue;
    const r = resolved.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;

    // Skip full-viewport backgrounds/stages so foreground elements (even with pointer-events: none) win
    const isFullViewport =
      r.width >= window.innerWidth * 0.92 && r.height >= window.innerHeight * 0.85;
    if (isFullViewport) {
      if (!fallback && resolved.tagName.toLowerCase() !== 'canvas') {
        fallback = resolved;
      }
      continue;
    }
    return resolved;
  }
  return fallback;
}

/**
 * Build a short human-readable label for a selector or DOM element.
 */
export function getElementLabel(el, selector) {
  if (el) {
    if (el.dataset?.layoutLabel) return el.dataset.layoutLabel;
    if (el.dataset?.layoutId) return el.dataset.layoutId;
    const aria = el.getAttribute('aria-label');
    if (aria && aria.length <= 28) return aria;
    const classes = getStableClasses(el);
    if (classes.length > 0) return `.${classes[classes.length - 1]}`;
    return el.tagName.toLowerCase();
  }
  if (!selector) return '';
  const parts = selector.trim().split(/\s+/);
  return parts[parts.length - 1] || selector;
}

/**
 * Return the next editable parent element (for "↑ Parent" toolbar navigation).
 */
export function getEditableParent(el) {
  if (!el) return null;
  const parent = el.parentElement;
  if (!parent || isRootContainer(parent) || isEditorNode(parent)) return null;
  return parent;
}
