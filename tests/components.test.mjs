// components.test.mjs — global component registry pins (oz dec
// 18 2026 13:49): manifest shape, interlinks, settings persist
// per namespace, zoom-chase toggle in theme sheet applies live
// to pet, theme change -> pet reaction event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
import { buildCatalogue } from '../selector/catalogue.mjs';
import { loadDefinitions } from '../selector/build-vendored.mjs';
import {
  renderSelectorJs, renderComponentsJs,
} from '../selector/generate.mjs';
import { componentsManifest } from '../selector/components.mjs';
import { route } from '../api/router.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogue = buildCatalogue(loadDefinitions(ROOT));
const selectorJs = renderSelectorJs(
  readFileSync(join(ROOT, 'selector', 'selector.js'), 'utf8'),
  catalogue);
const componentsJs = renderComponentsJs(
  readFileSync(join(ROOT, 'selector', 'components.js'), 'utf8'));

function makePage() {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body>' +
    '<div id="sel"></div></body></html>',
    { url: 'https://dashboard.casuconsulto.click/',
      runScripts: 'dangerously' });
  return dom;
}
function inject(window, code) {
  const script = window.document.createElement('script');
  script.textContent = code;
  window.document.body.appendChild(script);
}

test('manifest: selector + pet live, interlinks both ways', () => {
  const m = componentsManifest();
  const byId = Object.fromEntries(
    m.components.map((c) => [c.id, c]));
  assert.equal(byId['theme-selector'].status, 'live');
  assert.equal(byId.pet.status, 'live');
  assert.ok(byId.pet.mount.script.includes('/v1/pet.js'));
  assert.ok(byId['theme-selector'].mount.autoAttr);
  const zoom = byId.pet.settings.find((s) => s.key === 'zoomChase');
  assert.equal(zoom.type, 'boolean');
  assert.equal(zoom.default, true); // tacitus call, named in spec
  const selLinks = byId['theme-selector'].interlinks;
  assert.ok(selLinks.some((l) => l.to === 'pet' &&
    l.via === 'settings-sheet' && l.status === 'live'));
  assert.ok(selLinks.some((l) =>
    l.via === 'event:casu:theme-change' && l.status === 'live'));
  assert.ok(byId.pet.interlinks.some((l) =>
    l.to === 'theme-selector' && l.status === 'live'));
  // declared future stays declared, not faked live
  assert.equal(byId['site-guide'].status, 'declared');
  // every interlink target exists in the registry
  for (const c of m.components) {
    for (const l of c.interlinks) assert.ok(byId[l.to], l.to);
    for (const d of c.dependencies) {
      assert.ok(d.id, 'dependency id');
    }
  }
});

test('routes: /v1/components.json + .js served', () => {
  const json = route('/v1/components.json', ROOT);
  assert.equal(json.status, 200);
  const body = JSON.parse(json.body);
  assert.ok(body.components.some((c) => c.id === 'pet'));
  const js = route('/v1/components.js', ROOT);
  assert.equal(js.status, 200);
  assert.ok(js.body.includes('CasuComponents'));
  assert.ok(js.body.includes('zoomChase'));
});

test('runtime: settings persist per namespace + event fires', () => {
  const dom = makePage();
  const { window } = dom;
  inject(window, componentsJs);
  const cc = window.CasuComponents;
  assert.equal(cc.getSetting('pet', 'zoomChase'), true);
  let seen = null;
  window.document.addEventListener('casu:component-setting',
    (e) => { seen = e.detail; });
  cc.setSetting('pet', 'zoomChase', false);
  assert.equal(cc.getSetting('pet', 'zoomChase'), false);
  assert.equal(seen.component, 'pet');
  assert.equal(seen.value, false);
  assert.ok(window.document.cookie.includes('casu-components='));
  // theme cookie untouched by component settings
  assert.ok(!window.document.cookie.includes('casu-theme='));
  assert.deepEqual(
    Object.keys(cc.settings('pet')).sort(),
    ['idleActs', 'scrollFollow', 'zoomChase']);
  assert.ok(cc.interlinks('pet').length >= 2);
});

test('theme sheet renders pet toggles; zoom-chase toggle persists', () => {
  const dom = makePage();
  const { window } = dom;
  const document = window.document;
  inject(window, selectorJs);
  window.CasuThemes.mount(document.getElementById('sel'), {
    host: 'dashboard', defaultTheme: 'hub',
    fonts: catalogue.fonts, mode: 'both',
  });
  const box = document.querySelector(
    'input[data-component-id="pet"][data-setting-key="zoomChase"]');
  assert.ok(box, 'zoom-chase toggle in theme settings');
  assert.equal(box.checked, true);
  let seen = null;
  document.addEventListener('casu:component-setting',
    (e) => { seen = e.detail; });
  box.checked = false;
  box.dispatchEvent(new window.Event('change'));
  assert.equal(seen.key, 'zoomChase');
  assert.equal(seen.value, false);
  assert.equal(
    window.CasuThemes.getComponentSetting('pet', 'zoomChase'),
    false);
  // re-rendered sheet reflects persisted state
  const again = document.querySelector(
    'input[data-component-id="pet"][data-setting-key="zoomChase"]');
  assert.equal(again.checked, false);
});

test('theme pick dispatches casu:theme-change (pet interlink)', () => {
  const dom = makePage();
  const { window } = dom;
  const document = window.document;
  inject(window, selectorJs);
  window.CasuThemes.mount(document.getElementById('sel'), {
    host: 'dashboard', defaultTheme: 'hub',
    fonts: catalogue.fonts, mode: 'themes',
  });
  let seen = null;
  document.addEventListener('casu:theme-change',
    (e) => { seen = e.detail; });
  const card = document.querySelector(
    '[data-theme-id="synthwave"]');
  assert.ok(card);
  card.click();
  assert.equal(seen.theme, 'synthwave');
  assert.equal(seen.enter, true);
});

test('pet: disabledBehaviors + sample gate + defaults', () => {
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(
    readFileSync(join(ROOT, 'pet.js'), 'utf8'), sandbox);
  const pet = sandbox.CasuPet;
  assert.equal(pet.PET_SETTINGS_DEFAULTS.zoomChase, true);
  assert.deepEqual(
    [...pet.disabledBehaviors({ zoomChase: false, scrollFollow: true })],
    ['zoom-chase']);
  assert.deepEqual([...pet.disabledBehaviors({})], []);
  const ctx = { trigger: 'idle', clicks: 99, now: 1e12,
    disabled: ['zoom-chase'] };
  for (let seed = 1; seed < 60; seed++) {
    const b = pet.sampleBehavior(ctx, pet.seededRng(seed));
    assert.notEqual(b && b.id, 'zoom-chase');
  }
  assert.equal(pet.component.id, 'pet');
});
