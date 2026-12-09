const MAX_PER_TYPE = 10;

function installHelpers() {
  if (window.__tt) return;
  const parse = c => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const ch = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const blend = (top, bottom, alpha) => ({ r: top.r * alpha + bottom.r * (1 - alpha), g: top.g * alpha + bottom.g * (1 - alpha), b: top.b * alpha + bottom.b * (1 - alpha) });
  const background = el => {
    for (let p = el; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.backgroundImage !== 'none') return null;
      const bg = parse(cs.backgroundColor);
      if (bg && bg.a > 0.9) return bg;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const opacity = el => { let o = 1; for (let p = el; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity); return o; };
  window.__tt = {
    contrast(el) {
      const bg = background(el);
      const fg = parse(getComputedStyle(el).color);
      if (!bg || !fg) return null;
      const seen = blend(fg, bg, fg.a * opacity(el));
      const [hi, lo] = [lum(seen), lum(bg)].sort((a, b) => b - a);
      return (hi + 0.05) / (lo + 0.05);
    },
    needed(el) {
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      const bold = Number(cs.fontWeight) >= 700;
      return size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    },
  };
}


function inPageAudit({ touch, maxPerType }) {
  const issues = [];
  const counts = {};
  const add = (type, el, detail) => {
    counts[type] = (counts[type] || 0) + 1;
    if (counts[type] <= maxPerType) issues.push({ type, element: describe(el), detail });
  };
  function describe(el) {
    if (!el || !el.tagName) return String(el);
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    const text = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${el.tagName.toLowerCase()}${id}${cls}${text ? ` "${text}"` : ''}`;
  }
  const isVisible = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const hasOwnText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  const INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[tabindex]:not([tabindex="-1"])';
  const all = [...document.body.querySelectorAll('*')].filter(isVisible);
  const viewportWidth = document.documentElement.clientWidth;

  const docWidth = document.scrollingElement.scrollWidth;
  if (docWidth > viewportWidth + 1) add('scroll-orizzontale', document.body, `contenuto largo ${docWidth}px su viewport ${viewportWidth}px`);

  const insideScroller = el => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if ((r.right > viewportWidth + 1 || r.left < -1) && !insideScroller(el)) {
      const parentOut = el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().right > viewportWidth + 1;
      if (!parentOut) add('fuori-viewport', el, `da x=${Math.round(r.left)} a x=${Math.round(r.right)}, viewport ${viewportWidth}px`);
    }
  }

  for (const el of all) {
    const cs = getComputedStyle(el);
    const clipsY = ['hidden', 'clip'].includes(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const clipsX = ['hidden', 'clip'].includes(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const ellipsis = cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
    if ((clipsY || clipsX || ellipsis) && el.innerText.trim()) {
      add('testo-tagliato', el, ellipsis ? 'troncato con puntini' : `contenuto ${el.scrollWidth}×${el.scrollHeight}px in box ${el.clientWidth}×${el.clientHeight}px`);
    }
  }

  const leaves = all.filter(el => el.matches(INTERACTIVE) || el.matches('img,svg,video,canvas') || hasOwnText(el)).slice(0, 500);
  for (let i = 0; i < leaves.length; i++) {
    for (let j = i + 1; j < leaves.length; j++) {
      const a = leaves[i], b = leaves[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) add('sovrapposizione', a, `si sovrappone a ${describe(b)} per ${Math.round(w)}×${Math.round(h)}px`);
    }
  }

  if (touch) {
    for (const el of all.filter(e => e.matches(INTERACTIVE))) {
      const r = el.getBoundingClientRect();
      const label = el.closest('label');
      const target = label && label.contains(el) ? label.getBoundingClientRect() : r;
      if (target.width < 44 || target.height < 44) add('area-tocco-piccola', el, `${Math.round(target.width)}×${Math.round(target.height)}px (minimo 44×44)`);
    }
    for (const el of all.filter(hasOwnText)) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 12) add('testo-piccolo', el, `${size}px`);
    }
  }

  for (const parent of new Set(all.map(el => el.parentElement).filter(Boolean))) {
    const kids = [...parent.children].filter(isVisible);
    if (kids.length < 2) continue;
    const cs = getComputedStyle(parent);
    const rects = kids.map(k => k.getBoundingClientRect());
    const isRow = cs.display.includes('flex') && !cs.flexDirection.startsWith('column') && cs.flexWrap === 'nowrap';
    if (isRow) {
      const centers = rects.map(r => r.top + r.height / 2);
      const spread = Math.max(...centers) - Math.min(...centers);
      const sameHeight = Math.max(...rects.map(r => r.height)) - Math.min(...rects.map(r => r.height)) < 2;
      if (spread > 0.5 && spread <= 6 && sameHeight) add('disallineato', parent, `elementi in riga con centri sfalsati di ${spread.toFixed(1)}px`);
      const firstLine = el => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? 1 : 3 });
        const node = walker.nextNode();
        if (!node) return null;
        const range = document.createRange();
        range.selectNodeContents(node);
        const r = range.getClientRects()[0];
        return r ? r.bottom - parseFloat(getComputedStyle(node.parentElement).fontSize) * 0.2 : null;
      };
      const baselines = kids.map(firstLine).filter(v => v !== null);
      const textKids = kids.filter(k => firstLine(k) !== null).map(k => parseFloat(getComputedStyle(k).fontSize));
      const sameFont = textKids.length > 1 && Math.max(...textKids) - Math.min(...textKids) < 1;
      if (baselines.length > 1 && sameFont) {
        const baseSpread = Math.max(...baselines) - Math.min(...baselines);
        if (baseSpread > 1 && baseSpread <= 8) add('testo-disallineato', parent, `testi sulla stessa riga con linea di base sfalsata di ${baseSpread.toFixed(1)}px`);
      }
      const tops = rects.map(r => r.top);
      const topSpread = Math.max(...tops) - Math.min(...tops);
      if (!sameHeight && topSpread > 0.5 && topSpread <= 6 && spread > 0.5) add('disallineato', parent, `elementi in riga con bordo superiore sfalsato di ${topSpread.toFixed(1)}px`);
    } else {
      const blocks = kids.filter(k => !getComputedStyle(k).display.startsWith('inline') && !k.matches('input,select,textarea,button'));
      const blockRects = blocks.map(k => k.getBoundingClientRect());
      const stacked = blocks.length > 1 && blockRects.every((r, i) => i === 0 || r.top >= blockRects[i - 1].bottom - 1);
      if (stacked) {
        const lefts = blockRects.map(r => r.left);
        const spread = Math.max(...lefts) - Math.min(...lefts);
        if (spread > 0.5 && spread <= 6) add('disallineato', parent, `elementi in colonna con margine sinistro sfalsato di ${spread.toFixed(1)}px`);
      }
    }
    const groups = {};
    for (const k of kids) {
      const first = typeof k.className === 'string' ? k.className.trim().split(/\s+/)[0] : '';
      if (!first) continue;
      (groups[k.tagName + '.' + first] ||= []).push(k);
    }
    for (const group of Object.values(groups)) {
      if (group.length < 2) continue;
      const paddings = group.map(k => getComputedStyle(k).padding);
      const common = paddings.sort((a, b) => paddings.filter(p => p === b).length - paddings.filter(p => p === a).length)[0];
      for (const k of group) {
        const p = getComputedStyle(k).padding;
        if (p !== common) add('spaziatura-incoerente', k, `padding ${p} contro ${common} degli elementi gemelli`);
      }
    }
  }

  for (const el of all.filter(e => hasOwnText(e) && !e.closest('[disabled],[aria-disabled=true]'))) {
    const ratio = window.__tt.contrast(el);
    const needed = window.__tt.needed(el);
    if (ratio && ratio < needed) add('contrasto-basso', el, `${ratio.toFixed(2)}:1, minimo ${needed}:1`);
  }

  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0) add('immagine-rotta', img, img.currentSrc || img.src);
    else if (isVisible(img) && img.naturalWidth) {
      const r = img.getBoundingClientRect();
      const ratio = (r.width / r.height) / (img.naturalWidth / img.naturalHeight);
      if (getComputedStyle(img).objectFit === 'fill' && (ratio > 1.05 || ratio < 0.95)) add('immagine-deformata', img, `proporzioni alterate di ${Math.round(Math.abs(1 - ratio) * 100)}%`);
    }
  }

  for (const [type, n] of Object.entries(counts)) {
    if (n > maxPerType) issues.push({ type, element: '…', detail: `altri ${n - maxPerType} casi non elencati` });
  }
  return issues;
}

export async function auditPage(page, { touch }) {
  await page.evaluate(installHelpers);
  return page.evaluate(inPageAudit, { touch, maxPerType: MAX_PER_TYPE });
}

export async function auditHover(page, maxElements = 30) {
  await page.evaluate(installHelpers);
  const targets = page.locator('a[href]:visible, button:visible, [role=button]:visible');
  const count = Math.min(await targets.count(), maxElements);
  const issues = [];
  for (let i = 0; i < count; i++) {
    const target = targets.nth(i);
    const before = await target.evaluate(el => window.__tt.contrast(el)).catch(() => null);
    if (!(await target.hover({ timeout: 1000 }).then(() => true).catch(() => false))) continue;
    const after = await target.evaluate(el => {
      const ratio = window.__tt.contrast(el);
      const id = el.id ? '#' + el.id : '';
      const text = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return { ratio, element: `${el.tagName.toLowerCase()}${id}${text ? ` "${text}"` : ''}` };
    }).catch(() => null);
    if (after?.ratio && after.ratio < 3 && (!before || before >= 3)) {
      issues.push({ type: 'hover-illeggibile', element: after.element, detail: `contrasto in hover ${after.ratio.toFixed(2)}:1 (a riposo ${before ? before.toFixed(2) : '?'}:1)` });
    }
  }
  await page.mouse.move(0, 0);
  return issues;
}

export async function auditFocus(page, maxTabs = 40) {
  const missing = [];
  const seen = new Set();
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const props = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderColor', 'backgroundColor', 'textDecorationLine'];
      const pick = () => { const cs = getComputedStyle(el); return props.map(p => cs[p]).join('|'); };
      const focused = pick();
      el.blur();
      const blurred = pick();
      el.focus({ focusVisible: true });
      const id = el.id ? '#' + el.id : '';
      const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 40);
      return { key: el.outerHTML.slice(0, 120), element: `${el.tagName.toLowerCase()}${id}${text ? ` "${text}"` : ''}`, visible: focused !== blurred };
    });
    if (!info || seen.has(info.key)) break;
    seen.add(info.key);
    if (!info.visible) missing.push(info.element);
  }
  return missing;
}
