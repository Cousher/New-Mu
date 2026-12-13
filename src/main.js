import { openItemViewer } from './ui/itemViewer.js';
// MU: Crónicas de Lorencia (Season 6 x Warcraft — First-Person 3D MMORPG) Main Loop & Controls
import { GameRenderer } from './engine/renderer.js';
import { GameState } from './game/state.js';
import { NetClient } from './net/client.js';
import { HudManager } from './ui/hud.js';
import { PanelManager } from './ui/panels.js';
import { showGalleryOnly } from './ui/creation.js';
import { projectToScreen } from './engine/math.js';
import { sound } from './engine/audio.js';

const canvas = document.getElementById('glCanvas');
const state = new GameState();
let renderer;
try {
  renderer = new GameRenderer(canvas);
} catch (error) {
  console.error('No se pudo iniciar la vista 3D', error);
}
if (renderer) state.net = new NetClient(state);

// Preview Lorencia & Live 3D Hero Showcase behind character creation screen!
state.enterZone('lorencia');
state.started = false;

const panels = new PanelManager(state, () => {
  hud.rebuildSkillBar();
  onResize();
}, (clsId, facId, customVis = null) => {
  renderer?.setShowcaseHero(clsId, facId, customVis);
});

let itemViewer = null;
if (renderer) panels.onInspectItem = (item, initialMode = 'item') => {
  if (!itemViewer?.dialog.open) itemViewer = openItemViewer(renderer, state, item, initialMode);
};

const hud = new HudManager(state, renderer, {
  openPanel: (name, opts) => panels.open(name, opts),
  interact: () => interactNearest()
});

if (!renderer) showGalleryOnly();
document.getElementById('startScreen').classList.remove('starting');

state.onBoxReveal = reveal => {
  panels.openingBoxUid = null;
  panels.lastBoxReveal = reveal || null;
  panels.invFilter = 'all';
  if (reveal?.item?.uid) {
    panels.selectedItemLoc = 'bag';
    panels.selectedSlot = null;
    panels.selectedItemUid = reveal.item.uid;
  }
};

state.onUiNotify = (topic, feedback) => {
  panels.clearPendingActions?.(topic);
  if (topic === 'trade') {
    panels.open('trade');
    return;
  }
  if (topic === 'trade_close') {
    if (panels.activePanel === 'trade') panels.close();
    else if (panels.isOpen()) panels.render();
    return;
  }
  if (!panels.isOpen()) return;
  if (feedback) panels.feedbackMsg = feedback;
  const matchesPanel =
    !topic ||
    panels.activePanel === topic ||
    (topic === 'events' && panels.activePanel === 'dungeon') ||
    (topic === 'quests' && panels.activePanel === 'npc_dialog') ||
    (topic === 'achievements' && panels.activePanel === 'quests') ||
    (topic === 'daily' && panels.activePanel === 'quests');
  if (matchesPanel) panels.render();
};

const saveBtnEl = document.getElementById('btnSaveNow');
let saveFlashTimer = null;
state.onSaveNotify = (cloudAck = false) => {
  if (!saveBtnEl) return;
  const isCloud = !!(state.onlineMode && state.accountKey);
  saveBtnEl.textContent = isCloud ? '☁ Guardado' : '✓ Guardado';
  saveBtnEl.title = isCloud
    ? `Sincronizado en la nube (@${state.accountKey}) — clic para guardar ahora`
    : 'Guardado localmente en este navegador (crea una cuenta para guardar en la nube)';
  saveBtnEl.classList.add('saved-ok');
  if (saveFlashTimer) clearTimeout(saveFlashTimer);
  saveFlashTimer = setTimeout(() => {
    saveBtnEl.classList.remove('saved-ok');
  }, cloudAck ? 1400 : 800);
};

saveBtnEl?.addEventListener('click', () => {
  if (!state.started) return;
  state.save(true);
  if (state.accountKey) state.net?.sendSaveBeacon(state.serializeClientPrefs());
  state.addChat('system', state.accountKey
    ? `✓ Progreso guardado en el servidor (@${state.accountKey}) y en este navegador.`
    : '✓ Progreso guardado en este navegador (crea una cuenta para sincronizarlo en el servidor).');
  sound.playClick();
});

function flushProgressOnLeave() {
  if (!state.started) return;
  state.save(true);
  state.net?.sendSaveBeacon(state.serializeClientPrefs());
}
window.addEventListener('pagehide', flushProgressOnLeave);
window.addEventListener('beforeunload', flushProgressOnLeave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushProgressOnLeave();
});

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  // The mobile showcase only fills the illustrated part of the page.
  renderer?.resize(w, state.started ? h : canvas.clientHeight);
  hud.resize(w, h);
}
window.addEventListener('resize', onResize);
document.getElementById('toggleShowcase').addEventListener('click', onResize);
onResize();

// Input Handling (First-Person WASD + Mouse Look + Pointer Lock + Mobile Touch + WoW Hotkeys)
const input = { w: false, a: false, s: false, d: false, shift: false, jump: false, turnLeft: false, turnRight: false, joyX: 0, joyY: 0 };
let isDraggingLook = false;
let lastMouseX = 0, lastMouseY = 0;
let dragMoved = 0;

