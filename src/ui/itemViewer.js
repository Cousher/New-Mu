import { THREE } from '../../vendor/three-engine.js';
import { getEquipmentVisuals } from '../data/items.js';
import { itemDisplaySpec, createItemDisplay } from '../engine/itemDisplay.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function heroPreview(models, state, portrait, previewPlus = null) {
  const vis = getEquipmentVisuals(state.equipment, state.classId, state.transmog);
  if (previewPlus !== null && !portrait) {
    vis.helmPlus = vis.armorPlus = vis.pantsPlus = vis.glovesPlus = vis.bootsPlus = previewPlus;
    vis.weaponPlus = vis.offhandPlus = vis.wingPlus = previewPlus;
  }
  if (portrait) {
    // Head and shoulders only. No changes to the equipped items or wardrobe.
    vis.helmSet = vis.baseSet;
    vis.helmPlus = 0;
    vis.weaponKey = vis.offhandKey = vis.wingKey = vis.mountKey = vis.mountFamily = null;
    vis.weaponKind = 'unarmed';
  }
  if (!models.has('player_skeleton')) return null;
  const sets = [...new Set([vis.baseSet, vis.helmSet, vis.armorSet, vis.pantsSet, vis.bootsSet, vis.glovesSet].filter(Boolean))];
  const items = [vis.weaponKey, vis.offhandKey, vis.wingKey, vis.mountKey].filter(Boolean);
  for (const k of sets) models.ensureSet(k);
  for (const k of items) models.ensureItem(k);
  if (sets.some(k => !models.isSetSettled(k)) || items.some(k => !models.isItemSettled(k))) return null;
  const rig = models.instantiateModularHero(vis);
  if (!rig) return null;
  rig.update(0.02, { timeSec: 0 });
  rig.group.updateMatrixWorld(true);
  const center = new THREE.Vector3(0, vis.mountKey ? 1.55 : vis.wingKey ? 1.35 : 1.0, 0);
  if (portrait) {
    const head = new THREE.Box3();
    rig.group.traverse(o => {
      if (o.name === 'Slot_Helm_bound') head.expandByObject(o, true);
    });
    if (!head.isEmpty()) {
      head.getCenter(center);
      center.y = head.max.y - 0.23;
    }
  }
  return {
    group: rig.group, center,
    distance: portrait ? 1.52 : vis.mountKey ? 10.6 : vis.wingKey ? 9.1 : 6.1,
    update(time, dt) { rig.update(dt, { timeSec: time }); },
    dispose() { rig.dispose(); }
  };
}

function getHeroVisSig(state) {
  const v = getEquipmentVisuals(state.equipment, state.classId, state.transmog);
  return JSON.stringify([
    v.classId, v.helmSet, v.armorSet, v.pantsSet, v.glovesSet, v.bootsSet,
    v.helmPlus, v.armorPlus, v.pantsPlus, v.glovesPlus, v.bootsPlus,
    v.helmRarity, v.armorRarity, v.pantsRarity, v.glovesRarity, v.bootsRarity,
    v.weaponKey, v.weaponPlus, v.offhandKey, v.offhandPlus, v.wingKey, v.wingPlus, v.wingColor,
    v.mountKey
  ]);
}

