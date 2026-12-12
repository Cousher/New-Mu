import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLASS_DATA, FACTION_DATA } from '../src/data/classes.js';
import { SLOTS, JEWEL_INFO, SHOP_CATALOG } from '../src/data/items.js';
import { ZONES } from '../src/data/world.js';
import { itemArt, landscape, portrait, sectionButtons, sections, skillArt } from '../src/ui/art.js';
import { NetClient } from '../src/net/client.js';

function checkWebp(path) {
  const file = readFileSync(new URL('../' + path, import.meta.url));
  assert.equal(file.toString('ascii', 8, 12), 'WEBP', path);
}

function checkTile(html) {
  assert.match(html, /class="(spell|item)-art"/);
  const coordinates = [...html.matchAll(/--art-[xy]:([\d.]+)%/g)];
  assert.equal(coordinates.length, 2);
  for (const [, value] of coordinates) assert.ok(Number(value) <= 100);
}

test('Every class has an illustration, portrait and a distinct tile for each ability', () => {
  checkWebp('assets/ui/skills.webp');
  for (const hero of Object.values(CLASS_DATA)) {
    checkWebp(`assets/ui/${hero.id}.webp`);
    checkWebp(portrait(hero.id).match(/src="([^"]+)"/)[1]);
    const icons = hero.skills.map((_, index) => skillArt(hero.id, index));
    icons.forEach(checkTile);
    assert.equal(new Set(icons).size, hero.skills.length);
  }
});

test('The atlas, encounters, equipment, factions and shop resolve local artwork', () => {
  for (const zone of [...Object.keys(ZONES), 'crywolf', 'forge']) {
    checkWebp(landscape(zone).match(/src="([^"]+)"/)[1]);
  }
  checkWebp('assets/ui/items.webp');
  const icons = [...Object.keys(FACTION_DATA), ...Object.keys(JEWEL_INFO),
    ...Object.values(SLOTS).map(slot => slot.icon), ...SHOP_CATALOG.map(item => item.id)];
  for (const icon of icons) checkTile(itemArt(icon));
});

test('HUD and panel menus have matching routes, distinct shortcuts and no duplicate badges', () => {
  const dock = sectionButtons(true);
  const nav = sectionButtons(false);
  assert.equal(new Set(sections.map(([id]) => id)).size, sections.length);
  assert.equal(new Set(sections.map(([, , key]) => key)).size, sections.length);
  for (const [id, label, key, , badge] of sections) {
    for (const menu of [dock, nav]) {
      assert.ok(menu.includes(`data-panel="${id}"`));
      assert.ok(menu.includes(`aria-label="${label}"`));
      assert.ok(menu.includes(`aria-keyshortcuts="${key}"`));
    }
    if (badge) {
      assert.ok(dock.includes(`id="${badge}"`));
      assert.ok(!nav.includes(`id="${badge}"`));
    }
  }
});

test('Continuing a local save closes the guest connection and ignores pending reconnects', () => {
  let closed = false;
  const client = Object.create(NetClient.prototype);
  client.connected = true;
  client.ws = { close() { closed = true; } };
  client.stayLocal();
  assert.ok(closed);
  assert.equal(client.connected, false);
  // Simulate a retry that was queued before the user selected local play.
  Object.defineProperty(client, 'ws', { get() { assert.fail('Unexpected socket access'); } });
  client.connect();
});
