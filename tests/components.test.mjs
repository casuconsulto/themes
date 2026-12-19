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
  const mode = byId.pet.settings.find((s) => s.key === 'chaseMode');
  assert.equal(mode.type, 'enum');
  assert.deepEqual(mode.options.map((o) => o.value),
    ['off', 'sometimes', 'wander', 'follow']);
  assert.deepEqual(mode.options.map((o) => o.label),
    ['off', 'sometimes', 'always', 'always follow']);
  assert.equal(mode.default, 'sometimes');
  const prob = byId.pet.settings.find(
    (s) => s.key === 'chaseProbability');
  assert.equal(prob.type, 'range');
  assert.equal(prob.min, 0); assert.equal(prob.max, 100);
  for (const key of ['chaseSpeed', 'chaseCooldownSec', 'floatSize',
                     'scrollIntensity', 'idleIntensity']) {
    const sch = byId.pet.settings.find((x) => x.key === key);
    assert.equal(sch.type, 'range', key);
    assert.ok(sch.max > sch.min, key);
  }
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
  assert.ok(js.body.includes('chaseMode'));
});

test('runtime: settings persist per namespace + event fires', () => {
  const dom = makePage();
  const { window } = dom;
  inject(window, componentsJs);
  const cc = window.CasuComponents;
  assert.equal(cc.getSetting('pet', 'chaseMode'), 'sometimes');
  assert.equal(cc.getSetting('pet', 'chaseProbability'), 50);
  let seen = null;
  window.document.addEventListener('casu:component-setting',
    (e) => { seen = e.detail; });
  cc.setSetting('pet', 'chaseMode', 'wander');
  assert.equal(cc.getSetting('pet', 'chaseMode'), 'wander');
  assert.equal(seen.component, 'pet');
  assert.equal(seen.value, 'wander');
  assert.ok(window.document.cookie.includes('casu-components='));
  // theme cookie untouched by component settings
  assert.ok(!window.document.cookie.includes('casu-theme='));
  assert.deepEqual(
    Object.keys(cc.settings('pet')).sort(),
    ['actionWeights', 'audioIntensity', 'audioReactive',
     'chaseCooldownSec', 'chaseMode',
     'chaseProbability',
     'chaseSpeed', 'floatSize', 'formLingerSecs', 'formPreference', 'glyphEmission', 'glyphEmissionThreshold',
     'glyphPalette', 'glyphPaletteCustom', 'glyphPhysics',
     'glyphRotation',
     'idleActs', 'idleIntensity', 'scrollFollow',
     'scrollIntensity']);
  assert.ok(cc.interlinks('pet').length >= 2);
});

test('theme sheet renders pet chase mode + sliders; persists', () => {
  const dom = makePage();
  const { window } = dom;
  const document = window.document;
  inject(window, selectorJs);
  window.CasuThemes.mount(document.getElementById('sel'), {
    host: 'dashboard', defaultTheme: 'hub',
    fonts: catalogue.fonts, mode: 'both',
  });
  const sel = document.querySelector(
    'select[data-component-id="pet"][data-setting-key="chaseMode"]');
  assert.ok(sel, 'chase mode select in theme settings');
  assert.equal(sel.value, 'sometimes');
  assert.deepEqual([...sel.options].map((o) => o.value),
    ['off', 'sometimes', 'wander', 'follow']);
  assert.deepEqual([...sel.options].map((o) => o.textContent),
    ['off', 'sometimes', 'always', 'always follow']);
  const slider = document.querySelector(
    'input[type="range"][data-component-id="pet"]' +
    '[data-setting-key="chaseProbability"]');
  assert.ok(slider, 'probability slider in theme settings');
  assert.equal(slider.value, '50');
  let seen = null;
  document.addEventListener('casu:component-setting',
    (e) => { seen = e.detail; });
  sel.value = 'wander';
  sel.dispatchEvent(new window.Event('change'));
  assert.equal(seen.key, 'chaseMode');
  assert.equal(seen.value, 'wander');
  assert.equal(
    window.CasuThemes.getComponentSetting('pet', 'chaseMode'),
    'wander');
  const again = document.querySelector(
    'select[data-component-id="pet"][data-setting-key="chaseMode"]');
  assert.equal(again.value, 'wander');
  const slider2 = document.querySelector(
    'input[type="range"][data-component-id="pet"]' +
    '[data-setting-key="chaseProbability"]');
  slider2.value = '80';
  slider2.dispatchEvent(new window.Event('change'));
  assert.equal(seen.key, 'chaseProbability');
  assert.equal(seen.value, 80);
});

