(function (root) {
  'use strict';

  const Canvas = () => root.CLICK360_UNIVERSAL_LABEL_CANVAS;
  const PRESETS = Object.freeze({
    a4: { id: 'a4-3-column', mediaType: 'sheet', widthMm: 60, heightMm: 35, mediaWidthMm: 210, mediaHeightMm: 297, columns: 3, rows: 7, gapXmm: 3, gapYmm: 3, marginTopMm: 7, marginRightMm: 7, marginBottomMm: 7, marginLeftMm: 7, dpi: 300 },
    letter: { id: 'letter-3-column', mediaType: 'sheet', widthMm:60, heightMm:35, mediaWidthMm:215.9, mediaHeightMm:279.4, columns:3, rows:7, gapXmm:3, gapYmm:3, marginTopMm:7, marginRightMm:7, marginBottomMm:7, marginLeftMm:7, dpi:300 },
    roll: { id: 'roll-1-60x40', mediaType: 'roll-1', widthMm: 60, heightMm: 40, mediaWidthMm: 60, mediaHeightMm: 40, columns: 1, rows: 1, gapXmm: 0, gapYmm: 0, dpi: 203 },
    roll2: { id: 'roll-2-40x60-provisional', mediaType: 'roll-2', widthMm: 40, heightMm: 60, mediaWidthMm: 0, mediaHeightMm: 60, columns: 2, rows: 1, gapXmm: 0, gapYmm: 0, dpi: 203 },
    custom: { id: 'custom', mediaType: 'roll-1', widthMm: 60, heightMm: 40, mediaWidthMm: 60, mediaHeightMm: 40, columns: 1, rows: 1, gapXmm: 0, gapYmm: 0, dpi: 203 }
  });
  const OBJECT_LABELS = Object.freeze({ qr: 'QR', barcode: 'Codigo', name: 'Nombre', price: 'Precio', sku: 'SKU', text: 'Texto', image: 'Imagen' });

  function escape(value) {
    return String(value == null ? '' : value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
  }
  function n(value, fallback = 0) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; }
  function inputValue(rootElement, id, fallback = '') { return rootElement.querySelector(`#${id}`)?.value ?? fallback; }
  function checked(rootElement, id) { return rootElement.querySelector(`#${id}`)?.checked === true; }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function editorMarkup() {
    return `<div class="ulcHeader"><div><h2>Lienzo universal de etiquetas</h2><p>Medidas reales en milimetros. El zoom nunca altera el plan fisico.</p></div><div class="ulcHeaderActions"><button type="button" class="btn active" id="ulcSimpleMode" aria-current="true">Modo simple · Lienzo</button><button type="button" class="btn" id="ulcAdvanced">Modo experto · Asistente</button><button type="button" class="closeBtn" data-close aria-label="Cerrar">x</button></div></div>
      <div class="ulcWorkspace">
        <details class="ulcPanel ulcLeft" aria-label="Papel y objetos" open>
          <summary>Papel y objetos</summary>
          <h3>Papel</h3>
          <label>Formato<select id="ulcPreset"><option value="a4">A4</option><option value="letter">Carta</option><option value="roll">Rollo</option><option value="roll2">Rollo 2 columnas 40 x 60</option><option value="custom">Personalizado</option></select></label>
          <div class="ulcFields two"><label>Ancho mm<input id="ulcWidth" type="number" min="10" max="250" step="0.1"></label><label>Alto mm<input id="ulcHeight" type="number" min="10" max="400" step="0.1"></label></div>
          <div class="ulcFields two"><label>Columnas<input id="ulcColumns" type="number" min="1" max="6" step="1"></label><label>Filas<input id="ulcRows" type="number" min="1" max="20" step="1"></label></div>
          <div class="ulcFields two"><label>Gap X mm<input id="ulcGapX" type="number" min="0" max="50" step="0.1"></label><label>Gap Y mm<input id="ulcGapY" type="number" min="0" max="50" step="0.1"></label></div>
          <div class="ulcFields two"><label>Orientación de hoja<select id="ulcOrientation"><option value="portrait">Vertical</option><option value="landscape">Horizontal</option></select></label><label>DPI<input id="ulcDpi" type="number" min="72" max="1200" step="1"></label></div>
          <label>Forma del adhesivo<select id="ulcShape"><option value="rounded">Rectángulo redondeado</option><option value="square">Rectángulo</option><option value="circle">Redondo</option></select></label><label>Giro del contenido<select id="ulcContentRotation"><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label>
          <details class="ulcMeasurement"><summary>Medicion y calibracion</summary><p>Perfil provisional por negocio y dispositivo. Mide antes de certificar.</p><label>Perfil de impresora<select id="ulcProfiles"><option value="">Perfil nuevo</option></select></label><label>Nombre del perfil<input id="ulcProfileName" maxlength="80" placeholder="Impresora / papel"></label><div class="ulcFields two"><label>Ancho total<input id="ulcMediaWidth" type="number" min="0" max="1000" step="0.1"></label><label>Pitch mm<input id="ulcPitch" type="number" min="0" max="500" step="0.1"></label><label>Margen izq. mm<input id="ulcMarginLeft" type="number" min="0" max="200" step="0.1"></label><label>Margen der. mm<input id="ulcMarginRight" type="number" min="0" max="200" step="0.1"></label><label>Offset X<input id="ulcOffsetX" type="number" min="-50" max="50" step="0.1"></label><label>Offset Y<input id="ulcOffsetY" type="number" min="-50" max="50" step="0.1"></label><label>Escala X<input id="ulcScaleX" type="number" min="0.8" max="1.2" step="0.001"></label><label>Escala Y<input id="ulcScaleY" type="number" min="0.8" max="1.2" step="0.001"></label></div><div class="ulcCalibrationActions"><button type="button" class="btn" id="ulcSaveProfile">Guardar perfil provisional</button><button type="button" class="btn" id="ulcSaveProfileAsNew" hidden>Guardar como perfil nuevo</button><button type="button" class="btn" id="ulcCalibrationSheet">Calibrar 1 fila</button><button type="button" class="btn" id="ulcCalibrationThreeRows">Calibrar 3 filas</button><button type="button" class="btn" id="ulcCopyGeometry">Copiar medidas y casillas</button></div></details>
          <h3>Agregar</h3><div class="ulcObjectButtons"><button type="button" data-ulc-add="qr">QR</button><button type="button" data-ulc-add="barcode">Codigo</button><button type="button" data-ulc-add="name">Nombre</button><button type="button" data-ulc-add="price">Precio</button><button type="button" data-ulc-add="sku">SKU</button><button type="button" data-ulc-add="text">Texto</button><button type="button" id="ulcAddImage">Imagen</button><input id="ulcImageInput" type="file" accept="image/*" hidden></div>
          <label>Formato de precio<select id="ulcPriceFormat"><option value="full">Efectivo $X · Tarjeta $Y</option><option value="abbr">Ef. $X · Tj. $Y (abreviado)</option><option value="noLabel">$X · $Y (sin etiqueta)</option><option value="cash">Solo efectivo</option></select></label>
          <h3>Plantillas</h3><div id="ulcTemplateList" class="ulcTemplateList" aria-label="Plantillas guardadas"></div><div class="ulcInline"><button type="button" class="btn" id="ulcSaveTemplate">Guardar plantilla</button><button type="button" class="btn" id="ulcSaveTemplateAsNew">Guardar como nueva</button></div>
        </details>
        <section class="ulcCanvasRegion" aria-label="Lienzo de etiquetas">
          <div class="ulcCanvasToolbar"><div class="ulcHistory" role="group" aria-label="Historial del diseño"><button type="button" class="btn" id="ulcUndo" title="Deshacer" aria-label="Deshacer">↶</button><button type="button" class="btn" id="ulcRedo" title="Rehacer" aria-label="Rehacer">↷</button></div><label>Zoom <input id="ulcZoom" type="range" min="0.01" max="2" step="0.01" value="1"></label><output id="ulcZoomValue">100%</output><label><input id="ulcGrid" type="checkbox" checked> Cuadricula</label><label><input id="ulcSnap" type="checkbox" checked> Ajustar</label><span id="ulcPhysicalSize"></span><span id="ulcPaperIssue" role="status"></span><button type="button" class="btn silver" id="ulcFitScreen">Ajustar a pantalla</button></div>
          <div id="ulcViewport" class="ulcViewport" style="position:relative;"><div id="ulcStage" class="ulcStage" tabindex="0" role="application" aria-label="Lienzo de etiqueta en milimetros"></div></div>
          <details class="ulcSheet"><summary>Vista del lote</summary><p id="ulcSheetSummary" role="status"></p><div class="ulcInline"><label>Casilla a reservar<select id="ulcReserveSlot"></select></label><button type="button" class="btn" id="ulcToggleSlot">Cambiar reserva</button></div><div id="ulcSheetPages"></div></details>
        </section>
        <details class="ulcPanel ulcRight" aria-label="Propiedades del objeto" open>
          <summary>Propiedades</summary>
          <p id="ulcEmptySelection">Selecciona un objeto en el lienzo.</p><label class="ulcLayers">Capas<select id="ulcObjectSelect"></select></label><div id="ulcProperties" hidden><button type="button" class="btn" id="ulcFitObject" hidden>Ajustar objeto al adhesivo</button><div class="ulcFields two"><label>X mm<input id="ulcX" type="number" step="0.1"></label><label>Y mm<input id="ulcY" type="number" step="0.1"></label><label>Ancho mm<input id="ulcObjectWidth" type="number" min="2" step="0.1"></label><label>Alto mm<input id="ulcObjectHeight" type="number" min="2" step="0.1"></label></div><label>Rotacion <input id="ulcRotation" type="range" min="-180" max="180" step="1"><output id="ulcRotationValue"></output></label><label id="ulcTextField">Texto<input id="ulcText" maxlength="160"></label><div class="ulcObjectActions"><button type="button" id="ulcDuplicate">Duplicar</button><button type="button" id="ulcDelete">Eliminar</button><button type="button" id="ulcLock">Bloquear</button><button type="button" id="ulcCopy">Copiar</button><button type="button" id="ulcPaste">Pegar</button><button type="button" id="ulcFront">Al frente</button><button type="button" id="ulcBack">Al fondo</button></div><fieldset><legend>Alinear seleccion</legend><div class="ulcAlign"><button type="button" data-ulc-align="left">Izq.</button><button type="button" data-ulc-align="center">Centro</button><button type="button" data-ulc-align="right">Der.</button><button type="button" data-ulc-align="top">Arriba</button><button type="button" data-ulc-align="middle">Medio</button><button type="button" data-ulc-align="bottom">Abajo</button></div></fieldset></div>
        </details>
      </div>
      <footer class="ulcFooter"><details class="ulcQuickPrint" open><summary><span>Cantidad e impresion por lote</span></summary><div class="ulcInline"><label>Cantidad exacta<input id="ulcQuantity" type="number" min="1" max="500" step="1"></label><label>Empezar en<input id="ulcStartSlot" type="number" min="1" step="1"></label><button type="button" id="ulcFillRow">Llenar fila</button><button type="button" id="ulcFillPage">Llenar pagina</button></div></details><div class="ulcInline" id="ulcPrintActions"><button type="button" class="btn primary" id="ulcPrint">Guardar PDF limpio</button><button type="button" class="btn" id="ulcSystemPrint">Imprimir con navegador</button></div><div id="ulcPrintWarnings" class="ulcPrintWarnings" aria-live="polite"></div></footer>`;
  }

  function open(api) {
    const engine = Canvas();
    if (!engine) throw new Error('El motor del lienzo no esta disponible.');
    const initialBase = api.initialDocument || api.initialTemplate?.universalDocument || api.initialTemplate || { paper: PRESETS.roll, quantity: 1 };
    const initial = !api.initialDocument && api.initialProfile?.universalPaper
      ? { ...initialBase, paper: { ...(initialBase.paper || {}), ...api.initialProfile.universalPaper } } : initialBase;
    let history = engine.createHistory(engine.normalizeDocument(initial));
    let selectedIds = new Set(history.present.objects.slice(0, 1).map((object) => object.id));
    let clipboard = null;
    let zoom = 1;
    let profileNameEdited = false;
    let savingTemplate = false;
    let gesture = null;
    let renderToken = 0;
    let activeTemplateId = String(api.initialTemplate?.id || '');
    let priceFormat = initialBase.priceFormat || api.initialTemplate?.priceFormat || 'full';
    let activeProfileId = String(api.initialProfile?.id || '');
    // Print dialog state machine: IDLE → PREPARING → OPEN → WAITING → FINISHED
    // Prevents multiple concurrent print/PDF invocations and dialog loops after cancel.
    let _ulcPrintState = 'idle'; // 'idle' | 'preparing' | 'open' | 'finished'
    function _setUlcPrintState(state) {
      _ulcPrintState = state;
      const busy = state !== 'idle' && state !== 'finished';
      ['ulcPrint', 'ulcSystemPrint'].forEach((id) => {
        const el = modalRoot?.querySelector(`#${id}`);
        if (el) el.disabled = busy;
      });
      // Also disable template card print/pdf buttons while active
      modalRoot?.querySelectorAll('[data-ulc-tpl-print]').forEach((el) => { el.disabled = busy; });
    }
    api.showModal(editorMarkup());
    const modalRoot = root.document.querySelector('#modalRoot');
    const modal = modalRoot.querySelector('.modal');
    modal.classList.add('universalLabelCanvasModal');
    // On narrow screens the canvas itself must win the fight for vertical
    // space -- the Papel/Propiedades panels and the batch-print quantity
    // controls are real <details> accordions in the markup (desktop-open
    // by default so nothing changes there); here we start them collapsed
    // only below the phone breakpoint so the label is visible without the
    // footer/side panels burying it (see the r37 mobile-canvas fix).
    let compact = false;
    const panels = [...modal.querySelectorAll('.ulcLeft, .ulcRight, .ulcQuickPrint')];
    let widePanelStates = panels.map(panel => panel.open);
    const updateCompactLayout = () => {
      const next = root.innerWidth <= 720 || root.innerHeight <= 580;
      if (next && !compact) {
        widePanelStates = panels.map(panel => panel.open);
        panels.forEach(panel => { panel.open = false; });
      } else if (!next && compact) {
        panels.forEach((panel, index) => { panel.open = widePanelStates[index]; });
      }
      compact = next;
    };
    updateCompactLayout();
    if (typeof root.ResizeObserver === 'function') {
      const observer = new root.ResizeObserver(() => {
        if (modal.isConnected) updateCompactLayout();
        else observer.disconnect();
      });
      observer.observe(modal);
    }
    const $ = (selector) => modalRoot.querySelector(selector);
    const $$ = (selector) => [...modalRoot.querySelectorAll(selector)];
    const current = () => history.present;
    const selected = () => current().objects.filter((object) => selectedIds.has(object.id));
    const primary = () => selected()[0] || null;
    const pxPerMm = () => 3.779527559 * zoom;
    const snap = (value) => {
      const step = current().gridMm;
      return current().snap && step > 0 ? Math.round(value / step) * step : value;
    };

    function commit(next) { history = engine.commit(history, next); render(); }
    function objectById(id) { return current().objects.find((object) => object.id === id); }
    function updatePaper(patch) {
      const document = current();
      const paper = { ...document.paper, ...patch };
      const resized = paper.widthMm !== document.paper.widthMm || paper.heightMm !== document.paper.heightMm;
      const objects = resized ? document.objects.map(object => ({ ...object, layoutVersion:2 })) : document.objects;
      commit({ ...document, paper, objects });
    }
    function updatePrimary(patch) {
      const object = primary();
      if (!object) return;
      const geometry = ['xMm','yMm','widthMm','heightMm','rotation'].some(key => key in patch);
      commit(engine.updateObject(current(), object.id, geometry ? { ...patch, layoutVersion:2 } : patch));
    }
    function setSelection(ids) { selectedIds = new Set(ids.filter((id) => objectById(id))); render(); }
    const stage = $('#ulcStage');
    stage.innerHTML = '<div class="ulcRuler ulcRulerTop"></div><div class="ulcRuler ulcRulerLeft"></div><div class="ulcPaperSurface"><canvas id="ulcRenderCanvas" aria-label="Vista previa física de etiqueta"></canvas></div><div class="ulcArtwork"></div>';
    const artwork = stage.querySelector('.ulcArtwork');
    const nodes = new Map();
    let previewFrame = 0;
    let lastPreview = '';
    let previewReady = false;

    function contentData() {
      const product = api.product || {};
      return { product, price: api.formatPrice ? api.formatPrice(product.price ?? 0, priceFormat) : String(product.price || '0.00'), sku: product.code || '', qrPayload: api.productPayload ? api.productPayload(product) : product.code || product.id || 'CLICK360' };
    }
    function ruler(length, horizontal) {
      const max = Math.ceil(length / 10) * 10;
      return Array.from({ length: max / 10 + 1 }, (_, index) => `<span style="${horizontal ? `left:${index * 10 * pxPerMm()}px` : `top:${index * 10 * pxPerMm()}px`}">${index * 10}</span>`).join('');
    }
    function renderSheetPlan() {
      if (!$('.ulcSheet').open) return;
      const document = current(), product = api.product || {};
      const plan = engine.buildPrintPlan([{ product, copies:document.quantity }], document);
      const printPaper = engine.toPrintPaper(document);
      const smart = root.CLICK360_SMART_PRINT;
      const validation = smart?.validatePaperProfile(printPaper);
      const media = smart?.resolvePhysicalMedia(printPaper);
      const summary = $('#ulcSheetSummary');
      const pages = $('#ulcSheetPages');
      const selector = $('#ulcReserveSlot');
      const previous = Number(selector.value || document.startSlot);
      selector.innerHTML = Array.from({ length:document.paper.columns * document.paper.rows }, (_, index) => {
        const slot = index + 1;
        return `<option value="${slot}">${slot}${document.usedSlots.includes(slot) ? ' · reservada' : ''}</option>`;
      }).join('');
      selector.value = String(Math.min(previous, document.paper.columns * document.paper.rows));
      if (!plan.valid || !media || validation?.valid === false) {
        summary.textContent = plan.errors?.[0] || validation?.errors[0] || 'No se pudo calcular el soporte.';
        pages.replaceChildren();
        return;
      }
      const displayedPages = plan.pages.slice(0, 6);
      const countInfo = displayedPages.length < plan.pages.length ? ' · Vista de las primeras 6' : '';
      const pitchInfo = printPaper.mediaType === 'sheet' ? '' : ` · Avance ${media.rowPitchMm} mm`;
      summary.textContent = `${plan.count} etiquetas · ${plan.pages.length} páginas de ${media.widthMm} × ${media.heightMm} mm${pitchInfo}${countInfo}`;
      const art = previewReady ? $('#ulcRenderCanvas').toDataURL() : '';
      pages.innerHTML = displayedPages.map((page, index) =>
        `<section aria-label="Página ${index + 1}" class="ulcSheetPage" style="aspect-ratio:${media.widthMm}/${media.heightMm}">${page.cells.map(cell =>
          `<span title="Casilla ${cell.slot}: ${cell.status === 'filled' ? 'etiqueta' : cell.status === 'used' ? 'reservada' : 'libre'}"
            data-slot="${cell.slot}" data-status="${cell.status}" style="left:${cell.xMm / media.widthMm * 100}%;top:${cell.yMm / media.heightMm * 100}%;width:${document.paper.widthMm / media.widthMm * 100}%;height:${document.paper.heightMm / media.heightMm * 100}%">${cell.status === 'used' ? '×' : ''}</span>`
        ).join('')}</section>`).join('');
      if (art) pages.querySelectorAll('[data-status="filled"]').forEach(cell => {
        const image = root.document.createElement('img');
        image.src = art;
        image.alt = `Etiqueta ${cell.dataset.slot}`;
        cell.appendChild(image);
      });
    }

    function fillRemaining(rowOnly) {
      const document = current();
      const { columns, rows } = document.paper;
      const last = rowOnly ? Math.ceil(document.startSlot / columns) * columns : columns * rows;
      const reserved = new Set(document.usedSlots);
      let quantity = 0;
      for (let slot = document.startSlot; slot <= last; slot += 1) {
        if (!reserved.has(slot)) quantity += 1;
      }
      $('.ulcSheet').open = true;
      if (quantity) commit({ ...document, quantity });
      else {
        renderSheetPlan();
        api.toast?.('No hay casillas libres desde el inicio seleccionado.', 'warn');
      }
    }

    function renderStage() {
      const document = current(), paper = document.paper, scale = pxPerMm();
      const transform = engine.contentTransform(paper);
      const width = `${paper.widthMm * scale}px`, height = `${paper.heightMm * scale}px`;
      stage.style.width = width;
      stage.style.height = height;
      const raster = $('#ulcRenderCanvas');
      raster.style.width = width;
      raster.style.height = height;
      stage.style.setProperty('--ulc-grid-size', `${document.gridMm * scale}px`);
      stage.classList.toggle('gridOff', document.gridMm <= 0);
      stage.dataset.shape = paper.shape;
      artwork.style.transform = `rotate(${transform.rotation}deg) scale(${transform.scale})`;
      const visible = new Set();
      const outside = new Set(engine.objectsOutsidePaper(document).map((object) => object.id));
      for (const object of document.objects.filter((entry) => entry.visible)) {
        visible.add(object.id);
        let node = nodes.get(object.id);
        if (!node) {
          node = root.document.createElement('div');
          node.dataset.ulcObject = object.id;
          node.innerHTML = '<span></span><i class="ulcResizeHandle" data-ulc-handle="resize"></i><i class="ulcRotateHandle" data-ulc-handle="rotate"></i>';
          artwork.appendChild(node);
          nodes.set(object.id, node);
        }
        const selected = selectedIds.has(object.id);
        const box = object.type === 'qr' ? engine.fitQrBox(object, paper) : {
          xMm:object.xMm * paper.scaleX, yMm:object.yMm * paper.scaleY,
          widthMm:object.widthMm * paper.scaleX, heightMm:object.heightMm * paper.scaleY
        };
        const angle = object.rotation * Math.PI / 180;
        const ratio = object.type === 'qr' ? 1 : paper.scaleY / paper.scaleX;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        node.className = `ulcObject${selected ? ' selected' : ''}${object.locked ? ' locked' : ''}${outside.has(object.id) ? ' outside' : ''}`;
        node.firstElementChild.textContent = OBJECT_LABELS[object.type] || object.type;
        node.querySelectorAll('i').forEach((handle) => {
          handle.hidden = !selected || object.locked;
          if (handle.hidden) delete handle.dataset.ulcHandle;
          else handle.dataset.ulcHandle = handle.classList.contains('ulcResizeHandle') ? 'resize' : 'rotate';
        });
        Object.assign(node.style, {
          left:`${box.xMm * scale}px`, top:`${box.yMm * scale}px`, width:`${box.widthMm * scale}px`, height:`${box.heightMm * scale}px`,
          zIndex:String(100 + Math.min(object.z, 10000)), transform:`matrix(${cos},${sin * ratio},${-sin / ratio},${cos},0,0)`
        });
      }
      for (const [id, node] of nodes) {
        if (!visible.has(id)) { node.remove(); nodes.delete(id); }
      }
    }

    function schedulePreview() {
      renderToken += 1;
      if (previewFrame) return;
      previewFrame = root.requestAnimationFrame(async () => {
        previewFrame = 0;
        if (!modal.isConnected) return;
        renderStage();
        const snapshot = current(), data = contentData();
        const fingerprint = JSON.stringify([snapshot.paper, snapshot.objects, snapshot.style, snapshot.qrStyle, snapshot.barcodeStyle, data.price]);
        if (fingerprint === lastPreview) { if (!gesture) renderSheetPlan(); return; }
        const token = renderToken;
        const buffer = root.document.createElement('canvas');
        try {
          await engine.renderLabelToCanvas(buffer, snapshot, data);
          if (token !== renderToken || !modal.isConnected) return;
          const raster = $('#ulcRenderCanvas');
          raster.width = buffer.width;
          raster.height = buffer.height;
          Object.assign(raster.dataset, buffer.dataset);
          raster.getContext('2d').drawImage(buffer, 0, 0);
          lastPreview = fingerprint;
          previewReady = true;
          if (!gesture) renderSheetPlan();
        } catch (error) {
          if (token === renderToken && modal.isConnected) api.toast?.(`No se pudo renderizar la etiqueta: ${error.message}`, 'err');
        }
      });
    }
    function render() {
      const document = current();
      const paper = document.paper;

      // Render template cards (replaces old <select>)
      const templateListEl = $('#ulcTemplateList');
      if (templateListEl) {
        const templates = api.getTemplates?.() || [];
        templateListEl.innerHTML = templates.length
          ? templates.map((tpl) => `<div class="ulcTemplateCard${tpl.id === activeTemplateId ? ' active' : ''}" data-ulc-tpl-id="${escape(tpl.id)}"><span class="ulcTemplateName">${escape(tpl.name)}</span><div class="ulcTemplateCardActions"><button type="button" class="ulcTplBtn primary" data-ulc-tpl-print="${escape(tpl.id)}" title="Generar PDF limpio">PDF</button><button type="button" class="ulcTplBtn" data-ulc-tpl-edit="${escape(tpl.id)}" title="Editar">Editar</button><button type="button" class="ulcTplBtn danger" data-ulc-tpl-delete="${escape(tpl.id)}" title="Eliminar">Borrar</button></div></div>`).join('')
          : '<p class="ulcNoTemplates">Sin plantillas. Guarda una para verla aqui.</p>';
      }
      const active = primary();
      $('#ulcPreset').value = Object.entries(PRESETS).find(([, preset]) => preset.id === paper.id)?.[0] || 'custom';
      $('#ulcWidth').value = paper.widthMm; $('#ulcHeight').value = paper.heightMm; $('#ulcColumns').value = paper.columns; $('#ulcRows').value = paper.rows;
      $('#ulcGapX').value = paper.gapXmm; $('#ulcGapY').value = paper.gapYmm; $('#ulcOrientation').value = paper.orientation; $('#ulcDpi').value = paper.dpi;
      $('#ulcContentRotation').value = paper.contentRotation;
      $('#ulcShape').value = paper.shape;
      $('#ulcMediaWidth').value = paper.mediaWidthMm || ''; $('#ulcPitch').value = paper.pitchMm || ''; $('#ulcOffsetX').value = paper.xOffsetMm || 0; $('#ulcOffsetY').value = paper.yOffsetMm || 0;
      $('#ulcMarginLeft').value = paper.marginLeftMm; $('#ulcMarginRight').value = paper.marginRightMm;
      $('#ulcScaleX').value = paper.scaleX || 1; $('#ulcScaleY').value = paper.scaleY || 1; $('#ulcZoom').value = zoom; $('#ulcZoomValue').textContent = `${Math.round(zoom * 100)}%`;
      $('#ulcGrid').checked = document.gridMm > 0; $('#ulcSnap').checked = document.snap; $('#ulcQuantity').value = document.quantity; $('#ulcStartSlot').value = document.startSlot;
      $('#ulcPhysicalSize').textContent = `${paper.widthMm} x ${paper.heightMm} mm · ${paper.columns} col.`;
      stage.querySelector('.ulcRulerTop').innerHTML = ruler(paper.widthMm, true);
      stage.querySelector('.ulcRulerLeft').innerHTML = ruler(paper.heightMm, false);
      renderStage();
      const outside = engine.objectsOutsidePaper(document);
      $('#ulcFitObject').hidden = !active || active.locked || !outside.some((object) => object.id === active.id);
      $('#ulcPaperIssue').textContent = outside.length ? `${outside.length} elemento(s) cruzan el borde del adhesivo.` : '';
      const properties = $('#ulcProperties');
      $('#ulcEmptySelection').hidden = !!active; properties.hidden = !active;
      $('#ulcObjectSelect').innerHTML = '<option value="">Sin selección</option>' + document.objects.map((object) =>
        `<option value="${escape(object.id)}">${escape(OBJECT_LABELS[object.type])} ${escape(object.id.slice(-5))}${object.locked ? ' · bloqueado' : ''}</option>`).join('');
      $('#ulcObjectSelect').value = active?.id || '';
      $('#ulcOrientation').title = paper.mediaType === 'sheet' ? 'Cambia los ejes de la hoja.' : 'El rollo conserva su ancho y avance. Usa Giro del contenido para girar el diseño.';
      if (active) {
        $('#ulcX').value = active.xMm; $('#ulcY').value = active.yMm; $('#ulcObjectWidth').value = active.widthMm; $('#ulcObjectHeight').value = active.heightMm;
        $('#ulcRotation').value = active.rotation; $('#ulcRotationValue').textContent = `${active.rotation}°`; $('#ulcText').value = active.text || '';
        $('#ulcTextField').hidden = !['text'].includes(active.type); $('#ulcLock').textContent = active.locked ? 'Desbloquear' : 'Bloquear';
      }
      const profileSelect = $('#ulcProfiles');
      profileSelect.innerHTML = '<option value="">Perfil nuevo</option>' + (api.getProfiles?.() || []).map((profile) => `<option value="${escape(profile.id)}">${escape(profile.name || 'Perfil provisional')}</option>`).join('');
      profileSelect.value = activeProfileId;
      $('#ulcSaveProfileAsNew').hidden = !activeProfileId;
      $('#ulcPriceFormat').value = priceFormat;
      const activeProfile = (api.getProfiles?.() || []).find((profile) => profile.id === activeProfileId);
      if (!profileNameEdited) $('#ulcProfileName').value = activeProfile?.name || `Perfil ${paper.widthMm}x${paper.heightMm} mm`;
      _setUlcPrintState(_ulcPrintState);
      schedulePreview();
    }
    // --- Agent 3: print state machine executePrint helper ---
    // Validates, guards against concurrent invocations, resets on afterprint.
    async function executePrint(docSnapshot, mode) {
      if (_ulcPrintState === 'preparing' || _ulcPrintState === 'open'
        || root.document.documentElement.dataset.click360Printing === 'true') {
        api.toast?.('Ya hay una impresión activa. Cancela el diálogo o espera.', 'warn');
        return;
      }
      // Validation: only CRITICAL errors block. Warnings allow print.
      const objects = docSnapshot.objects || [];
      if (!objects.length) { api.toast?.('El documento está vacío. Agrega al menos un elemento.', 'err'); return; }
      const validation = root.CLICK360_SMART_PRINT?.validatePaperProfile(engine.toPrintPaper(docSnapshot));
      if (validation?.valid === false) { api.toast?.(validation.errors[0], 'err'); return; }
      const outside = engine.objectsOutsidePaper(docSnapshot);
      if (outside.some((object) => object.type === 'qr')) {
        api.toast?.('El QR quedaría cortado. Selecciónalo y ajusta su tamaño o posición antes de imprimir.', 'err');
        return;
      }
      if (outside.length && root.confirm?.('Parte del diseño cruza el borde del adhesivo. ¿Imprimir el contenido recortado?') === false) return;
      _setUlcPrintState('preparing');
      try {
        _setUlcPrintState('open');
        await api.print?.(docSnapshot, mode);
      } catch (error) {
        api.toast?.(error.message || 'No se pudo preparar la impresión.', 'err');
      } finally {
        _setUlcPrintState('idle');
      }
    }
    function stagePoint(event) {
      const rect = $('#ulcStage').getBoundingClientRect();
      const paper = current().paper;
      return engine.fromOutputPoint(paper, (event.clientX - rect.left) * paper.widthMm / rect.width,
        (event.clientY - rect.top) * paper.heightMm / rect.height);
    }
    function updateFromProperties(input) {
      const object = primary();
      if (!object || object.locked) return;
      const property = { ulcX:'xMm', ulcY:'yMm', ulcObjectWidth:'widthMm', ulcObjectHeight:'heightMm', ulcRotation:'rotation', ulcText:'text' }[input.id];
      const value = property === 'text' ? input.value : n(input.value, object[property]);
      if (object.type === 'qr' && ['widthMm','heightMm'].includes(property)) updatePrimary({ widthMm:value, heightMm:value, freePlacement:true });
      else updatePrimary({ [property]:value, ...(object.type === 'qr' ? { freePlacement:true } : {}) });
    }
    function applyPaperInputs(changed) {
      const paper = current().paper;
      const orientation = inputValue(modalRoot, 'ulcOrientation', 'portrait');
      const heightMm = n(inputValue(modalRoot, 'ulcHeight'), paper.heightMm);
      let gapYmm = n(inputValue(modalRoot, 'ulcGapY'));
      let pitchMm = n(inputValue(modalRoot, 'ulcPitch'));
      if (paper.mediaType !== 'sheet' && pitchMm > 0) {
        if (changed === 'ulcPitch') {
          if (pitchMm < heightMm || pitchMm > heightMm + 50) {
            api.toast?.('El paso del rollo debe ser el alto del adhesivo más el espacio entre filas (0 a 50 mm).', 'err');
            render();
            return;
          }
          gapYmm = Math.round((pitchMm - heightMm) * 1000) / 1000;
        } else if (changed === 'ulcHeight' || changed === 'ulcGapY') pitchMm = heightMm + gapYmm;
      }
      updatePaper({
        widthMm:n(inputValue(modalRoot, 'ulcWidth'), paper.widthMm), heightMm,
        columns:n(inputValue(modalRoot, 'ulcColumns'), 1), rows:n(inputValue(modalRoot, 'ulcRows'), 1),
        gapXmm:n(inputValue(modalRoot, 'ulcGapX')), gapYmm,
        orientation, shape:inputValue(modalRoot, 'ulcShape'), contentRotation:n(inputValue(modalRoot, 'ulcContentRotation'), paper.contentRotation),
        dpi:n(inputValue(modalRoot, 'ulcDpi'), 203), mediaWidthMm:n(inputValue(modalRoot, 'ulcMediaWidth')),
        pitchMm,
        marginLeftMm:n(inputValue(modalRoot, 'ulcMarginLeft'), paper.marginLeftMm),
        marginRightMm:n(inputValue(modalRoot, 'ulcMarginRight'), paper.marginRightMm), xOffsetMm:n(inputValue(modalRoot, 'ulcOffsetX')),
        yOffsetMm:n(inputValue(modalRoot, 'ulcOffsetY')), scaleX:n(inputValue(modalRoot, 'ulcScaleX'), 1),
        scaleY:n(inputValue(modalRoot, 'ulcScaleY'), 1)
      });
    }

    modal.addEventListener('click', async (event) => {
      const add = event.target.closest('[data-ulc-add]');
      const align = event.target.closest('[data-ulc-align]');
      if (add) { const next = engine.addObject(current(), add.dataset.ulcAdd); commit(next); setSelection([next.objects.at(-1).id]); return; }
      if (align) { commit(engine.alignObjects(current(), [...selectedIds], align.dataset.ulcAlign)); return; }
      if (event.target.closest('#ulcUndo')) { history = engine.undo(history); render(); return; }
      if (event.target.closest('#ulcRedo')) { history = engine.redo(history); render(); return; }
      if (event.target.closest('#ulcToggleSlot')) {
        const document = current();
        const slot = Number($('#ulcReserveSlot').value);
        if (!slot) return;
        const used = new Set(document.usedSlots);
        if (used.has(slot)) used.delete(slot);
        else used.add(slot);
        commit({ ...document, usedSlots:[...used] });
        return;
      }
      if (event.target.closest('#ulcFillRow')) { fillRemaining(true); return; }
      if (event.target.closest('#ulcFillPage')) { fillRemaining(false); return; }
      if (event.target.closest('#ulcFitObject') && primary() && !primary().locked) {
        const object = primary(), paper = current().paper;
        const width = Math.min(object.widthMm, paper.widthMm / 2 / paper.scaleX);
        const height = Math.min(object.heightMm, paper.heightMm / 2 / paper.scaleY);
        const side = Math.min(width, height);
        const widthMm = object.type === 'qr' ? side : width;
        const heightMm = object.type === 'qr' ? side : height;
        updatePrimary({ widthMm, heightMm, xMm:paper.widthMm / 2 / paper.scaleX - widthMm / 2,
          yMm:paper.heightMm / 2 / paper.scaleY - heightMm / 2, ...(object.type === 'qr' ? { freePlacement:true } : {}) });
        return;
      }
      if (event.target.closest('#ulcDuplicate') && primary()) { const next = engine.duplicateObject(current(), primary().id); commit(next); setSelection([next.objects.at(-1).id]); return; }
      if (event.target.closest('#ulcDelete')) { commit(engine.deleteObjects(current(), [...selectedIds])); setSelection([]); return; }
      if (event.target.closest('#ulcLock') && primary()) { updatePrimary({ locked: !primary().locked }); return; }
      if (event.target.closest('#ulcCopy') && primary()) { clipboard = clone(primary()); api.toast?.('Objeto copiado.'); return; }
      if (event.target.closest('#ulcPaste') && clipboard) {
        const { id, z, ...copied } = clipboard;
        const next = engine.addObject(current(), copied.type, { ...copied, locked:false, xMm:copied.xMm + 2, yMm:copied.yMm + 2 });
        commit(next);
        setSelection([next.objects.at(-1).id]);
        return;
      }
      if (event.target.closest('#ulcFront') && primary()) { commit(engine.arrangeObject(current(), primary().id, 'front')); return; }
      if (event.target.closest('#ulcBack') && primary()) { commit(engine.arrangeObject(current(), primary().id, 'back')); return; }
      const saveButton = event.target.closest('#ulcSaveTemplate, #ulcSaveTemplateAsNew');
      if (saveButton) {
        if (savingTemplate) return;
        const existing = (api.getTemplates?.() || []).find((template) => template.id === activeTemplateId);
        const forceNew = saveButton.id === 'ulcSaveTemplateAsNew';
        const name = root.prompt('Nombre de la plantilla:', forceNew || !existing ? 'Etiqueta universal' : existing.name)?.trim();
        if (!name) return;
        savingTemplate = true;
        saveButton.disabled = true;
        try {
          const targetId = !forceNew && existing?.name === name ? activeTemplateId : '';
          const saved = await api.saveTemplate?.(name, { ...current(), priceFormat }, targetId, activeProfileId);
          if (saved?.id && modal.isConnected) { activeTemplateId = saved.id; render(); }
        } catch (error) {
          api.toast?.(error.message || 'No se pudo guardar la plantilla.', 'err');
        } finally {
          savingTemplate = false;
          saveButton.disabled = false;
        }
        return;
      }
      if (event.target.closest('#ulcSaveProfile, #ulcSaveProfileAsNew')) {
        const validation = root.CLICK360_SMART_PRINT?.validatePaperProfile(engine.toPrintPaper(current()));
        if (validation?.valid === false) { api.toast?.(validation.errors[0], 'err'); return; }
        const button = event.target.closest('#ulcSaveProfile, #ulcSaveProfileAsNew');
        if (button.disabled) return;
        button.disabled = true;
        try {
          const saved = await api.saveProfile?.(current(), button.id === 'ulcSaveProfileAsNew' ? '' : activeProfileId, inputValue(modalRoot, 'ulcProfileName'));
          if (!saved || !modal.isConnected) return;
          activeProfileId = String(saved.id || activeProfileId);
          profileNameEdited = false;
          render();
        } catch (error) {
          api.toast?.(error.message || 'No se pudo guardar el perfil.', 'err');
        } finally { button.disabled = false; }
        return;
      }
      if (event.target.closest('#ulcCalibrationSheet, #ulcCalibrationThreeRows')) {
        if (_ulcPrintState !== 'idle') return;
        _setUlcPrintState('open');
        try { await api.printCalibration?.(current(), event.target.closest('#ulcCalibrationThreeRows') ? 3 : 1); }
        catch (error) { api.toast?.(error.message || 'No se pudo imprimir la calibración.', 'err'); }
        finally { _setUlcPrintState('idle'); }
        return;
      }
      if (event.target.closest('#ulcCopyGeometry')) {
        const doc = current();
        const paper = engine.toPrintPaper(doc);
        const media = root.CLICK360_SMART_PRINT.resolvePhysicalMedia(paper);
        const plan = engine.buildPrintPlan([{ product:{}, copies:doc.quantity }], doc);
        const { widthMm, heightMm, columns, rows, dpi, gapXmm, gapYmm, scaleX, scaleY,
          xOffsetMm, yOffsetMm, orientation, contentRotation } = doc.paper;
        const diagnosis = { build:root.CLICK360_RUNTIME_GUARD?.getReleaseMetadata?.().buildSha || '', origin:root.location.origin,
          widthMm, heightMm, columns, rows, dpi, gapXmm, gapYmm, scaleX, scaleY, xOffsetMm, yOffsetMm,
          orientation, contentRotation, media, startSlot:doc.startSlot, reserved:doc.usedSlots,
          pages:plan.pages.length, pageOne:plan.pages[0]?.cells.map(({ slot, status, xMm, yMm }) => ({ slot, status, xMm, yMm })) };
        try {
          await root.navigator.clipboard.writeText(JSON.stringify(diagnosis, null, 2));
          api.toast?.('Medidas y casillas copiadas.');
        } catch { api.toast?.('El navegador no permitió copiar las medidas.', 'err'); }
        return;
      }
      if (event.target.closest('#ulcSimpleMode')) { api.toast?.('Ya estás en Modo simple · Lienzo.', 'info'); return; }
      if (event.target.closest('#ulcAdvanced')) { api.closeModal?.(); api.openAdvanced?.({ ...current(), priceFormat }, activeTemplateId, activeProfileId); return; }
      // --- Template card quick actions ---
      const tplPrint = event.target.closest('[data-ulc-tpl-print]');
      const tplEdit = event.target.closest('[data-ulc-tpl-edit]');
      const tplDelete = event.target.closest('[data-ulc-tpl-delete]');
      if (tplPrint) {
        const tplId = tplPrint.dataset.ulcTplPrint;
        const template = (api.getTemplates?.() || []).find((t) => t.id === tplId);
        if (!template) { api.toast?.('Plantilla no encontrada.', 'err'); return; }
        // Load template document snapshot — does NOT change active editor state
        const tplDoc = api.templateDocument?.(template) || engine.normalizeDocument(template.universalDocument || template);
        await executePrint({ ...tplDoc, priceFormat:template.priceFormat || 'full' }, 'pdf');
        return;
      }
      if (tplEdit) {
        const tplId = tplEdit.dataset.ulcTplEdit;
        const template = (api.getTemplates?.() || []).find((t) => t.id === tplId);
        if (template) {
          const snapshot = api.templateDocument?.(template) || template.universalDocument || template;
          activeTemplateId = tplId;
          activeProfileId = snapshot.profileId || template.universalProfileId || '';
          profileNameEdited = false;
          priceFormat = template.priceFormat || 'full';
          history = engine.createHistory(engine.normalizeDocument(snapshot));
          selectedIds = new Set(history.present.objects.slice(0, 1).map((object) => object.id));
          render();
        }
        return;
      }
      if (tplDelete) {
        const tplId = tplDelete.dataset.ulcTplDelete;
        const template = (api.getTemplates?.() || []).find((t) => t.id === tplId);
        const confirmed = tplId && root.confirm?.(`¿Eliminar la plantilla "${template?.name || 'sin nombre'}"? Esta acción solo borra el diseño guardado.`) !== false;
        if (confirmed) {
          const deleted = await api.deleteTemplate?.(tplId);
          if (deleted !== false) {
            if (activeTemplateId === tplId) activeTemplateId = '';
            api.toast?.('Plantilla eliminada.', 'ok');
          }
          render();
        }
        return;
      }
      // --- Print / PDF buttons with state machine guard ---
      if (event.target.closest('#ulcPrint') || event.target.closest('#ulcSystemPrint')) {
        const mode = event.target.closest('#ulcSystemPrint') ? 'system' : 'pdf';
        await executePrint({ ...engine.normalizeDocument(current()), priceFormat }, mode);
        return;
      }
    });
    modal.addEventListener('change', async (event) => {
      if (event.target.id === 'ulcPriceFormat') { priceFormat = event.target.value; render(); return; }
      if (event.target.id === 'ulcPreset') {
        const preset = PRESETS[event.target.value] || PRESETS.custom;
        const document = current();
        const paper = { ...preset, contentRotation:document.paper.contentRotation };
        if (preset.id === document.paper.id) return;
        const previous = document.paper;
        const adapt = (paper.widthMm !== previous.widthMm || paper.heightMm !== previous.heightMm)
          && root.confirm?.('¿Adaptar las posiciones y tamaños al nuevo adhesivo? Pulsa Cancelar para conservar las medidas del diseño.');
        const objects = engine.resizeDesign(document, paper, adapt);
        activeProfileId = '';
        profileNameEdited = false;
        commit({ ...document, paper, objects });
        return;
      }
      if (event.target.id === 'ulcProfiles') {
        const nextProfileId = event.target.value || '';
        const profile = (api.getProfiles?.() || []).find((item) => item.id === nextProfileId);
        const paper = current().paper;
        if (profile?.universalPaper && (profile.universalPaper.widthMm !== paper.widthMm || profile.universalPaper.heightMm !== paper.heightMm)) {
          api.toast?.('El perfil tiene otro tamaño de adhesivo. Cambia primero las medidas del diseño.', 'err');
          event.target.value = activeProfileId;
          return;
        }
        activeProfileId = nextProfileId;
        profileNameEdited = false;
        api.selectProfile?.(activeProfileId);
        if (profile?.universalPaper) commit({ ...current(), paper: { ...current().paper, ...profile.universalPaper, contentRotation:current().paper.contentRotation } });
        else render();
        return;
      }
      if (event.target.id === 'ulcImageInput') {
        const input = event.target;
        const appendImage = (imageData) => {
          if (!imageData || !modalRoot.querySelector('#ulcStage')) return;
          const next = engine.addObject(current(), 'image', { imageData });
          commit(next); setSelection([next.objects.at(-1).id]);
        };
        if (typeof api.readImage === 'function') {
          api.readImage(input, appendImage);
          input.value = '';
          return;
        }
        const file = input.files?.[0];
        if (!file || !file.type.startsWith('image/') || file.size > 1_500_000) { input.value = ''; return; }
        const imageData = await new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => resolve(''); reader.readAsDataURL(file); });
        appendImage(imageData);
        input.value = '';
        return;
      }
      if (['ulcWidth','ulcHeight','ulcColumns','ulcRows','ulcGapX','ulcGapY','ulcOrientation','ulcShape','ulcContentRotation','ulcDpi','ulcMediaWidth','ulcPitch','ulcMarginLeft','ulcMarginRight','ulcOffsetX','ulcOffsetY','ulcScaleX','ulcScaleY'].includes(event.target.id)) { applyPaperInputs(event.target.id); return; }
      if (['ulcX','ulcY','ulcObjectWidth','ulcObjectHeight','ulcRotation','ulcText'].includes(event.target.id)) { updateFromProperties(event.target); return; }
      if (event.target.id === 'ulcObjectSelect') { setSelection([event.target.value]); return; }
      if (event.target.id === 'ulcQuantity') { commit({ ...current(), quantity: Math.max(1, Math.trunc(n(event.target.value, 1)) )}); return; }
      if (event.target.id === 'ulcStartSlot') { commit({ ...current(), startSlot: Math.max(1, Math.trunc(n(event.target.value, 1))) }); return; }
      if (event.target.id === 'ulcGrid') { commit({ ...current(), gridMm: event.target.checked ? 2 : 0 }); return; }
      if (event.target.id === 'ulcSnap') { commit({ ...current(), snap: event.target.checked }); return; }
    });
    $('#ulcProfileName').addEventListener('input', () => { profileNameEdited = true; });
    $('.ulcSheet').addEventListener('toggle', renderSheetPlan);
    $('#ulcZoom').addEventListener('input', (event) => { zoom = n(event.target.value, 1); render(); });
    // r37.2 (mission item #19, mobile "Ajustar a pantalla" is a required
    // control, not optional): compute the zoom that makes the CURRENT
    // paper's full stage fit inside the viewport's real available area
    // (viewport padding + the rulers' own reserved space), clamped to the
    // same 0.5-2 range the slider itself allows.
    $('#ulcFitScreen').onclick = () => {
      const viewport = $('#ulcViewport');
      if (!viewport) return;
      const paper = current().paper;
      const style = getComputedStyle(viewport);
      const paddingX = parseFloat(style.paddingLeft || 0) + parseFloat(style.paddingRight || 0);
      const paddingY = parseFloat(style.paddingTop || 0) + parseFloat(style.paddingBottom || 0);
      // The viewport padding already reserves space for both rulers.
      const availableWidth = Math.max(1, (viewport.clientWidth - paddingX) * 0.96);
      const availableHeight = Math.max(1, (viewport.clientHeight - paddingY) * 0.96);
      const mmToPxAt1x = 3.779527559;
      const fitZoom = Math.min(availableWidth / (paper.widthMm * mmToPxAt1x), availableHeight / (paper.heightMm * mmToPxAt1x));
      zoom = Math.max(0.01, Math.min(2, Math.floor(fitZoom * 100) / 100));
      viewport.scrollTo(0, 0);
      $('#ulcZoom').value = zoom;
      render();
    };
    let spaceHeld = false;
    let pan = null;
    const viewport = $('#ulcViewport');
    stage.addEventListener('keyup', event => { if (event.code === 'Space') spaceHeld = false; });
    stage.addEventListener('blur', () => { spaceHeld = false; });
    viewport.addEventListener('pointerdown', event => {
      if (!spaceHeld && event.button !== 1) return;
      pan = { id:event.pointerId, x:event.clientX, y:event.clientY, left:viewport.scrollLeft, top:viewport.scrollTop };
      try { viewport.setPointerCapture(event.pointerId); } catch {}
      event.preventDefault();
    }, true);
    viewport.addEventListener('pointermove', event => {
      if (pan?.id !== event.pointerId) return;
      viewport.scrollTo(pan.left - event.clientX + pan.x, pan.top - event.clientY + pan.y);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(type, event => {
      if (pan?.id === event.pointerId) pan = null;
    });
    $('#ulcAddImage').onclick = () => $('#ulcImageInput').click();
    $('#ulcStage').addEventListener('keydown', (event) => {
      if (event.code === 'Space') { spaceHeld = true; event.preventDefault(); return; }
      const delta = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }[event.key];
      const object = primary();
      if (!delta || !object || object.locked) return;
      const paper = current().paper;
      const a = engine.fromOutputPoint(paper, 0, 0);
      const b = engine.fromOutputPoint(paper, ...delta);
      const step = event.shiftKey ? 5 : 1;
      updatePrimary({ xMm:object.xMm + step * (b.xMm - a.xMm), yMm:object.yMm + step * (b.yMm - a.yMm), ...(object.type === 'qr' ? { freePlacement:true } : {}) });
      event.preventDefault();
    });
    stage.addEventListener('pointerdown', (event) => {
      if (gesture || pan || event.button !== 0) return;
      const element = event.target.closest('[data-ulc-object]');
      if (!element) { setSelection([]); return; }
      const id = element.dataset.ulcObject;
      const object = objectById(id);
      const mode = event.target.closest('[data-ulc-handle]')?.dataset.ulcHandle || 'move';
      if (!object) return;
      if (event.shiftKey) {
        if (selectedIds.has(id)) selectedIds.delete(id);
        else selectedIds.add(id);
        render();
        return;
      }
      if (!selectedIds.has(id)) selectedIds = new Set([id]);
      if (!object.locked) {
        const point = stagePoint(event);
        gesture = { id, pointerId:event.pointerId, mode, start:point, startDocument:current() };
        try { stage.setPointerCapture?.(event.pointerId); } catch {}
        stage.focus({ preventScroll:true });
        event.preventDefault();
      }
      render();
    });

    function applyGesture(event) {
      const point = stagePoint(event);
      const { id, mode, start, startDocument } = gesture;
      const dx = point.xMm - start.xMm, dy = point.yMm - start.yMm;
      if (Math.hypot(dx, dy) < 0.001) { history = { ...history, present:startDocument }; return; }
      const objects = startDocument.objects.map((object) => {
        if (object.locked || (mode === 'move' ? !selectedIds.has(object.id) : object.id !== id)) return object;
        let patch;
        if (mode === 'rotate') {
          const paper = startDocument.paper;
          const box = object.type === 'qr' ? engine.fitQrBox(object, paper) : null;
          const cx = box ? (box.xMm + box.widthMm / 2) / paper.scaleX : object.xMm + object.widthMm / 2;
          const cy = box ? (box.yMm + box.heightMm / 2) / paper.scaleY : object.yMm + object.heightMm / 2;
          const angle = (p) => Math.atan2((p.yMm - cy) * (box ? paper.scaleY : 1), (p.xMm - cx) * (box ? paper.scaleX : 1));
          const degrees = object.rotation + (angle(point) - angle(start)) * 180 / Math.PI;
          patch = { rotation:Math.round(((degrees + 180) % 360 + 360) % 360 - 180) };
        } else if (mode === 'resize') {
          patch = engine.resizeFromCorner(object, dx, dy, snap);
        } else {
          patch = { xMm:object.xMm + snap(dx), yMm:object.yMm + snap(dy) };
        }
        return { ...object, ...patch, layoutVersion:2, ...(object.type === 'qr' ? { freePlacement:true } : {}) };
      });
      history = { ...history, present:engine.normalizeDocument({ ...startDocument, objects }) };
    }

    stage.addEventListener('pointermove', (event) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      applyGesture(event);
      schedulePreview();
      event.preventDefault();
    });
    const finishGesture = (event) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const initial = gesture.startDocument;
      if (event.type === 'pointerup') applyGesture(event);
      const final = event.type === 'pointerup' ? current() : initial;
      gesture = null;
      history = { ...history, present:initial };
      if (final !== initial) history = engine.commit(history, final);
      render();
    };
    stage.addEventListener('pointerup', finishGesture);
    stage.addEventListener('pointercancel', finishGesture);
    stage.addEventListener('lostpointercapture', finishGesture);
    render();
  }

  root.CLICK360_UNIVERSAL_LABEL_EDITOR = Object.freeze({ PRESETS, open });
})(typeof window !== 'undefined' ? window : globalThis);
