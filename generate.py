#!/usr/bin/env python3
"""themes — validate theme definitions and generate vendored css.

a theme is a reskin (a visual language), not a recolor; a palette is
a color scheme inside a theme; font follows theme. definitions live
in themes/<id>.json against the token schema in schema.md. projects
vendor the generated css at build time (no hotlinking, no runtime
dependency), the same way they self-host fonts.

usage:
    python3 generate.py themes/playa.json --out assets/themes-playa.css
    python3 generate.py themes/playa.json --adapter player \\
        --out assets/themes-playa.css
    python3 generate.py themes/playa.json --check   # validate only

canonical output: every resolved token as a --theme-* custom
property under :root[data-theme="<id>"], one rule per palette, the
universal structural rules the tokens imply (selection, focus,
heading case/spacing), then any escape-hatch css verbatim.

adapter output (--adapter <name>, adapters/<name>.json): the
project's own variable names instead of --theme-*, in the adapter's
declared order, so a project can vendor a theme without renaming its
stylesheet. adapters map colors only; structure remains the
project's language layer until that project migrates it.

validation is strict on purpose: unknown keys are rejected, because
a typo'd token that silently does nothing is how recolorings happen.
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

# --- the schema, as data -------------------------------------------------
# schema.md is the human reference; this is the same schema in the
# form the validator and generator consume. keep them in step.

COLOR_TOKENS = [
    "background", "surface", "surfaceRaised", "separator", "border",
    "borderStrong", "dim", "text", "muted", "positive", "warning",
    "highlight", "info", "danger", "tint", "tintActive",
    "onPositive", "onInfo", "onHighlight",
]

# structure defaults: the neutral middle (playa-shaped). a theme
# states only what makes it itself.
STRUCTURE_DEFAULTS = {
    "radius": {"card": "8px", "control": "8px", "sheet": "14px"},
    "border": {"width": "1px", "style": "solid", "emphasisWidth": "1px"},
    "shadow": {"style": "soft", "value": "0 8px 28px rgba(0,0,0,.65)"},
    "overlay": {"kind": "none", "intensity": 0.2},
    "background": {"kind": "flat"},
    "typography": {
        "headingCase": "none", "headingLetterSpacing": "0",
        "buttonCase": "none", "buttonLetterSpacing": "0",
        "headingShadow": "none", "lineHeight": 1.5,
    },
    "markers": {"section": "", "groupClosed": "", "groupOpen": "",
                "cursor": "none"},
    "selection": {"background": "default", "color": "default"},
    "focus": {"outlineWidth": "2px", "outlineColor": "info",
              "outlineOffset": "2px"},
    "density": {"scale": "normal", "rowPaddingY": "12px"},
    "chrome": {"topbar": "plain", "card": "plain", "cardBlur": "0"},
}

ENUMS = {
    "scheme": ["dark", "light", "auto"],
    "structure.border.style": ["solid", "double", "dashed"],
    "structure.shadow.style": ["none", "hard", "soft", "glow", "inset"],
    "structure.overlay.kind": ["none", "scanlines", "halftone",
                               "halftone-scanlines", "grid-floor", "frame"],
    "structure.background.kind": ["flat", "halftone", "gradient"],
    "structure.typography.headingCase": ["none", "uppercase", "lowercase"],
    "structure.typography.buttonCase": ["none", "uppercase", "lowercase"],
    "structure.typography.headingShadow": ["none", "chroma", "glow"],
    "structure.markers.cursor": ["none", "block-blink"],
    "structure.density.scale": ["compact", "normal", "roomy"],
    "structure.chrome.topbar": ["plain", "pane", "boxed", "titlebar-dots"],
    "structure.chrome.card": ["plain", "accent-edge", "glass",
                              "boxed-sections"],
}

TOP_KEYS = {"id", "name", "description", "scheme", "font", "colors",
            "structure", "palettes", "defaultPalette", "escapeHatch"}

SLUG = re.compile(r"^[a-z0-9][a-z0-9-]*$")
COLOR = re.compile(
    r"^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|color-mix\(.+\)|"
    r"var\(--[a-z0-9-]+\)|transparent)$")
LENGTH = re.compile(r"^-?(\d+(\.\d+)?|\.\d+)(px|em|rem|%|vh|vw)?$")


class ThemeError(Exception):
    """a theme definition that does not validate."""


def _check_color(value, where):
    if not isinstance(value, str) or not COLOR.match(value.strip()):
        raise ThemeError(f"{where}: not a css color: {value!r}")


def _check_colors(colors, where, required):
    if not isinstance(colors, dict):
        raise ThemeError(f"{where}: colors must be an object")
    unknown = set(colors) - set(COLOR_TOKENS)
    if unknown:
        raise ThemeError(f"{where}: unknown color tokens {sorted(unknown)}")
    if required:
        missing = [t for t in COLOR_TOKENS if t not in colors]
        if missing:
            raise ThemeError(f"{where}: missing color tokens {missing}")
    for token, value in colors.items():
        _check_color(value, f"{where}.{token}")


def _check_structure(structure):
    if structure is None:
        return
    if not isinstance(structure, dict):
        raise ThemeError("structure: must be an object")
    unknown = set(structure) - set(STRUCTURE_DEFAULTS)
    if unknown:
        raise ThemeError(f"structure: unknown groups {sorted(unknown)}")
    for group, values in structure.items():
        if not isinstance(values, dict):
            raise ThemeError(f"structure.{group}: must be an object")
        unknown = set(values) - set(STRUCTURE_DEFAULTS[group])
        if unknown:
            raise ThemeError(
                f"structure.{group}: unknown tokens {sorted(unknown)}")
        for token, value in values.items():
            path = f"structure.{group}.{token}"
            if path in ENUMS:
                if value not in ENUMS[path]:
                    raise ThemeError(
                        f"{path}: {value!r} not in {ENUMS[path]}")
            elif token in ("intensity", "lineHeight"):
                if not isinstance(value, (int, float)):
                    raise ThemeError(f"{path}: must be a number")
                if token == "intensity" and not 0 <= value <= 1:
                    raise ThemeError(f"{path}: intensity must be 0-1")
            elif group == "markers":
                if not isinstance(value, str):
                    raise ThemeError(f"{path}: must be a string")
            elif group in ("selection",) or token == "outlineColor":
                if value != "default" and value not in COLOR_TOKENS:
                    raise ThemeError(
                        f"{path}: must be a color token name or "
                        f"'default', got {value!r}")
            elif token == "value":  # shadow.value: free-form css
                if not isinstance(value, str) or not value.strip():
                    raise ThemeError(f"{path}: must be a css shadow")
            else:  # lengths
                if not isinstance(value, str) or not LENGTH.match(value):
                    raise ThemeError(f"{path}: not a css length: {value!r}")


def validate(theme):
    """validate a parsed theme definition; raise ThemeError if bad.

    strict on purpose: unknown keys anywhere are rejected, all 19
    color tokens are required in `colors`, palette ids are unique
    slugs, enums hold only their declared values.
    """
    if not isinstance(theme, dict):
        raise ThemeError("theme definition must be a json object")
    unknown = set(theme) - TOP_KEYS
    if unknown:
        raise ThemeError(f"unknown top-level keys {sorted(unknown)}")
    for key in ("id", "name", "font", "colors"):
        if key not in theme:
            raise ThemeError(f"missing required field {key!r}")
    if not isinstance(theme["id"], str) or not SLUG.match(theme["id"]):
        raise ThemeError(f"id: not a slug: {theme['id']!r}")
    if not isinstance(theme["name"], str) or not theme["name"].strip():
        raise ThemeError("name: must be a non-empty string")
    if theme.get("scheme", "dark") not in ENUMS["scheme"]:
        raise ThemeError(f"scheme: not in {ENUMS['scheme']}")
    font = theme["font"]
    if not isinstance(font, dict) or set(font) - {"preferred"}:
        raise ThemeError("font: object with only 'preferred'")
    if not SLUG.match(str(font.get("preferred", ""))):
        raise ThemeError("font.preferred: must be a font slug")
    _check_colors(theme["colors"], "colors", required=True)
    _check_structure(theme.get("structure"))
    palettes = theme.get("palettes", [])
    if not isinstance(palettes, list):
        raise ThemeError("palettes: must be an array")
    seen = set()
    for i, palette in enumerate(palettes):
        where = f"palettes[{i}]"
        if not isinstance(palette, dict):
            raise ThemeError(f"{where}: must be an object")
        unknown = set(palette) - {"id", "name", "colors"}
        if unknown:
            raise ThemeError(f"{where}: unknown keys {sorted(unknown)}")
        pid = palette.get("id", "")
        if not SLUG.match(str(pid)):
            raise ThemeError(f"{where}.id: not a slug: {pid!r}")
        if pid in seen:
            raise ThemeError(f"{where}.id: duplicate palette id {pid!r}")
        seen.add(pid)
        if not str(palette.get("name", "")).strip():
            raise ThemeError(f"{where}.name: must be non-empty")
        _check_colors(palette.get("colors", {}), where, required=False)
    default = theme.get("defaultPalette")
    if default is not None and default not in seen:
        raise ThemeError(f"defaultPalette {default!r} is not a palette id")
    hatch = theme.get("escapeHatch")
    if hatch is not None:
        if not isinstance(hatch, dict) or set(hatch) - {"reason", "css"}:
            raise ThemeError("escapeHatch: object with reason + css")
        if not str(hatch.get("reason", "")).strip():
            raise ThemeError("escapeHatch.reason: required — say why no "
                             "token covers this")
        if not str(hatch.get("css", "")).strip():
            raise ThemeError("escapeHatch.css: must be non-empty")
    return theme


def resolved_structure(theme):
    """structure tokens with defaults filled in (deep, two levels)."""
    out = {}
    given = theme.get("structure") or {}
    for group, defaults in STRUCTURE_DEFAULTS.items():
        out[group] = dict(defaults)
        out[group].update(given.get(group) or {})
    return out


def resolved_colors(theme, palette=None):
    """colors for the bare rule (default palette) or one palette."""
    colors = dict(theme["colors"])
    if palette is None:
        palettes = theme.get("palettes") or []
        default = theme.get("defaultPalette")
        for p in palettes:
            if p["id"] == default:
                colors.update(p.get("colors") or {})
                break
    else:
        colors.update(palette.get("colors") or {})
    return colors


def _kebab(name):
    return re.sub(r"(?<!^)(?=[A-Z])", "-", name).lower()


def _header(theme, adapter):
    cmd = f"python3 generate.py themes/{theme['id']}.json"
    if adapter:
        cmd += f" --adapter {adapter}"
    return [
        f"/* {theme['id']} theme — generated from ozmos343/themes",
        f"   (themes/{theme['id']}.json). regenerate, don't hand-edit:",
        f"   {cmd} --out <this file>",
        "   model: theme = reskin, palette = color scheme inside a",
        f"   theme, font follows theme (preferred: "
        f"{theme['font']['preferred']}). */",
        "",
    ]


def generate(theme, adapter=None):
    """generate vendored css for a validated theme definition.

    canonical (adapter=None): --theme-* vars + universal structural
    rules. with an adapter mapping (dict of canonical token -> css
    var name, plus optional "_order"): the project's variable names
    in the adapter's order, colors only.
    """
    validate(theme)
    tid = theme["id"]
    lines = _header(theme, adapter.get("_name") if adapter else None)
    palettes = theme.get("palettes") or []

    def color_rule(selector, colors, comment):
        lines.append(f"/* {comment} */")
        lines.append(f"{selector} {{")
        if adapter:
            order = adapter.get("_order") or COLOR_TOKENS
            for token in order:
                if token in adapter:
                    lines.append(f"  {adapter[token]}: {colors[token]};")
        else:
            for token in COLOR_TOKENS:
                lines.append(f"  --theme-{_kebab(token)}: {colors[token]};")
        lines.append("}")
        lines.append("")

    desc = theme.get("description") or theme["name"]
    color_rule(f':root[data-theme="{tid}"]', resolved_colors(theme),
               f"{tid}: {desc}")
    for palette in palettes:
        color_rule(
            f':root[data-theme="{tid}"][data-palette="{palette["id"]}"]',
            resolved_colors(theme, palette),
            f"{tid} / {palette['name']}")

    if not adapter:
        # structure tokens as vars, then the universal rules.
        structure = resolved_structure(theme)
        lines.append(f"/* {tid} structure tokens (the reskin layer; "
                     "projects map these onto their components) */")
        lines.append(f':root[data-theme="{tid}"] {{')
        if theme.get("scheme", "dark") != "auto":
            lines.append(f"  color-scheme: {theme.get('scheme', 'dark')};")
        for group in STRUCTURE_DEFAULTS:
            for token, value in structure[group].items():
                if group == "markers" and token != "cursor":
                    value = json.dumps(value)  # content strings
                lines.append(
                    f"  --theme-{group}-{_kebab(token)}: {value};")
        lines.append("}")
        lines.append("")
        sel = structure["selection"]
        if sel["background"] != "default" or sel["color"] != "default":
            decls = []
            if sel["background"] != "default":
                decls.append(
                    f"background: var(--theme-{_kebab(sel['background'])})")
            if sel["color"] != "default":
                decls.append(f"color: var(--theme-{_kebab(sel['color'])})")
            lines.append(f':root[data-theme="{tid}"] ::selection'
                         f"{{{';'.join(decls)}}}")
        focus = structure["focus"]
        lines.append(
            f':root[data-theme="{tid}"] :focus-visible{{outline:'
            f"{focus['outlineWidth']} solid "
            f"var(--theme-{_kebab(focus['outlineColor'])});"
            f"outline-offset:{focus['outlineOffset']}}}")
        typo = structure["typography"]
        if typo["headingCase"] != "none" or \
                typo["headingLetterSpacing"] != "0":
            decls = []
            if typo["headingCase"] != "none":
                decls.append(f"text-transform:{typo['headingCase']}")
            if typo["headingLetterSpacing"] != "0":
                decls.append(
                    f"letter-spacing:{typo['headingLetterSpacing']}")
            lines.append(f':root[data-theme="{tid}"] h1,'
                         f':root[data-theme="{tid}"] h2'
                         f"{{{';'.join(decls)}}}")
        if typo["buttonCase"] != "none" or \
                typo["buttonLetterSpacing"] != "0":
            decls = []
            if typo["buttonCase"] != "none":
                decls.append(f"text-transform:{typo['buttonCase']}")
            if typo["buttonLetterSpacing"] != "0":
                decls.append(
                    f"letter-spacing:{typo['buttonLetterSpacing']}")
            lines.append(f':root[data-theme="{tid}"] button'
                         f"{{{';'.join(decls)}}}")
        lines.append("")

    hatch = theme.get("escapeHatch")
    if hatch:
        lines.append(f"/* escape hatch: {hatch['reason']} */")
        lines.append(hatch["css"].rstrip())
        lines.append("")
    return "\n".join(lines)


def load_adapter(name):
    """load adapters/<name>.json (canonical token -> project var)."""
    path = os.path.join(HERE, "adapters", f"{name}.json")
    with open(path) as f:
        adapter = json.load(f)
    adapter["_name"] = name
    unknown = set(adapter) - set(COLOR_TOKENS) - {"_order", "_name",
                                                  "_comment"}
    if unknown:
        raise ThemeError(f"adapter {name}: unknown tokens {sorted(unknown)}")
    return adapter


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("definition", help="themes/<id>.json")
    parser.add_argument("--adapter", help="adapter name (adapters/<name>.json)")
    parser.add_argument("--out", help="write css here (default: stdout)")
    parser.add_argument("--check", action="store_true",
                        help="validate only, generate nothing")
    args = parser.parse_args(argv)
    with open(args.definition) as f:
        theme = json.load(f)
    try:
        validate(theme)
        if args.check:
            print(f"{theme['id']}: valid")
            return 0
        adapter = load_adapter(args.adapter) if args.adapter else None
        css = generate(theme, adapter)
    except ThemeError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    if args.out:
        with open(args.out, "w") as f:
            f.write(css)
        print(f"wrote {args.out}")
    else:
        sys.stdout.write(css)
    return 0


if __name__ == "__main__":
    sys.exit(main())