// One on-demand pass on the game's existing WebGL context. The world is redrawn
// immediately afterwards. No additional renderer, animation loop or asset cache.
export function openItemViewer(renderer, state, item, initialMode = 'item') {
  const dialog = document.createElement('dialog');
  dialog.className = 'mu-viewer';
  dialog.setAttribute('aria-labelledby', 'mu-viewer-title');
  dialog.innerHTML = `
    <header><div><small>Armería</small><h2 id="mu-viewer-title"></h2></div>
      <button data-close aria-label="Cerrar vista 3D" autofocus>×</button></header>
    <nav aria-label="Modelo">
      <button data-mode="item" ${item ? '' : 'hidden'}>Objeto</button><button data-mode="hero">Mi personaje</button><button data-mode="portrait">Rostro</button>
    </nav>
    <div class="viewer-stage">
      <canvas tabindex="0" aria-label="Girás el modelo arrastrando o con las flechas. Usá la rueda para acercar."></canvas>
      <span role="status"></span>
    </div>
    <footer><button data-spin>Giro</button><label>Zoom <input type="range" min="65" max="210" step="5" value="100"></label>
      <span class="viewer-evo" aria-label="Evolución visual" style="display:inline-flex;gap:4px;align-items:center">
        <button data-evo="0" title="+0 a +6: Materiales naturales y desgaste">+0</button>
        <button data-evo="8" title="+7 a +9: Reflejos metálicos y grabados">+8</button>
        <button data-evo="11" title="+10 a +11: Energía interna y grietas incandescentes">+11</button>
        <button data-evo="13" title="+12 a +13: Partículas mágicas y ornamentación">+13</button>
        <button data-evo="15" title="+14 a +15: Apariencia legendaria y efectos dinámicos">+15</button>
      </span>
      <button data-reset>Restablecer</button></footer>`;
  document.body.appendChild(dialog);
  const find = selector => dialog.querySelector(selector);
  const canvas = find('canvas'), ctx = canvas.getContext('2d');
  const zoom = find('input'), spin = find('[data-spin]'), status = find('[role=status]');
  const scene = new THREE.Scene();
  scene.environment = renderer.envTexture;
  scene.environmentIntensity = 0.58;
  scene.background = new THREE.Color(0x111725);
  const sun = new THREE.DirectionalLight(0xffe1bd, 2.25);
  sun.position.set(-3, 5, 5);
  const rim = new THREE.DirectionalLight(0x91baff, 2.6);
  rim.position.set(3, 2.5, -4);
  scene.add(sun, rim, new THREE.HemisphereLight(0xc4d9ff, 0x9f7356, 1.05));
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 60);
  const spec = item ? itemDisplaySpec({ kind: 'item', item }, state.classId) : null;
  const viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  const origin = new THREE.Vector3();
  let mode, model, modelVisSig = '', yaw, pitch, dragging, lastFrame = 0, started, spinning, previewPlus = null;
  const setSpin = value => { spinning = value; spin.setAttribute('aria-pressed', String(value)); };
  function reset() {
    yaw = 0;
    pitch = mode === 'item' ? 0.08 : 0;
    zoom.value = 100;
    setSpin(false);
  }
  function clear() {
    if (model) { scene.remove(model.group); model.dispose(); model = null; }
  }
  function select(next) {
    clear();
    mode = next;
    modelVisSig = '';
    reset();
    started = performance.now();
    status.textContent = 'Cargando modelo…';
    canvas.style.visibility = 'hidden';
    const shownPlus = previewPlus !== null ? previewPlus : (item?.plus || 0);
    find('h2').textContent = mode === 'item' && item ? item.name + (shownPlus ? ' +' + shownPlus : '') : state.playerName || 'Mi personaje';
    for (const b of dialog.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
  for (const b of dialog.querySelectorAll('[data-mode]')) b.onclick = () => select(b.dataset.mode);
  for (const b of dialog.querySelectorAll('[data-evo]')) {
    b.onclick = () => {
      previewPlus = Number(b.dataset.evo);
      for (const eb of dialog.querySelectorAll('[data-evo]')) eb.setAttribute('aria-pressed', String(eb === b));
      if (mode === 'item' && model?.setPlus) {
        model.setPlus(previewPlus);
        if (item) find('h2').textContent = item.name + (previewPlus ? ' +' + previewPlus : '');
      } else {
        if (spec) spec.plus = previewPlus;
        select(mode);
      }
    };
  }
  find('[data-close]').onclick = () => dialog.close();
  find('[data-reset]').onclick = reset;
  spin.onclick = () => setSpin(!spinning);
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    dragging = { x: e.clientX, y: e.clientY, yaw, pitch };
    setSpin(false);
  };
  canvas.onpointermove = e => {
    if (!dragging) return;
    yaw = dragging.yaw - (e.clientX - dragging.x) * 0.012;
    pitch = clamp(dragging.pitch + (e.clientY - dragging.y) * 0.01, -1.32, 1.32);
  };
  canvas.onlostpointercapture = () => { dragging = null; };
  canvas.onwheel = e => {
    e.preventDefault();
    zoom.value = Number(zoom.value) - Math.sign(e.deltaY) * 10;
  };
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (e.target !== canvas || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    setSpin(false);
    yaw += e.key === 'ArrowLeft' ? 0.16 : e.key === 'ArrowRight' ? -0.16 : 0;
    pitch = clamp(pitch + (e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowDown' ? -0.1 : 0), -1.32, 1.32);
  };
  dialog.onclose = () => { clear(); dialog.remove(); };
  renderer.recordViewerMetrics?.({ opened: true });
  select(item && initialMode === 'item' ? 'item' : (initialMode === 'portrait' ? 'portrait' : 'hero'));
  dialog.showModal();

  return {
    dialog,
    draw(now) {
      if (!dialog.open || now - lastFrame < 1000 / 24 || renderer._contextLost) return;
      const dt = Math.min(0.06, (now - lastFrame) * 0.001);
      lastFrame = now;
      if (mode !== 'item') {
        const curSig = getHeroVisSig(state);
        if (model && modelVisSig && curSig !== modelVisSig) {
          clear();
          started = now;
        }
      }
      if (!model) {
        if (now - started > 12000) { status.textContent = 'Modelo no disponible'; return; }
        model = mode === 'item' && spec ? createItemDisplay(renderer.models, spec) : heroPreview(renderer.models, state, mode === 'portrait', previewPlus);
        if (!model) return;
        modelVisSig = mode === 'item' ? '' : getHeroVisSig(state);
        scene.add(model.group);
        status.textContent = '';
        canvas.style.visibility = 'visible';
      }
      if (spinning) yaw += dt * 0.64;
      const focus = model.center || origin;
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      camera.position.multiplyScalar((model.distance || 3) * 100 / Number(zoom.value)).add(focus);
      camera.lookAt(focus);
      model.update(now * 0.001, dt);
      const rr = renderer.threeRenderer;
      const ratio = rr.getPixelRatio();
      const size = Math.min(renderer.quality === 'low' ? 320 : 576, rr.domElement.width, rr.domElement.height);
      if (!size) return;
      if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
      const wasScissored = rr.getScissorTest();
      rr.getViewport(viewport);
      rr.getScissor(scissor);
      const t0 = performance.now();
      const callsBefore = rr.info.render.calls;
      const trisBefore = rr.info.render.triangles;
      try {
        rr.setViewport(0, 0, size / ratio, size / ratio);
        rr.setScissor(0, 0, size / ratio, size / ratio);
        rr.setScissorTest(true);
        rr.clear();
        rr.render(scene, camera);
        ctx.drawImage(rr.domElement, 0, rr.domElement.height - size, size, size, 0, 0, size, size);
        renderer.recordViewerMetrics?.({
          drawMs: performance.now() - t0,
          calls: Math.max(0, rr.info.render.calls - callsBefore),
          triangles: Math.max(0, rr.info.render.triangles - trisBefore)
        });
      } finally {
        rr.setScissorTest(wasScissored);
        rr.setScissor(scissor);
        rr.setViewport(viewport);
      }
    }
  };
}
