import path from 'node:path';

const PAD = 6;

async function bringIntoViewVertically(page, box) {
  await page.evaluate(({ top, height }) => {
    const viewport = window.innerHeight;
    if (top >= 0 && top + height <= viewport) return;
    window.scrollTo({ left: window.scrollX, top: window.scrollY + top - Math.max(16, (viewport - height) / 3), behavior: 'instant' });
  }, { top: box.y, height: box.height });
}

export async function markElement(page, target, label, file, { note } = {}) {
  const locator = typeof target === 'string' ? page.locator(target) : target;
  const first = await locator.first().boundingBox();
  if (!first) throw new Error(`mark ${label}: nessun elemento visibile per il locator`);
  await bringIntoViewVertically(page, first);

  const boxes = [];
  for (const item of (await locator.all()).slice(0, 5)) {
    const box = await item.boundingBox();
    if (box) boxes.push(box);
  }

  await page.evaluate(({ boxes, label, note, pad }) => {
    const layer = document.createElement('div');
    layer.id = '__tt-mark';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const viewportArea = window.innerWidth * window.innerHeight;
    for (const b of boxes) {
      const big = b.width * b.height > viewportArea * 0.15;
      const frame = document.createElement('div');
      frame.style.cssText = `position:fixed;left:${b.x - pad}px;top:${b.y - pad}px;width:${b.width + pad * 2}px;height:${b.height + pad * 2}px;border:3px dashed #e0115f;border-radius:6px;background:${big ? 'transparent' : 'rgba(224,17,95,.10)'};box-shadow:0 0 0 2px #fff`;
      layer.appendChild(frame);
    }
    const b = boxes[0];
    const tag = document.createElement('div');
    tag.textContent = note ? `${label} · ${note}` : label;
    const above = b.y - pad - 34 > 0;
    const left = Math.min(Math.max(4, b.x - pad), window.innerWidth - 40);
    tag.style.cssText = `position:fixed;left:${left}px;top:${above ? b.y - pad - 34 : b.y + b.height + pad + 6}px;max-width:${window.innerWidth - left - 8}px;background:#e0115f;color:#fff;font:700 13px/1.3 -apple-system,sans-serif;padding:6px 10px;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,.25)`;
    layer.appendChild(tag);
    document.body.appendChild(layer);
  }, { boxes, label, note, pad: PAD });

  const preview = path.join(path.dirname(file), 'vista', path.basename(file));
  await page.screenshot({ path: file, animations: 'disabled' });
  await page.screenshot({ path: preview, animations: 'disabled', scale: 'css' });
  await page.evaluate(() => document.getElementById('__tt-mark')?.remove());
  return { file, preview };
}
