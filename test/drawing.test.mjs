// Drawing on iPad: Pencil, finger and a resting palm, simulated with pointer events on the canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

// Dispatch pointer events at canvas coordinates (relative to the canvas centre).
const ptr = (page, type, pointerType, id, dx, dy) => page.evaluate(([type, pointerType, id, dx, dy]) => {
  const r = cv.getBoundingClientRect();
  cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType, isPrimary: true, pressure: .5, bubbles: true, cancelable: true,
    clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 + dy }));
}, [type, pointerType, id, dx, dy]);
async function stroke(page, pointerType, id, from = -40, to = 40) {
  await ptr(page, 'pointerdown', pointerType, id, 0, from);
  for (let y = from; y <= to; y += 10) await ptr(page, 'pointermove', pointerType, id, 0, y);
  await ptr(page, 'pointerup', pointerType, id, 0, to);
}
const state = page => page.evaluate(() => ({ strokes: (S.glyphs.H?.k || []).length, undo: undoS.length, active, view: { ...view } }));

test('without a Pencil, a finger draws', async () => {
  const app = await openApp();
  try {
    await stroke(app.page, 'touch', 1);
    const s = await state(app.page);
    assert.equal(s.strokes, 1);
    assert.equal(s.undo, 1);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('once a Pencil is seen, a finger no longer draws', async () => {
  const app = await openApp();
  try {
    await stroke(app.page, 'pen', 1);
    await stroke(app.page, 'touch', 2);
    assert.equal((await state(app.page)).strokes, 1);
  } finally { await app.close(); }
});

test('a palm landing during a Pencil stroke does not cancel it', async () => {
  const app = await openApp();
  try {
    await stroke(app.page, 'pen', 1);                  // the app now knows a Pencil
    const before = await state(app.page);
    await ptr(app.page, 'pointerdown', 'pen', 1, 0, -40);
    await ptr(app.page, 'pointermove', 'pen', 1, 0, -20);
    await ptr(app.page, 'pointerdown', 'touch', 7, 150, 200);   // palm
    await ptr(app.page, 'pointermove', 'touch', 7, 120, 260);
    for (let y = -10; y <= 40; y += 10) await ptr(app.page, 'pointermove', 'pen', 1, 0, y);
    await ptr(app.page, 'pointerup', 'pen', 1, 0, 40);
    await ptr(app.page, 'pointerup', 'touch', 7, 120, 260);
    const after = await state(app.page);
    assert.equal(after.strokes, before.strokes + 1);
    assert.equal(after.undo, before.undo + 1);
    assert.deepEqual(after.view, before.view);
  } finally { await app.close(); }
});

test('a palm resting before the Pencil lands is taken back', async () => {
  const app = await openApp();
  try {
    await stroke(app.page, 'pen', 1);
    const before = await state(app.page);
    await ptr(app.page, 'pointerdown', 'touch', 7, 150, 200);   // palm pans the view
    await ptr(app.page, 'pointermove', 'touch', 7, 100, 300);
    await stroke(app.page, 'pen', 2);
    await ptr(app.page, 'pointerup', 'touch', 7, 100, 300);
    const after = await state(app.page);
    assert.deepEqual(after.view, before.view);
    assert.equal(after.strokes, before.strokes + 1);
  } finally { await app.close(); }
});

test('an empty project opens at writing size', async () => {
  const app = await openApp();
  try {
    const h = await app.page.evaluate(() => (CAP * view.s) / cv.getBoundingClientRect().height);
    assert.ok(h > 0.25, `capital height is only ${(h * 100).toFixed(1)} % of the canvas`);
  } finally { await app.close(); }
});

test('a changing save status does not move the canvas', async () => {
  const app = await openApp();
  try {
    const top = () => app.page.evaluate(() => cv.getBoundingClientRect().top);
    await app.page.evaluate(() => setStatus('Auf diesem Gerät gespeichert'));
    const a = await top();
    await app.page.evaluate(() => setStatus('Ändert…'));
    assert.equal(await top(), a);
  } finally { await app.close(); }
});
