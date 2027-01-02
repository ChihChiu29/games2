/**
 * DOM element picker and stable CSS selector generator for react-layout-editor.
 * Used only in dev edit mode (tree-shaken out of production builds).
 */

const IGNORED_CLASS_RE =
  /^(rle-|active$|hover$|focus$|focused$|open$|closed$|locked$|unlocked$|selected$|disabled$|dragging$|pressed$|visible$|hidden$|show$|hide$|is-|has-)/i;

const SCREEN_CLASS_RE =
  /(screen|page|view|home|menu|modal|dialog|overlay|cover|hub|panel|stage|scene)/i;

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
 * Find the nearest screen-level ancestor container to scope selectors
 * so shared class names (e.g. `.hub-banner-wrap`) never collide across screens.
 */
function findScreenScope(el) {
  let cur = el.parentElement;
  while (cur && !isRootContainer(cur)) {
    if (cur.dataset?.layoutScope) {
      const sel = `[data-layout-scope="${cssEscape(cur.dataset.layoutScope)}"]`;
      if (isUniqueSelector(sel)) return { el: cur, selector: sel };
    }
    const classes = getStableClasses(cur);
    for (const cls of classes) {
      if (SCREEN_CLASS_RE.test(cls)) {
        const sel = `.${cssEscape(cls)}`;
        if (isUniqueSelector(sel)) return { el: cur, selector: sel };
      }
    }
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

  // Prefer the most specific class (often the last semantic class like `hub-story` or `ch-card-1`)
  for (let i = classes.length - 1; i >= 0; i--) {
    const sel = `.${cssEscape(classes[i])}`;
    if (isUniqueSelector(sel)) return sel;
  }

  if (classes.length >= 2) {
    const combined = classes.slice(0, 2).map((c) => `.${cssEscape(c)}`).join('');
    if (isUniqueSelector(combined)) return combined;
  }

  // Fallback with nth-of-type among siblings
  const base = classes.length > 0 ? `.${cssEscape(classes[classes.length - 1])}` : tag;
  const parent = el.parentElement;
  if (!parent) return base;
  const sameTag = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
  if (sameTag.length > 1) {
    const idx = sameTag.indexOf(el) + 1;
    return `${tag}:nth-of-type(${idx})`;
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

  // 4. Try unscoped local if unique
  if (isUniqueSelector(local)) return local;

  // 5. Walk up parent chain until unique
  const parts = [local];
  let cur = el.parentElement;
  while (cur && !isRootContainer(cur) && parts.length < 6) {
    const parentPart = buildLocalPart(cur);
    parts.unshift(parentPart);
    const candidate = parts.join(' > ');
    if (isUniqueSelector(candidate)) return candidate;
    if (scope && scope.el === cur) break;
    cur = cur.parentElement;
  }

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
  const explicit = el.closest('[data-layout-id]');
  if (explicit && !isEditorNode(explicit) && !isRootContainer(explicit)) {
    return explicit;
  }

  const interactive = el.closest('button, a');
  if (interactive && !isEditorNode(interactive) && !isRootContainer(interactive)) {
    return interactive;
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
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.opacity === '0') continue;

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
