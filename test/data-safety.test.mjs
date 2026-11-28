// Data safety: projects in the browser and imported project files must never lose work or run code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

const sq = (x0, y0, x1, y1) => ({ z: true, p: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] });
const ready = page => page.waitForFunction(() => typeof S === 'object' && S && S.glyphs);
async function importFile(page, data) {
  await page.setInputFiles('#fileIn', { name: 'p.glyphwerk.json', mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });
  await page.waitForFunction(() => document.getElementById('expMsg').textContent);
  return page.evaluate(() => document.getElementById('expMsg').textContent);
}
const drawH = page => page.evaluate(() => { S.glyphs.H = { c: [{ z: true, p: [P(50, 0), P(500, 0), P(500, 700), P(50, 700)] }], k: [], l: 0, r: 0, v: 1 }; changed('H'); });

test('markup in an imported project file is not run', async () => {
  const app = await openApp();
  try {
    const pay = k => `<img src=x onerror="window.__x=(window.__x||[]).concat('${k}')">`;
    const id = `"><img src=x onerror="window.__x=(window.__x||[]).concat('partid')">`;
    const msg = await importFile(app.page, {
      name: pay('name'), text: 'OH', strength: pay('strength'), ps: [{ tr: pay('ps.tr') }], fmt: { w: pay('fmt.w') },
      parts: { [id]: { name: pay('partname'), k: [] } },
      glyphs: { O: { c: [sq(50, 0, 500, 700)], l: pay('glyph.l') }, H: { c: [sq(50, 0, 500, 700)], u: [{ id, dx: 0, dy: 0 }] } },
    });
    assert.equal(msg, 'Projekt geladen.');
    // Show every inspector view that renders these fields.
    await app.page.evaluate(() => {
      for (const t of ['g', 's', 'k', 'p']) document.querySelector(`#inspTabs [data-tab="${t}"]`)?.click();
      active = 1; renderInsp(); setTool('kern'); pickedPair = { a: 'O', b: 'H' }; renderInsp(); setTool('brush');
    });
    await app.page.waitForTimeout(300);
    assert.deepEqual(await app.page.evaluate(() => window.__x || []), []);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a malformed project file loads cleaned up or is rejected, and the editor keeps working', async () => {
  const app = await openApp();
  try {
    await drawH(app.page);
    assert.match(await importFile(app.page, { glyphs: [1, 2] }), /Laden fehlgeschlagen/);
    assert.ok(await app.page.evaluate(() => !!S.glyphs.H), 'rejected file replaced the open project');

    await app.page.evaluate(() => document.getElementById('expMsg').textContent = '');
    const msg = await importFile(app.page, { glyphs: { A: { c: 'oops' }, B: null, C: { c: [{ z: true, p: [null, { x: 1, y: 1 }] }] } }, text: 12345, fmt: { lh: '1.3' } });
    assert.equal(msg, 'Projekt geladen.');
    // Editing after the import must not throw (it used to on every change).
    await app.page.evaluate(() => { S.glyphs.A.c.push({ z: true, p: [P(0, 0), P(400, 0), P(400, 700)] }); changed('A'); draw(); renderInsp(); buildTTF(); });
    assert.equal(await app.page.evaluate(() => fmt().lh), 1.3);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a damaged saved project is kept, not overwritten', async () => {
  const app = await openApp();
  try {
    await drawH(app.page);
    await app.page.evaluate(() => flush());
    const good = await app.page.evaluate(() => localStorage.getItem('glyphwerk.v1'));
    const bad = good.slice(0, -1);
    await app.page.evaluate(b => localStorage.setItem('glyphwerk.v1', b), bad);
    await app.page.reload(); await ready(app.page); await app.page.waitForTimeout(100);
    assert.ok(await app.page.isVisible('#fCorrupt'), 'no way to get the damaged data back');
    await app.page.evaluate(() => { S.name = 'Neu'; changed(null); flush(); });
    assert.equal(await app.page.evaluate(() => localStorage.getItem('glyphwerk.corrupt')), bad);
  } finally { await app.close(); }
});

test('the last edit is saved when the page is hidden or closed', async () => {
  const app = await openApp();
  try {
    await drawH(app.page);
    await app.page.reload(); await ready(app.page);   // well before the 900 ms autosave
    assert.ok(await app.page.evaluate(() => !!S.glyphs.H?.c.length));
  } finally { await app.close(); }
});