test('theme sheet renders glyph palette/custom/rotation/emission (oz 15:01)', () => {
  const dom = makePage();
  const { window } = dom;
  const document = window.document;
  inject(window, selectorJs);
  window.CasuThemes.mount(document.getElementById('sel'), {
    host: 'dashboard', defaultTheme: 'hub',
    fonts: catalogue.fonts, mode: 'both',
  });
  const pal = document.querySelector(
    'select[data-component-id="pet"][data-setting-key="glyphPalette"]');
  assert.ok(pal, 'glyph palette select in pet settings');
  assert.equal(pal.value, 'theme');
  assert.ok([...pal.options].map((o) => o.value)
    .includes('custom'));
  const custom = document.querySelector(
    'input[type="text"][data-component-id="pet"]' +
    '[data-setting-key="glyphPaletteCustom"]');
  assert.ok(custom, 'custom glyphs text input');
  let seen = null;
  document.addEventListener('casu:component-setting',
    (e) => { seen = e.detail; });
  custom.value = '.:#@';
  custom.dispatchEvent(new window.Event('change'));
  assert.equal(seen.key, 'glyphPaletteCustom');
  assert.equal(seen.value, '.:#@');
  assert.equal(window.CasuThemes.getComponentSetting(
    'pet', 'glyphPaletteCustom'), '.:#@');
  for (const key of ['glyphRotation', 'glyphEmission',
                     'glyphEmissionThreshold']) {
    const slider = document.querySelector(
      'input[type="range"][data-component-id="pet"]' +
      `[data-setting-key="${key}"]`);
    assert.ok(slider, `${key} slider in pet settings`);
  }
  // jet trail density + speed threshold labels/defaults
  // (oz dec 18 15:17, shipped late)
  const thr = document.querySelector(
    'input[type="range"][data-component-id="pet"]' +
    '[data-setting-key="glyphEmissionThreshold"]');
  assert.equal(thr.value, '5');
  assert.equal(thr.min, '0'); assert.equal(thr.max, '20');
  assert.equal(thr.step, '1');
  const sheetText = document.body.textContent;
  assert.ok(sheetText.includes('jet trail density'));
  assert.ok(sheetText.includes('jet trail speed threshold'));
});

test('legacy zoomChase boolean migrates to chaseMode', () => {
  const dom = makePage();
  const { window } = dom;
  const state = encodeURIComponent(JSON.stringify(
    { v: 1, settings: { pet: { zoomChase: false } } }));
  window.document.cookie = 'casu-components=' + state + '; Path=/';
  inject(window, componentsJs);
  assert.equal(window.CasuComponents.getSetting('pet', 'chaseMode'),
    'off');
});

test('legacy chaseMode values migrate (oz dec 18 15:15)', () => {
  for (const [stored, want] of
       [['probability', 'sometimes'], ['always', 'follow']]) {
    const dom = makePage();
    const { window } = dom;
    const state = encodeURIComponent(JSON.stringify(
      { v: 1, settings: { pet: { chaseMode: stored } } }));
    window.document.cookie = 'casu-components=' + state + '; Path=/';
    inject(window, componentsJs);
    assert.equal(
      window.CasuComponents.getSetting('pet', 'chaseMode'), want);
  }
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
  assert.equal(pet.PET_SETTINGS_DEFAULTS.chaseMode, 'sometimes');
  assert.deepEqual(
    [...pet.disabledBehaviors({ chaseMode: 'off' })],
    ['zoom-chase']);
  assert.deepEqual(
    [...pet.disabledBehaviors({ zoomChase: false })],
    ['zoom-chase']); // legacy migration
  assert.deepEqual([...pet.disabledBehaviors({})], []);
  assert.ok(pet.disabledBehaviors({ chaseMode: 'follow' })
    .includes('zoom-chase'));
  const ctx = { trigger: 'idle', clicks: 99, now: 1e12,
    disabled: ['zoom-chase'] };
  for (let seed = 1; seed < 60; seed++) {
    const b = pet.sampleBehavior(ctx, pet.seededRng(seed));
    assert.notEqual(b && b.id, 'zoom-chase');
  }
  assert.equal(pet.component.id, 'pet');
});

test('action probabilities schema matches pet registry (oz 19:14)', () => {
  const m = componentsManifest();
  const petComp = m.components.find((c) => c.id === 'pet');
  const schema = petComp.settings.find(
    (s) => s.key === 'actionWeights');
  assert.equal(schema.type, 'action-weights');
  assert.deepEqual(schema.default, {});
  assert.equal(schema.min, 0);
  assert.equal(schema.max, 300);
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(
    readFileSync(join(ROOT, 'pet.js'), 'utf8'), sandbox);
  const registry = sandbox.CasuPet.BEHAVIORS;
  assert.deepEqual(
    schema.actions.map((a) => [a.id, a.weight]),
    [...registry].map((b) => [b.id, b.weight]),
    'editor actions = registry acts + authored weights, no drift');
  const boom = schema.actions.find((a) => a.id === 'explode-idle');
  assert.equal(boom.weight, 0.25);
});
