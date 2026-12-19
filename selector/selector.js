/* casu themes — the shared theme selector component.
 *
 * one component, every project. placement and gating are the
 * project's business; the selector, the origin-segregated list,
 * and the cross-site cookie contract (CONTRACT.md in
 * ozmos343/themes) are shared. generated from the theme
 * definitions: the catalogue below is injected at generation time
 * (endpoint or vendored build), never hand-maintained.
 *
 * progressive enhancement: if this script fails to load, the theme
 * still applies from the boot snippet + vendored css; only the
 * selector is absent.
 */
(function () {
  'use strict';

  var CATALOGUE = /*__CATALOGUE__*/null;
  // global component registry (oz dec 18 2026 13:49), injected
  // at generation from selector/components.mjs. interlinked
  // components declare settings schema here; the theme sheet
  // renders them (pet toggles) and persists per namespace.
  var COMPONENTS = /*__COMPONENTS__*/null;
  // captured now: document.currentScript is null later (defer,
  // domcontentloaded). the auto-mount below reads its config and
  // css sibling url off this tag.
  var SCRIPT = document.currentScript;
  var CONTRACT_VERSION = 1;
  var COOKIE_NAME = 'casu-theme';
  var LEGACY_KEY = 'muse-dash-prefs';
  var LEGACY_CASU_KEY = 'casuconsulto-theme';

  if (!CATALOGUE || !CATALOGUE.themes) return;

  var byId = {};
  CATALOGUE.themes.forEach(function (t) { byId[t.id] = t; });

  // ---- cookie ----------------------------------------------------

  var cookiePresent = false;
  function readCookie() {
    var prefix = COOKIE_NAME + '=';
    var parts = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (part.indexOf(prefix) === 0) {
        cookiePresent = true;
        try {
          var state = JSON.parse(
            decodeURIComponent(part.slice(prefix.length)));
          if (state && state.v === CONTRACT_VERSION) return state;
          return null; // unknown version: no preference, never overwrite
        } catch (e) {
          return null;
        }
      }
    }
    return null;
  }

  function writeCookie(state) {
    var value = encodeURIComponent(JSON.stringify(state));
    var cookie = COOKIE_NAME + '=' + value +
      '; Domain=.casuconsulto.click; Path=/; Max-Age=31536000' +
      '; SameSite=Lax';
    if (window.location && window.location.protocol === 'https:') {
      cookie += '; Secure';
    }
    document.cookie = cookie;
  }

  function emptyState() {
    return {
      v: CONTRACT_VERSION, theme: null, random: false,
      palettes: {}, font: null, fontLock: false,
    };
  }


  // ---- component settings (registry interlink) -------------------
  // per-component namespace in casu-components cookie, separate
  // from casu-theme. same shape components.js runtime uses;
  // whichever surface writes, live components hear
  // casu:component-setting and apply without reload.
  var SETTINGS_COOKIE = 'casu-components';
  var SETTINGS_LS = 'casu-components-settings';


  // legacy pet migration (oz dec 18 14:22 + 15:15):
  // zoomChase boolean -> off/sometimes; stored probability
  // -> sometimes; stored always (which meant always
  // follow) -> follow. new always-wander value is wander.
  function migrateLegacy(settings) {
    var pet = settings && settings.pet;
    if (pet) {
      if (!('chaseMode' in pet) && 'zoomChase' in pet)
        pet.chaseMode = pet.zoomChase ? 'sometimes' : 'off';
      else if (pet.chaseMode === 'probability')
        pet.chaseMode = 'sometimes';
      else if (pet.chaseMode === 'always')
        pet.chaseMode = 'follow';
    }
    return settings;
  }

  function readComponentSettings() {
    var prefix = SETTINGS_COOKIE + '=';
    var parts = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (part.indexOf(prefix) === 0) {
        try {
          var state = JSON.parse(
            decodeURIComponent(part.slice(prefix.length)));
          if (state && state.v === 1 && state.settings) {
            return migrateLegacy(state.settings);
          }
          return {};
        } catch (e) { return {}; }
      }
    }
    try {
      var raw = window.localStorage &&
        window.localStorage.getItem(SETTINGS_LS);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.v === 1 && parsed.settings) {
          return migrateLegacy(parsed.settings);
        }
      }
    } catch (e) {}
    return {};
  }

  function componentSetting(componentId, schema) {
    var ns = readComponentSettings()[componentId] || {};
    return schema.key in ns ? ns[schema.key] : schema.default;
  }

  function setComponentSetting(componentId, key, value) {
    var all = readComponentSettings();
    all[componentId] = all[componentId] || {};
    all[componentId][key] = value;
    var state = { v: 1, settings: all };
    var cookie = SETTINGS_COOKIE + '=' +
      encodeURIComponent(JSON.stringify(state)) +
      '; Domain=.casuconsulto.click; Path=/; Max-Age=31536000' +
      '; SameSite=Lax';
    if (window.location && window.location.protocol === 'https:') {
      cookie += '; Secure';
    }
    document.cookie = cookie;
    try {
      window.localStorage && window.localStorage.setItem(
        SETTINGS_LS, JSON.stringify(state));
    } catch (e) {}
    document.dispatchEvent(new CustomEvent(
      'casu:component-setting', {
        detail: { component: componentId, key: key, value: value },
      }));
    renderAll();
  }

  // ---- legacy migration ------------------------------------------
  // two shapes exist in the wild. dashboard localStorage:
  // {theme, palette, font, fontOverride, ...layout} — adopt theme
  // fields only; layout is not the contract's business. and the
  // older site-wide toggle key casuconsulto-theme ("light" /
  // "dark", gigglebitch + hub-language properties): light maps to
  // paper, dark to hub. the host's own shape wins (dashboard
  // reads its prefs first, everyone else the toggle key first).
  // both return cookie-shaped state or null, and never throw:
  // legacy storage is untrusted input.

  function readLegacyDash(offered) {
    try {
      var raw = window.localStorage &&
        window.localStorage.getItem(LEGACY_KEY);
      if (!raw) return null;
      var prefs = JSON.parse(raw);
      if (!prefs || typeof prefs !== 'object') return null;
      if (!('theme' in prefs) && !('font' in prefs)) return null;
      var state = emptyState();
      if (prefs.theme === 'random') {
        state.random = true;
        // the boot snippet already rolled one for paint; adopt
        // that roll so the page doesn't switch themes on mount.
        var painted = document.documentElement.dataset.theme;
        state.theme = (painted && offered.indexOf(painted) >= 0)
          ? painted : roll(offered, null);
      } else if (typeof prefs.theme === 'string' && byId[prefs.theme]) {
        state.theme = prefs.theme;
      }
      if (state.theme && typeof prefs.palette === 'string') {
        state.palettes[state.theme] = prefs.palette;
      }
      if (prefs.fontOverride && typeof prefs.font === 'string') {
        state.font = prefs.font;
        state.fontLock = true;
      }
      return (state.theme || state.fontLock) ? state : null;
    } catch (e) {
      return null;
    }
  }

  function readLegacyCasu(offered) {
    try {
      var raw = window.localStorage &&
        window.localStorage.getItem(LEGACY_CASU_KEY);
      var theme = raw === 'light' ? 'paper'
        : raw === 'dark' ? 'hub' : null;
      if (!theme || offered.indexOf(theme) < 0) return null;
      var state = emptyState();
      state.theme = theme;
      return state;
    } catch (e) {
      return null;
    }
  }

  function readLegacy(offered, host) {
    return host === 'dashboard'
      ? (readLegacyDash(offered) || readLegacyCasu(offered))
      : (readLegacyCasu(offered) || readLegacyDash(offered));
  }

  function roll(offered, exclude) {
    var pool = offered.filter(function (id) { return id !== exclude; });
    if (!pool.length) pool = offered.slice();
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ---- store -----------------------------------------------------
  // one store per page; every mount is a view on it (theme sheet +
  // customize sheet stay in sync). config comes from the first
  // mount; mode/readonly/onApply are per-view.

  var store = null;

  function offeredThemes(config) {
    var ids = (config.themes && config.themes.length)
      ? config.themes.filter(function (id) { return byId[id]; })
      : CATALOGUE.themes.map(function (t) { return t.id; });
    return ids;
  }

  function vendoredFonts(config) {
    return (config.fonts && config.fonts.length)
      ? config.fonts : CATALOGUE.fonts;
  }

  // resolve cookie-shaped state to what actually renders here:
  // unknown theme -> project default, unknown palette -> theme
  // default, locked font not vendored -> theme preferred.
  function resolve(state, config) {
    var offered = offeredThemes(config);
    var themeId = (state.theme && offered.indexOf(state.theme) >= 0)
      ? state.theme : config.defaultTheme;
    if (!byId[themeId]) themeId = offered[0];
    var theme = byId[themeId];
    var palette = null;
    if (theme && theme.palettes.length) {
      var wanted = state.palettes && state.palettes[themeId];
      var valid = theme.palettes.some(function (p) {
        return p.id === wanted;
      });
      palette = valid ? wanted : theme.defaultPalette;
    }
    var fonts = vendoredFonts(config);
    var font = null;
    if (state.fontLock && state.font &&
        fonts.indexOf(state.font) >= 0) {
      font = state.font;
    } else if (theme && fonts.indexOf(theme.font) >= 0) {
      font = theme.font;
    }
    return { theme: themeId, palette: palette, font: font };
  }

  // ---- theme-enter trigger (CONTRACT.md "animation slots") ----
  // a theme pick commits immediately (oz dec 18 2026: selecting
  // applies, no save/apply button, closing persists) and plays
  // the picked theme's enter once. palette/font picks commit
  // too but are not enters. stillness themes (enter: null) get
  // no class and no
  // event — paper's neighbours being still is identity, not a
  // missing animation. mount never plays enter: boot owns first
  // paint, and a hidden adoption mount must not replay it.
  var enterTimer = null;
  var enterHandler = null;

  function clearEnter() {
    if (enterTimer) { clearTimeout(enterTimer); enterTimer = null; }
    if (enterHandler && document.body) {
      document.body.removeEventListener('animationend', enterHandler);
    }
    enterHandler = null;
  }

  function playEnter(themeId) {
    var root = document.documentElement;
    // a boot-armed removal must not kill this enter: boot checks
    // its marker before removing (see boot.js).
    delete root.dataset.enterBoot;
    clearEnter();
    var theme = byId[themeId];
    if (!theme || !theme.enter) {
      root.classList.remove('theme-enter');
      return;
    }
    root.classList.remove('theme-enter');
    void root.offsetWidth; // reflow: re-trigger restarts animation
    root.classList.add('theme-enter');
    document.dispatchEvent(new CustomEvent('casu:theme-enter', {
      detail: { theme: themeId },
    }));
    var done = function () {
      clearEnter();
      root.classList.remove('theme-enter');
    };
    enterHandler = function (e) {
      if (e.target === document.body) done();
    };
    if (document.body) {
      document.body.addEventListener('animationend', enterHandler);
    }
    enterTimer = setTimeout(done,
      theme.enter.durationMs + theme.enter.delayMs + 50);
  }

  function applyToDocument(resolved) {
    var root = document.documentElement;
    if (resolved.theme) root.dataset.theme = resolved.theme;
    if (resolved.palette) root.dataset.palette = resolved.palette;
    else delete root.dataset.palette;
    if (resolved.font) root.dataset.font = resolved.font;
    else delete root.dataset.font;
  }

  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function initStore(config) {
    var offered = offeredThemes(config);
    var committed = readCookie();
    if (!committed) {
      var legacy = cookiePresent ? null
        : readLegacy(offered, config.host);
      if (legacy) {
        // adoption: the user's existing explicit pick, transcribed
        // into the contract. the one write that isn't a pick.
        committed = legacy;
        writeCookie(committed);
      } else {
        committed = emptyState();
      }
    }
    store = {
      config: config,
      committed: committed,
      draft: null,
      touched: false,
      views: [],
    };
    resetDraft();
    applyToDocument(resolve(store.committed, config));
    return store;
  }

  function resetDraft() {
    var effective = resolve(store.committed, store.config);
    store.draft = clone(store.committed);
    store.draft.theme = effective.theme;
    // a foreign random roll this project doesn't offer renders as
    // the default here; the draft must not claim random mode (or a
    // claim) for it. the cookie itself stays untouched.
    if (store.draft.random &&
        offeredThemes(store.config)
          .indexOf(store.committed.theme) < 0) {
      store.draft.random = false;
    }
    // draft font: locked font if locked, else null (follow theme /
    // manual pick lives here until theme change).
    store.draft.font = store.committed.fontLock
      ? store.committed.font : null;
    store.touched = false;
  }

  function draftState() {
    // cookie-shaped view of the draft for resolution: manual
    // (unlocked) font pick renders as if locked, but the cookie only
    // stores it when the lock is on (lock semantics).
    var s = clone(store.draft);
    if (!s.fontLock && s.font) {
      s.fontLock = true; // render only; see commit()
    }
    return s;
  }

  // selection IS the commit (oz dec 18 2026): every pick writes
  // the cookie immediately, there is no apply/save button and no
  // cancel/revert — closing the sheet with x just closes, the
  // last pick stands. enter plays once per theme pick (re-picking
  // the current card replays it: that is how you audition it);
  // palette/font picks never enter.
  function commit(forceEnter) {
    var d = store.draft;
    var state = {
      v: CONTRACT_VERSION,
      theme: d.theme,
      random: !!d.random,
      palettes: clone(d.palettes),
      font: d.fontLock ? (d.font || byId[d.theme].font) : null,
      fontLock: !!d.fontLock,
    };
    store.committed = state;
    writeCookie(state);
    var manualFont = !state.fontLock ? d.font : null;
    resetDraft();
    // manual unlocked pick survives locally until theme change
    // (existing model): restore it into the fresh draft. it is
    // never written to the cookie while unlocked.
    if (manualFont) store.draft.font = manualFont;
    var resolved = resolve(draftState(), store.config);
    applyToDocument(resolved);
    if (forceEnter) playEnter(resolved.theme);
    // registry interlink: pet (and any component) reacts live.
    document.dispatchEvent(new CustomEvent('casu:theme-change', {
      detail: { theme: resolved.theme, palette: resolved.palette,
        font: resolved.font, enter: !!forceEnter },
    }));
    renderAll();
    store.views.forEach(function (view) {
      if (view.onApply) view.onApply(clone(state));
    });
  }

  // ---- current ---------------------------------------------------
  // "current" is the committed pick, and every pick commits
  // immediately, so the selected card is always current. there
  // is no previewing state anymore (oz dec 18 2026).
  function committedPick() {
    var effective = resolve(store.committed, store.config);
    var offered = offeredThemes(store.config);
    return {
      theme: effective.theme,
      random: !!store.committed.random &&
        offered.indexOf(store.committed.theme) >= 0,
    };
  }

  function badges(states) {
    if (!states.length) return null;
    var row = el('span', 'casu-card-badges');
    states.forEach(function (state) {
      row.appendChild(el('span',
        'casu-card-check casu-card-' + state, state));
    });
    return row;
  }

  // ---- draft mutations -------------------------------------------

  function pickTheme(id) {
    store.touched = true;
    store.draft.theme = id;
    store.draft.random = false;
    if (!store.draft.fontLock) store.draft.font = null;
    commit(true);
  }

  function pickRandom() {
    store.touched = true;
    var offered = offeredThemes(store.config);
    store.draft.theme = roll(offered,
      store.draft.random ? store.draft.theme : null);
    store.draft.random = true;
    if (!store.draft.fontLock) store.draft.font = null;
    commit(true);
  }

  function shuffle() {
    // reference behavior (dashboard instance): shuffle rolls a
    // concrete pick. it only stays in random mode when random is
    // already on; entering random mode is the Random card's job.
    store.touched = true;
    store.draft.theme = roll(
      offeredThemes(store.config), store.draft.theme);
    if (!store.draft.fontLock) store.draft.font = null;
    commit(true);
  }

  function pickPalette(paletteId) {
    store.touched = true;
    store.draft.palettes[store.draft.theme] = paletteId;
    commit();
  }

  function pickFont(slug) {
    store.touched = true;
    store.draft.font = slug; // null = follow theme
    commit();
  }

  function setFontLock(on) {
    store.touched = true;
    if (on && !store.draft.font) {
      // lock captures the currently effective font.
      store.draft.font = resolve(draftState(), store.config).font ||
        byId[store.draft.theme].font;
    }
    store.draft.fontLock = !!on;
    commit();
  }

  // ---- rendering -------------------------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function originGroups(config) {
    var offered = offeredThemes(config);
    var groups = [];
    var seen = {};
    offered.forEach(function (id) {
      var origin = byId[id].origin;
      if (!seen[origin]) {
        seen[origin] = { origin: origin, themes: [] };
        groups.push(seen[origin]);
      }
      seen[origin].themes.push(byId[id]);
    });
    groups.sort(function (a, b) {
      if (a.origin === config.host) return -1;
      if (b.origin === config.host) return 1;
      return 0; // stable: first-appearance order otherwise
    });
    return groups;
  }

  function matchesFilter(theme, query) {
    if (!query) return true;
    var hay = (theme.id + ' ' + theme.name + ' ' +
      theme.description + ' ' + theme.origin).toLowerCase();
    return hay.indexOf(query) >= 0;
  }

  function themeCard(theme, view) {
    var committed = committedPick();
    var selected = !store.draft.random &&
      store.draft.theme === theme.id;
    var isCurrent = !committed.random &&
      committed.theme === theme.id;
    var states = [];
    if (isCurrent) states.push('current');
    var card = el(view.readonly ? 'div' : 'button',
      'casu-card' + (selected ? ' casu-selected material-selected' : '') +
      (isCurrent ? ' casu-current' : ''));
    if (!view.readonly) card.type = 'button';
    if (view.readonly) card.setAttribute('aria-disabled', 'true');
    card.dataset.themeId = theme.id;
    if (states.length) card.dataset.state = states.join(' ');
    var swatches = el('span', 'casu-swatches');
    ['background', 'surface', 'positive', 'highlight', 'info']
      .forEach(function (token) {
        var sw = el('span', 'casu-swatch');
        sw.style.background = theme.swatches[token];
        swatches.appendChild(sw);
      });
    card.appendChild(swatches);
    var body = el('span', 'casu-card-body');
    body.appendChild(el('span', 'casu-card-name', theme.name.toLowerCase()));
    if (theme.description) {
      body.appendChild(
        el('span', 'casu-card-desc', theme.description));
    }
    body.appendChild(el('span', 'casu-card-meta',
      theme.origin + ' · ' + theme.font +
      (theme.palettes.length
        ? ' · ' + theme.palettes.length + ' palettes' : '')));
    // badges live in the body flow, on their own row under the
    // meta line: as a flex sibling they stole width from the name
    // and description and truncated both (Dec 13, 2026).
    var badgeRow = badges(states);
    if (badgeRow) body.appendChild(badgeRow);
    card.appendChild(body);
    if (!view.readonly) {
      card.addEventListener('click', function () {
        pickTheme(theme.id);
      });
    }
    return card;
  }

  function renderThemes(view, container) {
    var config = store.config;
    if (!view.readonly) {
      var filter = el('input', 'casu-filter');
      filter.type = 'search';
      filter.placeholder = 'filter themes';
      filter.setAttribute('aria-label', 'filter themes');
      // no autocomplete attribute: never "off" (password managers
      // and friends must keep working on the page).
      filter.value = view.filter || '';
      filter.addEventListener('input', function () {
        view.filter = filter.value.toLowerCase();
        renderView(view);
        var again = view.root.querySelector('.casu-filter');
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length,
            again.value.length);
        }
      });
      container.appendChild(filter);

      var randomRow = el('div', 'casu-random-row');
      var committed = committedPick();
      var randomStates = [];
      if (committed.random) randomStates.push('current');
      var randomCard = el('button',
        'casu-card casu-random' +
        (store.draft.random ? ' casu-selected material-selected' : '') +
        (committed.random ? ' casu-current' : ''));
      randomCard.type = 'button';
      if (randomStates.length) {
        randomCard.dataset.state = randomStates.join(' ');
      }
      var randomBody = el('span', 'casu-card-body');
      randomBody.appendChild(
        el('span', 'casu-card-name', 'random'));
      randomBody.appendChild(el('span', 'casu-card-desc',
        store.draft.random
          ? 'rolled: ' + byId[store.draft.theme].name.toLowerCase()
          : 'a different theme, rolled for you'));
      var randomBadges = badges(randomStates);
      if (randomBadges) randomBody.appendChild(randomBadges);
      randomCard.appendChild(randomBody);
      randomCard.addEventListener('click', pickRandom);
      randomRow.appendChild(randomCard);
      var shuffleBtn = el('button', 'casu-shuffle', 'shuffle');
      shuffleBtn.type = 'button';
      shuffleBtn.setAttribute('aria-label', 'shuffle random theme');
      shuffleBtn.addEventListener('click', shuffle);
      randomRow.appendChild(shuffleBtn);
      container.appendChild(randomRow);
    } else if (store.committed.random) {
      container.appendChild(el('p', 'casu-readonly-note',
        'random — currently ' +
        (byId[store.committed.theme]
          ? byId[store.committed.theme].name.toLowerCase()
          : store.committed.theme)));
    }

    originGroups(config).forEach(function (group) {
      var visible = group.themes.filter(function (theme) {
        return matchesFilter(theme, view.filter || '');
      });
      if (!visible.length) return;
      var section = el('section', 'casu-group');
      section.appendChild(
        el('h3', 'casu-group-title', group.origin));
      var grid = el('div', 'casu-grid');
      visible.forEach(function (theme) {
        grid.appendChild(themeCard(theme, view));
      });
      section.appendChild(grid);
      container.appendChild(section);
    });
  }

  function renderCustomize(view, container) {
    var theme = byId[store.draft.theme];
    var resolved = resolve(draftState(), store.config);

    if (theme.palettes.length) {
      var palSection = el('section', 'casu-group');
      palSection.appendChild(el('h3', 'casu-group-title',
        theme.name.toLowerCase() + ' palette'));
      if (view.readonly) {
        var current = theme.palettes.filter(function (p) {
          return p.id === resolved.palette;
        })[0];
        palSection.appendChild(el('p', 'casu-readonly-note',
          current ? current.name.toLowerCase() : resolved.palette));
      } else {
        var grid = el('div', 'casu-grid casu-grid-palettes');
        theme.palettes.forEach(function (palette) {
          var btn = el('button', 'casu-card casu-palette' +
            (resolved.palette === palette.id
              ? ' casu-selected material-selected' : ''),
            palette.name.toLowerCase());
          btn.type = 'button';
          btn.dataset.paletteId = palette.id;
          btn.addEventListener('click', function () {
            pickPalette(palette.id);
          });
          grid.appendChild(btn);
        });
        palSection.appendChild(grid);
      }
      container.appendChild(palSection);
    }

    var fontSection = el('section', 'casu-group');
    fontSection.appendChild(el('h3', 'casu-group-title', 'font'));
    if (view.readonly) {
      fontSection.appendChild(el('p', 'casu-readonly-note',
        (resolved.font || 'project default') +
        (store.committed.fontLock ? ' (locked)' : '')));
    } else {
      var fonts = vendoredFonts(store.config);
      var select = el('select', 'casu-font-select');
      select.setAttribute('aria-label', 'font');
      var follow = el('option', null,
        'follow theme (' + theme.font + ')');
      follow.value = '';
      select.appendChild(follow);
      fonts.forEach(function (slug) {
        var opt = el('option', null, slug);
        opt.value = slug;
        select.appendChild(opt);
      });
      select.value = store.draft.font || '';
      select.addEventListener('change', function () {
        pickFont(select.value || null);
      });
      fontSection.appendChild(select);

      var lockLabel = el('label', 'casu-font-lock');
      var lock = el('input');
      lock.type = 'checkbox';
      lock.checked = !!store.draft.fontLock;
      lock.addEventListener('change', function () {
        setFontLock(lock.checked);
      });
      lockLabel.appendChild(lock);
      lockLabel.appendChild(document.createTextNode(
        ' keep this font across themes'));
      fontSection.appendChild(lockLabel);
    }
    container.appendChild(fontSection);
  }

  // interlinked component settings, schema-driven from the
  // registry manifest (pet chase mode + sliders, oz dec 18).
  // boolean -> checkbox, enum -> select, range -> slider with
  // numeric readout, text -> text input (persist on change),
  // action-weights -> nested expandable pane of per-act
  // probability multiplier sliders + reset (oz dec 18 19:14);
  // unknown types are skipped, never rendered
  // broken. every change persists + applies live via
  // casu:component-setting. readonly shows state, no affordance.
  var componentOpen = {}; /* collapsed by default (oz dec 18
     14:44); open state survives sheet re-renders */
  // action probability editor (oz dec 18 19:14): nested
  // expandable pane inside the component settings, one
  // multiplier slider per registry act. 100% = registry
  // weight as authored, 0 = act disabled. only changed
  // multipliers persist; reset clears back to defaults.
  function renderActionWeights(component, schema, raw, section) {
    var current = (raw && typeof raw === 'object') ? raw : {};
    var openKey = component.id + ':' + schema.key;
    var pane = el('details', 'casu-action-weights');
    pane.dataset.componentId = component.id;
    pane.dataset.settingKey = schema.key;
    if (componentOpen[openKey]) pane.open = true;
    pane.addEventListener('toggle', function () {
      componentOpen[openKey] = pane.open;
    });
    var summary = el('summary', 'casu-action-weights-summary');
    summary.appendChild(el('span',
      'casu-component-setting-label', schema.label));
    var changed = Object.keys(current).length;
    summary.appendChild(el('span', 'casu-component-value',
      changed ? changed + ' changed' : 'defaults'));
    var chev = el('span', 'casu-component-chevron', '▸');
    chev.setAttribute('aria-hidden', 'true');
    summary.appendChild(chev);
    pane.appendChild(summary);
    if (schema.description) {
      pane.appendChild(el('span', 'casu-component-desc',
        schema.description));
    }
    (schema.actions || []).forEach(function (action) {
      var value = action.id in current
        ? Number(current[action.id]) : 100;
      if (!isFinite(value)) value = 100;
      var row = el('label', 'casu-component-range');
      row.appendChild(el('span',
        'casu-component-setting-label', action.label));
      var control = el('input');
      control.type = 'range';
      control.min = schema.min;
      control.max = schema.max;
      control.step = schema.step || 10;
      control.value = value;
      control.dataset.componentId = component.id;
      control.dataset.settingKey = schema.key;
      control.dataset.actionId = action.id;
      control.setAttribute('aria-label',
        action.label + ' probability');
      var readout = el('output', 'casu-component-value',
        String(control.value) + (schema.unit || '%'));
      control.addEventListener('input', function () {
        readout.textContent =
          String(control.value) + (schema.unit || '%');
      });
      control.addEventListener('change', function () {
        var next = {};
        Object.keys(current).forEach(function (id) {
          next[id] = current[id];
        });
        var mult = Number(control.value);
        if (mult === 100) delete next[action.id];
        else next[action.id] = mult;
        setComponentSetting(component.id, schema.key, next);
      });
      row.appendChild(control);
      row.appendChild(readout);
      pane.appendChild(row);
    });
    var reset = el('button', 'casu-action-weights-reset',
      'reset all to defaults');
    reset.type = 'button';
    reset.disabled = !changed;
    reset.addEventListener('click', function () {
      setComponentSetting(component.id, schema.key, {});
    });
    pane.appendChild(reset);
    section.appendChild(pane);
  }
  function renderComponentSettings(view, container) {
    if (!COMPONENTS || !COMPONENTS.components) return;
    COMPONENTS.components.forEach(function (component) {
      var schemas = (component.settings || []).filter(
        function (schema) {
          return ['boolean', 'enum', 'range', 'text',
            'action-weights'].indexOf(schema.type) >= 0;
        });
      if (!schemas.length) return;
      var section = el('details',
        'casu-group casu-component-settings');
      section.dataset.componentId = component.id;
      if (componentOpen[component.id]) section.open = true;
      section.addEventListener('toggle', function () {
        componentOpen[component.id] = section.open;
      });
      var summary = el('summary', 'casu-component-summary');
      /* actual section heading (oz dec 18 14:51): named as
         settings, readable size, not the tiny muted group
         label that blended into the sheet */
      summary.appendChild(el('h3', 'casu-component-title',
        component.name.toLowerCase() + ' settings'));
      var chev = el('span', 'casu-component-chevron', '▸');
      chev.setAttribute('aria-hidden', 'true');
      summary.appendChild(chev);
      section.appendChild(summary);
      schemas.forEach(function (schema) {
        var raw = componentSetting(component.id, schema);
        if (view.readonly) {
          var shown = schema.type === 'boolean'
            ? (raw ? 'on' : 'off')
            : schema.type === 'action-weights'
              ? Object.keys(raw || {}).length +
                ' customized'
              : String(raw) + (schema.unit || '');
          section.appendChild(el('p', 'casu-readonly-note',
            schema.label + ': ' + shown));
          return;
        }
        if (schema.type === 'action-weights') {
          renderActionWeights(component, schema, raw, section);
          return;
        }
        var row, control;
        if (schema.type === 'boolean') {
          row = el('label', 'casu-component-toggle');
          control = el('input');
          control.type = 'checkbox';
          control.checked = !!raw;
          control.addEventListener('change', function () {
            setComponentSetting(component.id, schema.key,
              control.checked);
          });
          row.appendChild(control);
          row.appendChild(el('span',
            'casu-component-setting-label', schema.label));
        } else if (schema.type === 'enum') {
          row = el('label', 'casu-component-enum');
          row.appendChild(el('span',
            'casu-component-setting-label', schema.label));
          control = el('select');
          (schema.options || []).forEach(function (opt) {
            var o = el('option', null, opt.label || opt.value);
            o.value = opt.value;
            control.appendChild(o);
          });
          control.value = raw;
          if (control.value !== raw) control.value = schema.default;
          control.addEventListener('change', function () {
            setComponentSetting(component.id, schema.key,
              control.value);
          });
          row.appendChild(control);
        } else if (schema.type === 'text') {
          row = el('label', 'casu-component-text');
          row.appendChild(el('span',
            'casu-component-setting-label', schema.label));
          control = el('input');
          control.type = 'text';
          control.value = raw == null ? '' : String(raw);
          if (schema.placeholder)
            control.placeholder = schema.placeholder;
          if (schema.maxLength)
            control.maxLength = schema.maxLength;
          control.spellcheck = false;
          // persist on change, not per keystroke: the sheet
          // re-render would eat the caret mid-typing.
          control.addEventListener('change', function () {
            setComponentSetting(component.id, schema.key,
              control.value);
          });
          row.appendChild(control);
        } else { /* range */
          row = el('label', 'casu-component-range');
          row.appendChild(el('span',
            'casu-component-setting-label', schema.label));
          control = el('input');
          control.type = 'range';
          control.min = schema.min;
          control.max = schema.max;
          control.step = schema.step || 1;
          control.value = raw;
          var readout = el('output', 'casu-component-value',
            String(control.value) + (schema.unit || ''));
          // live readout while dragging; persist on change so
          // the sheet re-render doesn't fight the thumb.
          control.addEventListener('input', function () {
            readout.textContent =
              String(control.value) + (schema.unit || '');
          });
          control.addEventListener('change', function () {
            setComponentSetting(component.id, schema.key,
              Number(control.value));
          });
          row.appendChild(control);
          row.appendChild(readout);
        }
        control.dataset.componentId = component.id;
        control.dataset.settingKey = schema.key;
        control.setAttribute('aria-label', schema.label);
        if (schema.description) {
          row.appendChild(el('span', 'casu-component-desc',
            schema.description));
        }
        section.appendChild(row);
      });
      container.appendChild(section);
    });
  }

  function renderView(view) {
    var root = view.root;
    root.innerHTML = '';
    root.classList.add('casu-selector');
    if (view.readonly) root.classList.add('casu-readonly');
    // component settings first (oz dec 18: pet toggles were
    // buried under every theme card + palette + font at the
    // sheet bottom and read as missing).
    renderComponentSettings(view, root);
    if (view.mode === 'themes' || view.mode === 'both') {
      renderThemes(view, root);
    }
    if (view.mode === 'customize' || view.mode === 'both') {
      renderCustomize(view, root);
    }
  }

  function renderAll() {
    if (!store) return;
    store.views.forEach(renderView);
  }

  // ---- public API ------------------------------------------------

  function mount(root, config) {
    config = config || {};
    if (!config.defaultTheme) {
      config.defaultTheme = CATALOGUE.themes[0].id;
    }
    if (!store) initStore(config);
    var view = {
      root: root,
      mode: config.mode || 'both',
      readonly: !!config.readonly,
      onApply: config.onApply || null,
      filter: '',
    };
    store.views.push(view);
    renderView(view);
    return {
      destroy: function () {
        store.views = store.views.filter(function (v) {
          return v !== view;
        });
        root.innerHTML = '';
        // no revert on destroy/close: picks already persisted.
      },
    };
  }

  // ---- universal single-include auto-mount (oz dec 15 2026) ----
  // the whole integration is one tag:
  //   <script src="https://themes.casuconsulto.click/v1/selector.js"
  //     defer data-casu-selector data-host="blog"
  //     data-default-theme="hub" data-fonts="gohu,mononoki"></script>
  // toggle + sheet (theme/palette/font, picks persist immediately) + selector.css
  // injection + legacy adoption, no per-project wrapper to vendor
  // or hand-wire. optional: data-themes subset, data-toggle
  // selector for an existing button (default #themeToggle if the
  // page has one, else a fixed toggle is created), data-gate="pet"
  // + data-pokes (hub easter egg), data-css="none" to opt out of
  // css injection. without data-casu-selector nothing auto-mounts:
  // CasuThemes.mount stays the manual api (dashboard sheets).
  function autoMount() {
    var cfg = (SCRIPT && SCRIPT.dataset) || {};
    if (!('casuSelector' in cfg)) return;
    var opts = {
      host: cfg.host || location.hostname.split('.')[0],
      defaultTheme: cfg.defaultTheme || 'hub',
      mode: 'both',
    };
    if (cfg.fonts) opts.fonts = cfg.fonts.split(',');
    if (cfg.themes) opts.themes = cfg.themes.split(',');

    function injectCss() {
      if (cfg.css === 'none' || !SCRIPT.src) return;
      var links = document.querySelectorAll('link[rel="stylesheet"]');
      for (var i = 0; i < links.length; i++) {
        if (links[i].href.indexOf('selector.css') >= 0) return;
      }
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = SCRIPT.src.replace(/selector\.js(\?.*)?$/,
        'selector.css');
      document.head.appendChild(link);
    }

    var panel = null, mountEl = null, mounted = null, toggle = null;

    function slotMs(elm) {
      var cs = window.getComputedStyle(elm);
      if (!cs || !cs.animationName || cs.animationName === 'none') {
        return 0;
      }
      return ((parseFloat(cs.animationDuration) || 0) +
        (parseFloat(cs.animationDelay) || 0)) * 1000;
    }
    function hookSlot(elm, cls, done) {
      elm.classList.remove('material-open', 'material-close');
      void elm.offsetWidth;
      elm.classList.add(cls);
      var ms = slotMs(elm);
      if (!ms) { elm.classList.remove(cls); if (done) done(); return; }
      var finished = false;
      var finish = function () {
        if (finished) return;
        finished = true;
        elm.removeEventListener('animationend', onEnd);
        elm.classList.remove(cls);
        if (done) done();
      };
      var onEnd = function (e) { if (e.target === elm) finish(); };
      elm.addEventListener('animationend', onEnd);
      setTimeout(finish, ms + 50);
    }

    function ensurePanel() {
      if (panel) return panel;
      panel = el('section', 'casu-theme-panel');
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'theme selector');
      panel.hidden = true;
      var head = el('div', 'casu-theme-head');
      head.appendChild(el('h2', null, 'theme · palette · font'));
      var close = el('button', 'casu-theme-close', '× close');
      close.type = 'button';
      close.addEventListener('click', closePanel);
      head.appendChild(close);
      mountEl = el('div');
      panel.appendChild(head);
      panel.appendChild(mountEl);
      // on <html>, not <body>: fixed chrome inside the animated
      // body jumps during theme-enter (measured on plates dec 13).
      document.documentElement.appendChild(panel);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !panel.hidden) closePanel();
      });
      return panel;
    }

    function openPanel() {
      ensurePanel();
      panel.hidden = false;
      panel.style.pointerEvents = '';
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
      hookSlot(panel, 'material-open');
      if (!mounted) {
        mountEl.innerHTML = '';
        var o = {};
        for (var k in opts) o[k] = opts[k];
        // no onApply close: selecting persists immediately and
        // the sheet stays open until x/escape (oz dec 18 2026).
        mounted = mount(mountEl, o);
      }
    }

    function closePanel() {
      // x/escape just closes: every pick already persisted.
      if (mounted) { mounted.destroy(); mounted = null; }
      if (!panel || panel.hidden) return;
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      panel.style.pointerEvents = 'none';
      hookSlot(panel, 'material-close', function () {
        panel.hidden = true;
        panel.style.pointerEvents = '';
      });
    }

    function init() {
      injectCss();
      toggle = cfg.toggle
        ? document.querySelector(cfg.toggle)
        : document.getElementById('themeToggle');
      if (!toggle) {
        toggle = el('button', 'casu-theme-toggle');
        document.documentElement.appendChild(toggle);
      }
      toggle.type = 'button';
      toggle.textContent = '◐ theme';
      toggle.setAttribute('aria-label', 'open the theme selector');
      toggle.setAttribute('aria-haspopup', 'dialog');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.removeAttribute('aria-pressed');
      toggle.addEventListener('click', openPanel);
      ensurePanel();
      if (cfg.gate === 'pet') {
        toggle.hidden = true;
        var pet = document.querySelector('.casu-pet');
        if (!pet) {
          pet = el('button', 'casu-pet', '◐');
          pet.type = 'button';
          pet.setAttribute('aria-label', 'pet mini-glitch');
          document.documentElement.appendChild(pet);
        }
        var pokes = 0;
        var need = parseInt(cfg.pokes || '7', 10);
        pet.addEventListener('click', function () {
          pokes += 1;
          pet.textContent = pokes % 2 ? '◑' : '◐';
          if (pokes >= need) {
            toggle.hidden = false;
            toggle.focus();
            openPanel();
          }
        });
      }
      // legacy adoption on load (contract one non-pick write):
      // a hidden mount transcribes it, then goes away.
      var tmp = el('div');
      tmp.hidden = true;
      document.body.appendChild(tmp);
      var o = {};
      for (var k in opts) o[k] = opts[k];
      o.mode = 'themes';
      var m = mount(tmp, o);
      m.destroy();
      tmp.remove();
    }

    // defer (the documented include) runs after parse: body
    // exists, init now. a head include without defer waits.
    if (document.body) init();
    else document.addEventListener('DOMContentLoaded', init);
  }
  autoMount();

  window.CasuThemes = {
    version: CONTRACT_VERSION,
    catalogue: CATALOGUE,
    components: COMPONENTS,
    getComponentSetting: function (componentId, key) {
      var c = COMPONENTS && COMPONENTS.components.filter(
        function (x) { return x.id === componentId; })[0];
      var schema = c && (c.settings || []).filter(
        function (x) { return x.key === key; })[0];
      return schema ? componentSetting(componentId, schema)
        : undefined;
    },
    setComponentSetting: setComponentSetting,
    mount: mount,
    // test hook, not public api: lets the contract suite assert
    // store state without scraping the dom for everything.
    _store: function () { return store; },
    _reset: function () { store = null; },
  };
})();
