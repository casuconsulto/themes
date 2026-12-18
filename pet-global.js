/* casu pet — global mount (oz dec 18 2026 13:39): accessible
   site-wide anywhere via one tag:
     <script src="https://themes.casuconsulto.click/v1/pet.js" defer></script>
     <script src="https://themes.casuconsulto.click/v1/pet-global.js" defer
             data-pet-page="blog"></script>
   mounts a small corner pet (bottom-left, pointer-events on
   the canvas only, never blocks page). options on the script
   tag: data-pet-page (per-page behaviours), data-pet-battery
   (opt-in state), data-pet-egg="trackist" (easter egg only:
   hidden until the konami-ish sequence ↑↑↓↓ or 7 clicks on
   [data-pet-egg-trigger]; remembered per browser),
   data-pet-builder (gigglebitch/kinesys builder-mode face:
   pet enters builder state + caption when host sets
   document.documentElement.dataset.builderMode="on").
   site guide: future lane — guide hooks exist in pet.js
   (setState/caption), no assistant faked here. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var script = document.currentScript;
  var page = script && script.dataset.petPage;
  var egg = script && script.dataset.petEgg;
  var builder = script && script.dataset.petBuilder !== undefined;
  function eggUnlocked() {
    try { return localStorage.getItem('tacitus-pet-egg-' + egg) === '1'; }
    catch (e) { return false; }
  }
  function mountCorner() {
    if (!window.CasuPet || document.querySelector('[data-casu-pet-global]')) return;
    var c = document.createElement('canvas');
    c.width = 264; c.height = 264;
    c.setAttribute('data-casu-pet', '');
    c.setAttribute('data-casu-pet-global', '');
    if (page) c.dataset.petPage = page;
    if (script && script.dataset.petBattery !== undefined)
      c.dataset.petBattery = script.dataset.petBattery || '';
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'tacitus, the pet. click to poke.');
    c.tabIndex = 0;
    c.style.cssText = 'position:fixed;left:10px;bottom:10px;' +
      'width:88px;height:88px;z-index:9998;border-radius:14px;' +
      'opacity:.94';
    var cap = document.createElement('div');
    cap.setAttribute('data-pet-caption', '');
    cap.style.cssText = 'position:fixed;left:10px;bottom:102px;' +
      'z-index:9998;pointer-events:none;font:12px ui-monospace,monospace;' +
      'max-width:220px';
    document.body.appendChild(cap);
    document.body.appendChild(c);
    var api = window.CasuPet.mount(c, { cols: 36, page: page,
      captionEl: cap });
    window.CasuPetGlobal = api;
    if (builder && api) {
      var syncBuilder = function () {
        var on = document.documentElement.dataset.builderMode === 'on';
        api.setState(on ? 'builder' : 'idle',
          on ? 'builder mode. i watch, you build.' : '');
        if (on) api.doBehavior('builder-think');
      };
      if (window.MutationObserver) new MutationObserver(syncBuilder)
        .observe(document.documentElement,
          { attributes: true, attributeFilter: ['data-builder-mode'] });
      syncBuilder();
    }
    return api;
  }
  function boot() {
    if (egg && !eggUnlocked()) {
      /* easter egg gate (trackist): ↑↑↓↓ or 7 trigger clicks */
      var seq = [], clicks = 0;
      var unlock = function () {
        try { localStorage.setItem('tacitus-pet-egg-' + egg, '1'); } catch (e) {}
        mountCorner();
      };
      document.addEventListener('keydown', function (ev) {
        seq.push(ev.key); seq = seq.slice(-4);
        if (seq.join(',') === 'ArrowUp,ArrowUp,ArrowDown,ArrowDown') unlock();
      });
      document.addEventListener('click', function (ev) {
        if (ev.target.closest && ev.target.closest('[data-pet-egg-trigger]')) {
          if (++clicks >= 7) unlock();
        }
      }, true);
      return;
    }
    mountCorner();
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
