import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { chromium, webkit } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const port = Number(process.env.CLICK360_LABEL_E2E_PORT || 4188);
const url = `http://127.0.0.1:${port}/qa/fixtures/p2-universal-label-canvas.html`;
const output = path.join(root, 'output/playwright/p2');
const widths = [320, 360, 375, 390, 414, 430, 768, 820, 1024, 1280, 1366, 1440, 1920];
const server = spawn(process.execPath, [path.join(root, 'node_modules/http-server/bin/http-server'), '.', '-p', String(port), '-c-1'], {
  cwd: root,
  stdio: 'ignore'
});

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('The local label fixture did not start.');
}

function collectUnexpectedErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

async function assertResponsiveLayout(page, browserName) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 720 ? 900 : 850 });
    await page.waitForTimeout(40);
    const layout = await page.evaluate(() => {
      const footerBox = document.querySelector('.ulcFooter')?.getBoundingClientRect();
      const actionBox = document.querySelector('#ulcPrint')?.getBoundingClientRect();
      const simpleBox = document.querySelector('#ulcSimpleMode')?.getBoundingClientRect();
      const advancedBox = document.querySelector('#ulcAdvanced')?.getBoundingClientRect();
      const previewBox = document.querySelector('.ulcCanvasRegion, .labelPreviewDisclosure')?.getBoundingClientRect();
      return {
        hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        footerVisible: !!footerBox && footerBox.top >= 0 && footerBox.bottom <= innerHeight + 1,
        actionVisible: !!actionBox
          && actionBox.top >= 0
          && actionBox.bottom <= innerHeight + 1
          && actionBox.left >= 0
          && actionBox.right <= innerWidth + 1,
        simpleVisible: !!simpleBox
          && simpleBox.width > 0
          && simpleBox.height > 0
          && simpleBox.left >= 0
          && simpleBox.right <= innerWidth + 1,
        advancedVisible: !!advancedBox
          && advancedBox.width > 0
          && advancedBox.height > 0
          && advancedBox.left >= 0
          && advancedBox.right <= innerWidth + 1,
        previewVisible: !!previewBox
          && previewBox.width > 0
          && previewBox.height > 0
          && previewBox.left >= 0
          && previewBox.right <= innerWidth + 1
      };
    });
    if (layout.hasOverflow) throw new Error(`${browserName} overflow at ${width}px`);
    if (!layout.previewVisible) throw new Error(`${browserName} label preview is not visible at ${width}px`);
    // #ulcSimpleMode is an inert "you are already here" indicator (clicking it just
    // toasts a no-op) -- r37 intentionally hides it below the phone breakpoint so its
    // header space goes to the canvas instead. #ulcAdvanced is the real, actionable
    // mode switch and must stay visible.
    if (width <= 720 && !layout.advancedVisible) throw new Error(`${browserName} advanced mode button is hidden at ${width}px`);
    if (!layout.footerVisible || !layout.actionVisible) {
      throw new Error(`${browserName} primary print action is not visible at ${width}px`);
    }
  }
}

