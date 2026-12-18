/* casu components — global component registry runtime (oz dec 18
 * 2026 13:49). one tag:
 *   <script src="https://themes.casuconsulto.click/v1/components.js" defer></script>
 * exposes window.CasuComponents: registry manifest (injected at
 * generation, selector/components.mjs is source of truth),
 * register/get/list for runtime components, and per-component
 * settings persisted in the casu-components cookie
 * {v:1, settings:{<componentId>:{<key>:value}}} on
 * .casuconsulto.click, localStorage mirror as fallback.
 * setSetting dispatches casu:component-setting on document so
 * live components (pet) apply toggles without reload.
 * interlinks are data in the manifest; the live ones ride
 * events: casu:theme-change, casu:component-setting. */
(function () {
  'use strict';
  var MANIFEST = /*__COMPONENTS__*/null;
  if (!MANIFEST || !MANIFEST.components) return;
  var COOKIE = MANIFEST.settingsCookie || 'casu-components';
  var LS_KEY = 'casu-components-settings';

  var registry = {};
  MANIFEST.components.forEach(function (c) { registry[c.id] = c; });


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

  function readSettings() {
    var prefix = COOKIE + '=';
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
          return {}; // unknown version: defaults, never overwrite blind
        } catch (e) { return {}; }
      }
    }
    try {
      var raw = window.localStorage &&
        window.localStorage.getItem(LS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.v === 1 && parsed.settings) {
          return migrateLegacy(parsed.settings);
        }
      }
    } catch (e) {}
    return {};
  }

  function writeSettings(settings) {
    var state = { v: 1, settings: settings };
    var value = encodeURIComponent(JSON.stringify(state));
    var cookie = COOKIE + '=' + value +
      '; Domain=.casuconsulto.click; Path=/; Max-Age=31536000' +
      '; SameSite=Lax';
    if (window.location && window.location.protocol === 'https:') {
      cookie += '; Secure';
    }
    document.cookie = cookie;
    try {
      window.localStorage &&
        window.localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function schemaDefault(componentId, key) {
    var c = registry[componentId];
    if (!c) return undefined;
    var found = (c.settings || []).filter(function (s) {
      return s.key === key;
    })[0];
    return found ? found.default : undefined;
  }

  function getSetting(componentId, key) {
    var all = readSettings();
    var ns = all[componentId] || {};
    return key in ns ? ns[key] : schemaDefault(componentId, key);
  }

  function setSetting(componentId, key, value) {
    var all = readSettings();
    all[componentId] = all[componentId] || {};
    all[componentId][key] = value;
    writeSettings(all);
    document.dispatchEvent(new CustomEvent(
      'casu:component-setting', {
        detail: { component: componentId, key: key, value: value },
      }));
    return value;
  }

  window.CasuComponents = {
    version: MANIFEST.v,
    manifest: MANIFEST,
    list: function () {
      return Object.keys(registry).map(function (id) {
        return registry[id];
      });
    },
    get: function (id) { return registry[id] || null; },
    register: function (component) {
      if (!component || !component.id) return null;
      registry[component.id] = component;
      document.dispatchEvent(new CustomEvent(
        'casu:component-registered', {
          detail: { component: component.id },
        }));
      return component;
    },
    interlinks: function (id) {
      var c = registry[id];
      return c ? (c.interlinks || []) : [];
    },
    getSetting: getSetting,
    setSetting: setSetting,
    settings: function (componentId) {
      var c = registry[componentId];
      var out = {};
      (c && c.settings || []).forEach(function (s) {
        out[s.key] = getSetting(componentId, s.key);
      });
      return out;
    },
  };
})();
