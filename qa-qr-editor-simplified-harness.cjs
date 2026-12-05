/**
 * r36: QR editor -- Normal-mode contract (Section 6 of the release brief).
 *
 * The canvas drag/resize/select/align system already existed and is not
 * gated by expertOnly (verified: pointerdown/pointermove/keydown listeners
 * are attached unconditionally in JS, and #labelCanvasAlign/Rotate/
 * Duplicate live outside any expertOnly wrapper) -- so Normal-mode users
 * could already select, drag, resize and align the QR directly on the
 * canvas. What was missing, and what this locks in:
 *  - QR resize is hard-locked to a 1:1 aspect ratio (never deformable into
 *    a rectangle), with a real minimum printable size.
 *  - The editor preserves coordinates outside the sticker. Output clips to
 *    the sticker and the print route rejects a QR crossing its edge.
 *  - A visible "which element is selected" indicator exists outside the
 *    expertOnly element dropdown, so a Normal-mode user has explicit
 *    confirmation they are editing the QR, not a silent/invisible default.
 *  - X/Y/width/height/QR margin numeric fields stay Advanced-only.
 */
const assert = require('assert');
const fs = require('fs');

const vm = require('node:vm');
const app = fs.readFileSync('app.js', 'utf8');
const editor = fs.readFileSync('universal-label-editor.js', 'utf8');
const sandbox = {};
vm.runInNewContext(fs.readFileSync('universal-label-canvas.js', 'utf8'), sandbox);
const engine = sandbox.CLICK360_UNIVERSAL_LABEL_CANVAS;
const paper = engine.normalizePaper({ widthMm:40, heightMm:25 });
const qr = { id:'qa-qr', type:'qr', visible:true, xMm:5, yMm:4, rotation:25, widthMm:14, heightMm:14, layoutVersion:2, freePlacement:true };
const resized = { ...qr, ...engine.resizeFromCorner(qr, -100, -100, Math.round) };
assert(resized.widthMm === resized.heightMm && resized.widthMm >= 2,
  'drag resize uses a minimum canonical square, preserving a 1:1 aspect ratio');
assert(app.includes('element.height = Math.max(isQr ? 90 : 8') && app.includes('element.height = element.width'),
  'advanced numerical QR inputs keep their size minimum and link width and height');
const outside = engine.normalizeDocument({ paper, objects:[{ ...qr, xMm:-4 }] });
assert.equal(outside.objects[0].xMm, -4, 'editing must keep exterior coordinates');
assert.equal(engine.objectsOutsidePaper(outside)[0].id, 'qa-qr');
assert(app.includes("code:'label-qr-outside'") && editor.includes("outside.some((object) => object.type === 'qr')"),
  'the output paths reject a cropped QR without rewriting the original coordinates');

// ── Simple mode: a visible selected-element indicator exists outside the expertOnly dropdown ──
const indicatorIdx = app.indexOf('id="labelSelectedElementIndicator"');
assert(indicatorIdx !== -1, 'a selected-element indicator must exist for Normal-mode users');
const indicatorLine = app.slice(app.lastIndexOf('<p', indicatorIdx), app.indexOf('>', indicatorIdx) + 1);
assert(!indicatorLine.includes('expertOnly'), 'the selected-element indicator must be visible in Simple mode, not hidden behind expertOnly');
assert(app.includes('indicator.textContent = `Elemento seleccionado: ${elementSelect.options[elementSelect.selectedIndex]?.textContent || key}`;'),
  'the indicator must update live as the canvas selection changes');

// ── Advanced-only numeric geometry fields stay gated ──
const elementPanelIdx = app.indexOf('class="labelElementPanel expertOnly"');
assert(elementPanelIdx !== -1, 'the full 14-element dropdown/quick-controls panel must stay expertOnly (Normal mode selects via the canvas, not a technical list)');
const advancedBodyIdx = app.indexOf('class="settingsDisclosure labelAdvanced expertOnly"');
assert(advancedBodyIdx !== -1, 'the numeric X/Y/width/height/QR-margin fields must stay inside an expertOnly details block');
const advancedBodyEnd = app.indexOf('</details>', advancedBodyIdx);
const advancedBody = app.slice(advancedBodyIdx, advancedBodyEnd);
['id="labelElementX"', 'id="labelElementY"', 'id="labelElementWidth"', 'id="labelElementHeight"', 'id="labelQrMargin"']
  .forEach((field) => assert(advancedBody.includes(field), `${field} must live inside the Advanced-only geometry block`));

console.log('PASS QR editor: 1:1 lock + structural minimum size + explicit crop protection, visible Normal-mode selection indicator, X/Y/width/height/margin stay Advanced-only');