async function verifyEditorGestures(browser) {
  const page = await browser.newPage({ viewport:{ width:1280, height:720 } });
  try {
    await page.goto(url, { waitUntil:'networkidle' });
    const field = id => page.locator('#' + id);
    const model = () => page.evaluate(() => Object.fromEntries(['X','Y','ObjectWidth','ObjectHeight','Rotation'].map(key =>
      [key, Number(document.querySelector('#ulc' + key).value)])));
    const set = async (id, value) => { await field(id).fill(String(value)); await field(id).press('Tab'); };
    const zoom = value => field('ulcZoom').evaluate((input, next) => {
      input.value = next;
      input.dispatchEvent(new Event('input', { bubbles:true }));
    }, value);
    const center = async (locator) => {
      await locator.scrollIntoViewIfNeeded();
      const { x, y, width, height } = await locator.boundingBox();
      return { x:x + width / 2, y:y + height / 2 };
    };
    const gesture = async (locator, dx, dy, cancel = false) => {
      const point = await center(locator);
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(point.x + dx, point.y + dy, { steps:4 });
      if (cancel === 'lost') {
        await page.evaluate(() => document.querySelector('#ulcStage').releasePointerCapture(window.__qaPointerId));
        await page.mouse.move(point.x + dx + 1, point.y + dy);
      } else if (cancel) await page.evaluate(() => {
        const stage = document.querySelector('#ulcStage');
        stage.dispatchEvent(new PointerEvent('pointercancel', { pointerId:window.__qaPointerId }));
      });
      await page.mouse.up();
    };
    await page.evaluate(() => document.querySelector('#ulcStage').addEventListener('pointerdown', event => {
      window.__qaPointerId = event.pointerId;
    }));
    await field('ulcSnap').uncheck();
    const object = page.locator('[data-ulc-object="name-main"]');
    const originalNode = await object.elementHandle();
    for (const z of [0.5, 1, 1.5, 2]) {
      await zoom(z);
      await object.click();
      const before = await model();
      await gesture(object, 5 * (96 / 25.4) * z, 5 * (96 / 25.4) * z);
      const after = await model();
      assert(Math.abs(after.X - before.X - 5) < 0.45 && Math.abs(after.Y - before.Y - 5) < 0.45,
        `Canonical drag must move 5 mm at zoom ${z}: ${JSON.stringify({ before, after })}`);
      await field('ulcUndo').click();
      assert.deepEqual(await model(), before);
    }
    assert(await originalNode.evaluate(node => node.isConnected), 'An edited object stays mounted throughout selection and drag');

    await zoom(1);
    const beforeCancel = await model();
    await gesture(object, -18, 12, true);
    assert.deepEqual(await model(), beforeCancel, 'Cancellation restores the pre-gesture document');
    await gesture(object, -18, 12, 'lost');
    assert.deepEqual(await model(), beforeCancel, 'Losing pointer capture restores the pre-gesture document');
    await field('ulcContentRotation').selectOption('90');
    await gesture(object, -12, 9);
    assert((await model()).Y > beforeCancel.Y, 'Rotated artwork remains movable in physical coordinates');
    await field('ulcContentRotation').selectOption('0');
    await field('ulcLock').click();
    const locked = await model();
    await gesture(object, 12, 9);
    assert.deepEqual(await model(), locked);
    await field('ulcLock').click();

    await set('ulcX', -3);
    assert.equal((await model()).X, -3);
    await page.evaluate(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.failNextSave());
    await field('ulcSaveTemplateAsNew').click();
    assert.equal(await page.locator('.ulcTemplateCard').count(), 0);
    assert.equal((await model()).X, -3);
    await field('ulcSaveTemplateAsNew').click();
    await page.locator('.ulcTemplateCard').waitFor();
    await set('ulcX', 7);
    await page.locator('[data-ulc-tpl-edit]').click();
    await field('ulcObjectSelect').selectOption('name-main');
    assert.equal((await model()).X, -3, 'Reopening restores the exterior coordinate without clamping');

    await set('ulcStartSlot', 2);
    await field('ulcFillRow').click();
    assert.equal(await field('ulcQuantity').inputValue(), '1');
    await page.locator('#ulcSheetPages [data-status="filled"] img').waitFor();
    assert.equal(await page.locator('#ulcSheetPages [data-status="filled"]').getAttribute('data-slot'), '2');
    await field('ulcReserveSlot').selectOption('2');
    await field('ulcToggleSlot').click();
    await page.waitForFunction(() => /casillas/.test(document.querySelector('#ulcSheetSummary').textContent));
    await field('ulcToggleSlot').click();
    await page.locator('#ulcSheetPages [data-status="filled"]').waitFor();

    await field('ulcObjectSelect').selectOption('qr-main');
    await set('ulcX', -5);
    await field('ulcSystemPrint').click();
    assert(await page.evaluate(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state().messages
      .some(({ message }) => message.includes('QR quedaría cortado'))));
    assert.equal(await page.locator('#click360PrintPortal[data-ready="true"]').count(), 0);
    await field('ulcFitObject').click();
    await field('ulcSystemPrint').click();
    await page.locator('#click360PrintPortal[data-ready="true"]').waitFor();
  } finally {
    await page.close();
  }
}