// Mobile / Touch Controls (Virtual Joystick + Right-Side Camera Look Drag)
(() => {
  const joy = document.getElementById('touchJoy');
  const stick = document.getElementById('touchStick');
  let joyId = null, joyCx = 0, joyCy = 0;
  let lookId = null, lookX = 0, lookY = 0;

  if (joy && stick) {
    joy.addEventListener('touchstart', e => {
      const t = e.changedTouches[0];
      joyId = t.identifier;
      const r = joy.getBoundingClientRect();
      joyCx = r.left + r.width / 2;
      joyCy = r.top + r.height / 2;
      e.preventDefault();
    }, { passive: false });
    joy.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        const maxR = 38;
        let dx = t.clientX - joyCx, dy = t.clientY - joyCy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        input.joyX = dx / maxR;
        input.joyY = -dy / maxR;
        stick.style.transform = `translate(${dx}px, ${dy}px)`;
        e.preventDefault();
      }
    }, { passive: false });
    const resetJoy = e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        joyId = null; input.joyX = 0; input.joyY = 0;
        stick.style.transform = 'translate(0px, 0px)';
      }
    };
    joy.addEventListener('touchend', resetJoy);
    joy.addEventListener('touchcancel', resetJoy);
  }

  canvas.addEventListener('touchstart', e => {
    if (!state.started || panels.isOpen()) return;
    sound.ensure();
    const t = e.changedTouches[0];
    if (lookId === null) { lookId = t.identifier; lookX = t.clientX; lookY = t.clientY; }
  }, { passive: true });
  canvas.addEventListener('touchmove', e => {
    if (!state.started || panels.isOpen()) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== lookId) continue;
      const dx = t.clientX - lookX, dy = t.clientY - lookY;
      lookX = t.clientX; lookY = t.clientY;
      state.player.yaw -= dx * 0.0055;
      state.player.pitch = Math.max(-1.12, Math.min(1.12, state.player.pitch - dy * 0.0045));
    }
  }, { passive: true });
  const endLook = e => {
    for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
  };
  canvas.addEventListener('touchend', endLook);
  canvas.addEventListener('touchcancel', endLook);
})();

// Register Service Worker to cache heavy .glb models & Three.js bundle (while keeping code always fresh!)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost') && !location.pathname.includes('/dist/')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

function interactNearest() {
  const near = hud.findNearbyInteractable();
  if (!near) return;
  if (near.type === 'drop') {
    state.pickupDropByUid(near.obj.uid || near.obj.id);
  } else if (near.type === 'lore_stone') {
    const res = state.discoverLoreStone(near.obj.id);
    if (res?.entry) panels.openLoreEntry(res.entry.id);
  } else if (near.type === 'resource_node') {
    state.harvestResourceNode(near.obj.id);
  } else if (near.type === 'portal') {
    state.enterZone(near.obj.target);
  } else if (near.type === 'npc') {
    panels.openNpcDialogue(near.obj);
  }
}

function tryClickDrop3D(clientX, clientY) {
  const vp = renderer.viewProj;
  const p = state.player;
  let best = null, bestD = 64, bestWorldD = 999;
  for (const dr of (state.drops || [])) {
    const dy = renderer.currentZoneId ? (renderer.dropVisuals.get(dr.uid || dr.id)?.grp?.position?.y ?? p.y) : p.y;
    const scMesh = projectToScreen(dr.x, dy + 0.55, dr.z, vp, renderer.width, renderer.height);
    const scLbl  = projectToScreen(dr.x, dy + 1.85, dr.z, vp, renderer.width, renderer.height);
    let dPx = Infinity;
    if (scMesh && scMesh.visible) dPx = Math.min(dPx, Math.hypot(scMesh.x - clientX, scMesh.y - clientY));
    if (scLbl && scLbl.visible) dPx = Math.min(dPx, Math.hypot(scLbl.x - clientX, scLbl.y - clientY));
    if (dPx < bestD) {
      bestD = dPx;
      best = dr;
      bestWorldD = Math.hypot(dr.x - p.x, dr.z - p.z);
    }
  }
  if (!best) return false;
  if (bestWorldD <= 16.0) {
    state.pickupDropByUid(best.uid || best.id);
  } else {
    state.spawnFloatingText(best.x, p.y, best.z, 'Acércate para recoger', '#fbbf24');
  }
  return true;
}

function tryClickTarget3D(clientX, clientY) {
  const vp = renderer.viewProj;
  let best = null, bestD = 54;
  for (const m of state.getTargetableEntities()) {
    const sc = projectToScreen(m.x, m.y + 1.4 * m.scale, m.z, vp, renderer.width, renderer.height);
    if (!sc || !sc.visible) continue;
    const d = Math.hypot(sc.x - clientX, sc.y - clientY);
    if (d < bestD) { bestD = d; best = m; }
  }
  if (best) {
    state.targetId = best.uid;
    sound.playClick();
    return true;
  }
  return false;
}

canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('mousedown', e => {
  if (!state.started || panels.isOpen()) return;
  sound.ensure();
  if (document.pointerLockElement === canvas) {
    if (e.button === 0) state.useSkill(0);
    if (e.button === 2) state.useSkill(1);
    return;
  }
  isDraggingLook = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  dragMoved = 0;
});

canvas.addEventListener('dblclick', () => {
  if (!state.started || panels.isOpen()) return;
  canvas.requestPointerLock?.();
});

window.addEventListener('mouseup', e => {
  if (isDraggingLook && dragMoved < 6 && e.button === 0 && state.started && !panels.isOpen()) {
    if (!tryClickDrop3D(e.clientX, e.clientY) && !tryClickTarget3D(e.clientX, e.clientY)) {
      state.useSkill(0);
    }
  }
  isDraggingLook = false;
});

window.addEventListener('mousemove', e => {
  if (!state.started || panels.isOpen()) return;
  const sens = 0.0036;
  if (document.pointerLockElement === canvas) {
    state.player.yaw -= e.movementX * sens;
    state.player.pitch = Math.max(-1.12, Math.min(1.12, state.player.pitch - e.movementY * sens));
  } else if (isDraggingLook) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    state.player.yaw -= dx * sens * 1.15;
    state.player.pitch = Math.max(-1.12, Math.min(1.12, state.player.pitch - dy * sens * 1.15));
  }
});

document.getElementById('btnPointerLock')?.addEventListener('click', () => {
  if (!state.started) return;
  canvas.requestPointerLock?.();
});

window.addEventListener('keydown', e => {
  if (!state.started) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape' && panels.isOpen()) panels.close();
    return;
  }
  if (e.code === 'Space' && tag === 'BUTTON' && document.activeElement.matches(':focus-visible')) return;

  const k = e.key.toLowerCase();
  if (k === 'escape') {
    if (panels.isOpen()) panels.close();
    else if (!hud.closeTrays() && document.pointerLockElement) document.exitPointerLock?.();
    return;
  }
  if (e.key === 'F3') { e.preventDefault(); hud.togglePerfOverlay(); return; }
  if (k === 'c') { panels.open('character'); return; }
  if (k === 'b') { panels.open('inventory'); state.advanceTutorial('bag'); return; }
  if (k === 'n') { panels.open('talents'); return; }
  if (k === 'l') { panels.open('quests'); return; }
  if (k === 'i') { panels.open('dungeon'); return; }
  if (k === 'g') { panels.open('chaos'); return; }
  if (k === 'h') { panels.open('auction'); return; }
  if (k === 'k') { panels.open('shop'); return; }
  if (k === 'j') { panels.open('lore'); state.advanceTutorial('lore'); return; }
  if (k === 'm') { panels.open('map'); state.advanceTutorial('lore'); return; }
  if (k === 'o') { panels.open('online'); return; }
  if (e.key === 'Home') { e.preventDefault(); state.toggleHelper(); return; }

  if (panels.isOpen()) return;

  if (k === 'w' || e.key === 'ArrowUp') input.w = true;
  if (k === 's' || e.key === 'ArrowDown') input.s = true;
  if (k === 'a') input.a = true;
  if (k === 'd') input.d = true;
  if (e.key === 'ArrowLeft') input.turnLeft = true;
  if (e.key === 'ArrowRight') input.turnRight = true;
  if (e.key === 'Shift') input.shift = true;
  if (e.code === 'Space') { e.preventDefault(); input.jump = true; }

  if (k === 'tab') { e.preventDefault(); state.tabTarget(); }
  if (k === 'f') interactNearest();
  if (k === 'z') state.pickupNearestDrop(12.0);
  if (k === 'v') { state.cycleCameraMode(); sound.playClick(); }
  if (k === 'q') state.usePotion('hp');
  if (k === 'e') state.usePotion('mp');
  if (k === 'r') state.usePotion('sd');
  if (k === 't') state.useTownPortal();
  if (k === 'x') state.useRaidUtility();
  if (k >= '1' && k <= '6') state.useSkill(Number(k) - 1);
});

window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.w = false;
  if (k === 's' || e.key === 'ArrowDown') input.s = false;
  if (k === 'a') input.a = false;
  if (k === 'd') input.d = false;
  if (e.key === 'ArrowLeft') input.turnLeft = false;
  if (e.key === 'ArrowRight') input.turnRight = false;
  if (e.key === 'Shift') input.shift = false;
  if (e.code === 'Space') input.jump = false;
});

// Expose for debugging/testing
window.__MU_GAME__ = { state, renderer, hud, panels };

// Main 60 FPS Loop
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const timeSec = now / 1000;

  if (!state.started) {
    if (panels.creation.is3D) renderer.render(state, timeSec);
  } else {
    state.update(dt, input);
    if (itemViewer) {
      if (!itemViewer.dialog.open) itemViewer = null;
      else if (!panels.isOpen()) itemViewer.dialog.close();
      else itemViewer.draw(now);
    }
    renderer.render(state, timeSec);
    hud.update(now);
  }
  requestAnimationFrame(frame);
}
if (renderer) requestAnimationFrame(frame);