async function verifyRasterOrder(browser) {
  const page = await browser.newPage({ viewport:{ width:1280, height:720 } });
  try {
    await page.goto(url, { waitUntil:'networkidle' });
    await page.locator('#ulcRenderCanvas[data-renderer]').waitFor();
    await page.evaluate(() => {
      window.Image = new Proxy(window.Image, {
        construct(target, args) {
          const image = Reflect.construct(target, args);
          if (!window.__releaseFirstRaster) {
            const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
            Object.defineProperty(image, 'src', {
              set(value) {
                window.__releaseFirstRaster = () => new Promise(resolve => {
                  image.addEventListener('load', resolve, { once:true });
                  src.set.call(image, value);
                });
              }
            });
          }
          return image;
        }
      });
    });
    await page.locator('#ulcImageInput').setInputFiles(path.join(root, 'assets/logo.png'));
    await page.waitForFunction(() => window.__releaseFirstRaster);
    await page.locator('#ulcX').fill('17');
    await page.locator('#ulcX').press('Tab');
    await page.locator('#ulcSaveTemplateAsNew').click();
    await page.locator('.ulcTemplateCard').waitFor();
    const expected = await page.evaluate(async () => {
      const qa = window.__CLICK360_P2_UNIVERSAL_LABEL_QA__;
      const model = qa.state().templates[0].universalDocument;
      const buffer = document.createElement('canvas');
      await CLICK360_UNIVERSAL_LABEL_CANVAS.renderLabelToCanvas(buffer, model,
        { product:qa.product, price:'$12.50', qrPayload:'CLICK360:' + qa.product.id });
      return buffer.toDataURL();
    });
    await page.waitForFunction(data => document.querySelector('#ulcRenderCanvas').toDataURL() === data, expected);
    assert(await page.evaluate(async data => {
      await window.__releaseFirstRaster();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return document.querySelector('#ulcRenderCanvas').toDataURL() === data;
    }, expected), 'An old image load must not overwrite a newer raster');
  } finally {
    await page.close();
  }
}

async function runChromium() {
  const browser = await chromium.launch();
  try {
    await verifyEditorGestures(browser);
    await verifyRasterOrder(browser);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = collectUnexpectedErrors(page);
    await page.goto(url, { waitUntil: 'networkidle' });
    if (await page.locator('#ulcPriceFormat').count() !== 1) throw new Error('El editor simple necesita el selector de precio');

    const first = page.locator('[data-ulc-object]').first();
    const box = await first.boundingBox();
    if (!box) throw new Error('Canvas object is not visible.');
    await page.mouse.move(box.x + 8, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 45, box.y + 38, { steps: 4 });
    await page.mouse.up();

    const resize = page.locator('[data-ulc-handle="resize"]');
    const resizeBox = await resize.boundingBox();
    if (!resizeBox) throw new Error('Resize handle is not visible.');
    await page.mouse.move(resizeBox.x + 5, resizeBox.y + 5);
    await page.mouse.down();
    await page.mouse.move(resizeBox.x + 20, resizeBox.y + 16, { steps: 3 });
    await page.mouse.up();

    const rotate = page.locator('[data-ulc-handle="rotate"]');
    const rotateBox = await rotate.boundingBox();
    if (!rotateBox) throw new Error('Rotate handle is not visible.');
    await page.mouse.move(rotateBox.x + 5, rotateBox.y + 5);
    await page.mouse.down();
    await page.mouse.move(rotateBox.x + 24, rotateBox.y + 18, { steps: 3 });
    await page.mouse.up();

    const objectCount = await page.locator('[data-ulc-object]').count();
    await page.locator('#ulcImageInput').setInputFiles(path.join(root, 'assets/logo.png'));
    await page.waitForFunction((count) => document.querySelectorAll('[data-ulc-object]').length === count + 1, objectCount);
    await page.locator('#ulcDelete').click();
    await page.waitForFunction((count) => document.querySelectorAll('[data-ulc-object]').length === count, objectCount);

    await page.locator('#ulcSaveTemplate').click();
    await page.waitForSelector('.ulcTemplateCard');
    const savedTemplate = await page.evaluate(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state().templates[0]);
    if (!savedTemplate?.universalDocument?.objects?.some((object) => object.type === 'qr')) {
      throw new Error(`Saved template did not preserve its universal QR document: ${JSON.stringify(savedTemplate)}`);
    }
    await page.locator('[data-ulc-tpl-edit]').first().click();
    await page.locator('.ulcMeasurement summary').click();
    await page.locator('#ulcProfileName').fill('Perfil QA 40x60');
    await page.locator('#ulcSaveProfile').click();
    await page.waitForFunction(() => document.querySelector('#ulcProfiles').options.length > 1);
    await page.evaluate(() => {
      const scaleX = document.querySelector('#ulcScaleX');
      const scaleY = document.querySelector('#ulcScaleY');
      scaleX.value = '1.1';
      scaleX.dispatchEvent(new Event('change', { bubbles: true }));
      scaleY.value = '0.95';
      scaleY.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const calibrated = await page.evaluate(() => {
      const object = document.querySelector('[data-ulc-object].selected');
      return {
        left: parseFloat(object.style.left), top: parseFloat(object.style.top),
        width: parseFloat(object.style.width), height: parseFloat(object.style.height),
        stageWidth: document.querySelector('#ulcStage').clientWidth,
        stageHeight: document.querySelector('#ulcStage').clientHeight
      };
    });
    if (Math.abs(calibrated.width - calibrated.height) > 0.01 || calibrated.left < 0 || calibrated.top < 0
      || calibrated.left + calibrated.width > calibrated.stageWidth + 1
      || calibrated.top + calibrated.height > calibrated.stageHeight + 1) {
      throw new Error('Calibrated QR overlay must stay square and inside the physical label.');
    }

    await page.locator('#ulcPriceFormat').selectOption('abbr');
    await page.locator('#ulcSaveTemplate').click();
    await page.waitForFunction(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state().templates[0]?.priceFormat === 'abbr');
    await page.locator('#ulcPriceFormat').selectOption('cash');
    await page.locator('[data-ulc-tpl-edit]').first().click();
    if (await page.locator('#ulcPriceFormat').inputValue() !== 'abbr') throw new Error('Saved template did not restore the price format');

    await page.locator('#ulcDuplicate').click();
    await page.locator('#ulcUndo').click();
    await page.locator('#ulcRedo').click();
    await page.locator('#ulcQuantity').fill('3');
    await page.locator('#ulcStartSlot').fill('2');
    await page.locator('#ulcPrint').click();
    await page.waitForSelector('#click360PrintPortal[data-ready="true"]');

    const state = await page.evaluate(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state());
    if (state.print?.priceFormat !== 'abbr') throw new Error('Selected price format did not reach PDF');
    if (state.print?.provider !== 'pdf' || state.print?.exactQuantity !== 3 || state.print?.pages !== 2) {
      throw new Error(`Chromium physical plan mismatch: ${JSON.stringify(state.print)}`);
    }
    if (state.print.realPdfBytes < 2000 || state.print.nonWhitePixels < 1 || state.print.qrPixels < 1) {
      throw new Error(`Chromium PDF/QR output is blank: ${JSON.stringify(state.print)}`);
    }
    if (state.errors.length || errors.length) {
      throw new Error(`Chromium unexpected errors: ${JSON.stringify([...errors, ...state.errors])}`);
    }

    await page.locator('#ulcSystemPrint').click();
    await page.waitForFunction(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state().print?.provider === 'system');
    await page.locator('[data-ulc-tpl-delete]').first().click();
    await page.waitForFunction(() => {
      const state = window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state();
      return state.templates.length === 0 && state.deletedTemplates === 1;
    });

    await mkdir(output, { recursive: true });
    await page.screenshot({ path: path.join(output, 'universal-label-e2e-chromium.png'), fullPage: true });
    const pdfPath = path.join(output, 'universal-label-e2e.pdf');
    await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true });
    const pdf = await stat(pdfPath);
    if (pdf.size < 2000) throw new Error(`Generated PDF is too small: ${pdf.size} bytes.`);

    await assertResponsiveLayout(page, 'Chromium');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(output, 'universal-label-e2e-mobile-390.png'), fullPage: true });

    const pagePng = path.join(output, 'universal-label-e2e-page-1.png');
    if (process.platform === 'darwin') {
      execFileSync('sips', ['-s', 'format', 'png', pdfPath, '--out', pagePng], { stdio: 'ignore' });
      execFileSync(process.execPath, [path.join(root, 'qa/check-png-nonblank.cjs'), pagePng, '500'], { stdio: 'inherit' });
    }
  } finally {
    await browser.close();
  }
}

async function runWebKit() {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = collectUnexpectedErrors(page);
    await page.goto(url, { waitUntil: 'networkidle' });
    // #ulcSimpleMode is intentionally hidden below the phone breakpoint (see
    // assertResponsiveLayout above) -- only #ulcAdvanced, the actionable mode
    // switch, is required to stay visible.
    if (!(await page.locator('#ulcAdvanced').isVisible())) throw new Error('WebKit mobile advanced mode button is hidden.');
    const box = await page.locator('[data-ulc-object]').first().boundingBox();
    if (!box) throw new Error('Touch object is not visible.');
    const before = Number(await page.locator('#ulcX').inputValue());
    await page.evaluate(({ startX, startY, endX, endY }) => {
      const target = document.querySelector('[data-ulc-object]');
      const stage = document.querySelector('#ulcStage');
      target.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 77, pointerType: 'touch', clientX: startX, clientY: startY
      }));
      stage.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, pointerId: 77, pointerType: 'touch', clientX: endX, clientY: endY
      }));
      stage.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, pointerId: 77, pointerType: 'touch', clientX: endX, clientY: endY
      }));
    }, { startX: box.x + 10, startY: box.y + 10, endX: box.x + 42, endY: box.y + 36 });
    const after = Number(await page.locator('#ulcX').inputValue());
    if (after === before) throw new Error('WebKit touch drag did not change the physical X coordinate.');

    // Below the phone breakpoint the batch-quantity controls live inside a
    // collapsed <details> accordion (r37 mobile-canvas fix) so the canvas
    // itself gets priority over always-visible chrome -- open it first, the
    // same tap a real mobile user would make.
    await page.locator('.ulcLeft > summary').click();
    await page.locator('#ulcPriceFormat').selectOption('abbr');
    await page.locator('.ulcLeft > summary').click();
    await page.locator('.ulcQuickPrint > summary').click();
    await page.locator('#ulcQuantity').fill('2');
    await page.locator('#ulcStartSlot').fill('1');
    await page.locator('#ulcPrint').click();
    await page.waitForSelector('#click360PrintPortal[data-ready="true"]');
    const state = await page.evaluate(() => window.__CLICK360_P2_UNIVERSAL_LABEL_QA__.state());
    if (state.print?.priceFormat !== 'abbr') throw new Error('Selected price format did not reach PDF');
    if (state.print?.provider !== 'pdf' || state.print?.exactQuantity !== 2 || state.print?.pages !== 1
      || state.print?.nonWhitePixels < 1 || state.print?.qrPixels < 1) {
      throw new Error(`WebKit physical plan mismatch: ${JSON.stringify(state.print)}`);
    }
    if (state.errors.length || errors.length) {
      throw new Error(`WebKit unexpected errors: ${JSON.stringify([...errors, ...state.errors])}`);
    }

    await assertResponsiveLayout(page, 'WebKit');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(output, 'universal-label-e2e-webkit.png'), fullPage: true });
  } finally {
    await browser.close();
  }
}

try {
  await mkdir(output, { recursive: true });
  await waitForServer();
  await runChromium();
  if (process.env.SKIP_WEBKIT === '1') {
    console.warn('WARN: WebKit unavailable in this environment — skipping WebKit mobile tests (SKIP_WEBKIT=1).');
  } else {
    await runWebKit();
  }
  console.log('P2 Universal Label Canvas browser E2E PASS');
} finally {
  server.kill('SIGTERM');
}
