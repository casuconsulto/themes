#!/usr/bin/env python3
"""shared subset fonts for every casuconsulto property (oz, dec 16
2026: "fix fonts everywhere"; generalizes the blog fix, blog repo
tools/subset-fonts.py a611cdb..f2aa97b, dec 15).

root cause, same everywhere: every vendored face is an
unsubsetted nerd font, ~1.0-1.25mb / ~11-12k glyphs (mostly
private-use icons no page renders), declared font-display:swap
with no preload, discovered only after the vendored theme css
downloads. text paints in ui-monospace (~0.60em advance), then
re-wraps wholesale when the real face lands.

fix, canonical here so properties stop re-deriving it: a
latin+symbols subset per face (5-42kb), declared in fonts.css
under a "<family> Subset" name with a unicode-range, first in
every data-font stack. glyphs outside the range fall through to
the full vendored face (still vendored, downloads only if a page
actually sets such a glyph), then a metric-matched local
fallback (size-adjust/ascent/descent overrides, so a slow swap
does not re-wrap), then ui-monospace. gohu is already 20kb and
symbols is fallback-only, so neither gets a subset; system has
no file.

where things live: full faces stay per-project (CONTRACT.md) and
their source set is gigglebitch's (vercel-apps/gigglebitch/
assets/fonts, provenance in its FONTS.md; sync-themes.py copies
them to hub-language adopters). this repo is canonical for the
derived artifacts properties vendor alongside the full faces:

  fonts/*-subset.woff2        the 17 subset faces
  fonts/fonts.css             @font-face (subset+full+fallback)
                              + data-font stacks; url prefix
                              ../../fonts/ = the vendored layout
                              (assets/shared/css/ -> assets/fonts/)
  fonts/manifest.json         slug/family/files/sizes/sha256/
                              fallback metrics, machine-readable
  fonts/font-preload-snippet.txt
                              inline-after-boot preload of the
                              cookie-resolved slug's subset

usage:
  python3 tools/subset-fonts.py [--src DIR]
      regenerate subsets + fonts.css + manifest + snippet from
      the full-face source set (default: gigglebitch's, the same
      cross-checkout convention as shared/build-themes-hub.py).
      needs fonttools + brotli (vm has both).
  python3 tools/subset-fonts.py --check
      no fonttools needed: verify committed fonts/ artifacts
      agree with each other and with the catalogue's preferred
      font slugs (themes/*.json). ci runs this.
  python3 tools/subset-fonts.py --print-css [--url-prefix P]
          [--stack-var --font-mono] [--selector-prefix S]
      print a fonts.css variant for a property whose layout
      differs (blog: --url-prefix fonts/ --selector-prefix
      ':root[data-theme]'), generated from manifest.json.
  python3 tools/subset-fonts.py --print-preload
          [--preload-base /assets/fonts/] [--preload-extra FILE]
      print the preload snippet variant (extra = a face the
      property always sets, e.g. blog headings bigblueterm).
"""

import argparse
import hashlib
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS_DIR = os.path.join(ROOT, "fonts")
DEFAULT_SRC = os.path.expanduser(
    "~/workspace/vercel-apps/gigglebitch/assets/fonts")
DEFAULT_URL_PREFIX = "../../fonts/"
DEFAULT_PRELOAD_BASE = "/assets/fonts/"

# slug -> (family, [(weight, full file), ...], subset?); order
# matches the font section build-themes-hub.py used to hand-carry
# in its TAIL, so adopting fonts.css there is a section swap.
FACES = [
    ("gohu", "GohuFont",
     [(400, "gohufont-uni-14.woff2")], False),
    ("bigblueterm", "BigBlueTerm437 Nerd Font Mono",
     [(400, "bigblueterm-regular.woff2")], True),
    ("shuretechmono", "ShureTechMono Nerd Font Mono",
     [(400, "shuretechmono-regular.woff2")], True),
    ("proggyclean", "ProggyClean Nerd Font Mono",
     [(400, "proggyclean-regular.woff2")], True),
    ("3270", "3270 Nerd Font Mono",
     [(400, "3270-regular.woff2")], True),
    ("lekton", "Lekton Nerd Font Mono",
     [(400, "lekton-regular.woff2"),
      (700, "lekton-bold.woff2")], True),
    ("daddytimemono", "DaddyTimeMono Nerd Font Mono",
     [(400, "daddytimemono-regular.woff2")], True),
    ("hack", "Hack Nerd Font Mono",
     [(400, "hack-regular.woff2"),
      (700, "hack-bold.woff2")], True),
    ("fantasquesansm", "FantasqueSansM Nerd Font Mono",
     [(400, "fantasquesansm-regular.woff2"),
      (700, "fantasquesansm-bold.woff2")], True),
    ("mononoki", "Mononoki Nerd Font Mono",
     [(400, "mononoki-regular.woff2"),
      (700, "mononoki-bold.woff2")], True),
    ("heavydata", "HeavyData Nerd Font",
     [(400, "heavydata-regular.woff2")], True),
    ("departuremono", "DepartureMono Nerd Font Mono",
     [(400, "departuremono-regular.woff2")], True),
    ("monoid", "Monoid Nerd Font Mono",
     [(400, "monoid-regular.woff2"),
      (700, "monoid-bold.woff2")], True),
]
SYMBOLS = ("Symbols Nerd Font Mono", "symbols-regular.woff2")

# superset faces (dec 16 2026, fonts-everywhere batch 3): the
# flagship properties (dashboard/hardchats/player/trackist) offer
# 21 fonts, 7 beyond the catalogue's 14. their subsets are
# canonical here too, under manifest "extraFaces"; the default
# fonts.css stays catalogue-only (check() pins slugs to the
# catalogue), superset properties render with --include-extra.
# full faces for these live in the superset properties, not
# gigglebitch: --extra-src defaults to dashboard's font dir.
EXTRA_FACES = [
    ("profont", "ProFontWindows Nerd Font Mono",
     [(400, "profont-regular.woff2")], True),
    ("hurmit", "Hurmit Nerd Font Mono",
     [(400, "hurmit-regular.woff2"),
      (700, "hurmit-bold.woff2")], True),
    ("monofur", "Monofur Nerd Font Mono",
     [(400, "monofur-regular.woff2"),
      (700, "monofur-bold.woff2")], True),
    ("mplus", "M+CodeLat60 Nerd Font Mono",
     [(400, "mplus-regular.woff2"),
      (700, "mplus-bold.woff2")], True),
    ("iosevkatermslab", "IosevkaTermSlab Nerd Font Mono",
     [(400, "iosevkatermslab-regular.woff2"),
      (700, "iosevkatermslab-bold.woff2")], True),
    ("opendyslexic", "OpenDyslexicM Nerd Font Mono",
     [(400, "opendyslexic-regular.woff2"),
      (700, "opendyslexic-bold.woff2")], True),
    ("terminess", "Terminess Nerd Font Mono",
     [(400, "terminess-regular.woff2"),
      (700, "terminess-bold.woff2")], True),
]
DEFAULT_EXTRA_SRC = os.path.expanduser(
    "~/workspace/vercel-apps/dashboard/assets/fonts")

# latin, latin-ext, combining marks, ipa-ish, punctuation,
# currency, letterlike, arrows, math, tech, enclosed, box/block/
# geometric, misc symbols + dingbats, cjk punctuation, variation
# selectors, fullwidth. everything a page plausibly sets; the
# rest (nerd-font private use, other scripts) falls through to
# the full face. identical to the blog's ranges (dec 15) — one
# coverage decision, shared.
RANGES = [  # contiguous runs merged, same coverage
    (0x0000, 0x036F), (0x1E00, 0x1EFF), (0x2000, 0x20BF),
    (0x2100, 0x214F), (0x2190, 0x23FF), (0x2460, 0x27BF),
    (0x2B00, 0x2BFF), (0x3000, 0x303F), (0xFE00, 0xFE0F),
    (0xFE20, 0xFE2F), (0xFF00, 0xFFEF),
]
UNICODE_RANGE = ",".join(
    f"U+{a:04X}-{b:04X}" for a, b in RANGES)

# advance of the ui-monospace fallbacks this is tuned against
# (sf mono / menlo / liberation mono / dejavu sans mono all sit
# at ~0.60em; consolas is narrower, ~0.55em, so windows gets a
# closer-but-not-exact match — still far better than unadjusted).
FALLBACK_ADVANCE = 0.60
FALLBACK_LOCALS = ('local("SF Mono"),local("Menlo"),'
                   'local("Consolas"),local("Liberation Mono"),'
                   'local("DejaVu Sans Mono")')
STACK_TAIL = "ui-monospace,Menlo,Consolas,monospace"


def subset_name(full_file):
    return full_file.replace(".woff2", "-subset.woff2")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


# ---- generation (needs fonttools + the full-face source set) ----

def subset_file(src, dst):
    from fontTools import subset
    opts = subset.Options(
        flavor="woff2", hinting=False,
        notdef_outline=True, recalc_bounds=True,
        name_IDs=[1, 2, 4, 6, 16, 17])
    font = subset.load_font(src, opts)
    ss = subset.Subsetter(options=opts)
    ss.populate(unicodes=[c for a, b in RANGES
                          for c in range(a, b + 1)])
    ss.subset(font)
    font.save(dst)


def metrics(path):
    """(advance, ascent, descent) as em fractions, descent < 0."""
    from fontTools.ttLib import TTFont
    font = TTFont(path)
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    adv = font["hmtx"][cmap[0x41]][0] / upm
    hhea = font["hhea"]
    return adv, hhea.ascent / upm, hhea.descent / upm


def _subset_job(job):
    src, dst = job
    subset_file(src, dst)
    return dst


def build_manifest(src_dir, jobs=4, extra_src=None):
    """subset every face into fonts/, return the manifest dict.
    fallback metrics are computed from the real full faces and
    stored, so css/snippet generation and --check never need
    fonttools or the source set. subsetting is ~45s/face serial;
    faces are independent, so fan out (output is per-face
    deterministic regardless of scheduling)."""
    extra_src = extra_src or DEFAULT_EXTRA_SRC
    os.makedirs(FONTS_DIR, exist_ok=True)
    todo = [(os.path.join(src_dir, fname),
             os.path.join(FONTS_DIR, subset_name(fname)))
            for _, _, weights, do_subset in FACES if do_subset
            for _, fname in weights]
    todo += [(os.path.join(extra_src, fname),
              os.path.join(FONTS_DIR, subset_name(fname)))
             for _, _, weights, do_subset in EXTRA_FACES
             if do_subset for _, fname in weights]
    if jobs > 1:
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(max_workers=jobs) as pool:
            list(pool.map(_subset_job, todo))
    else:
        for job in todo:
            _subset_job(job)
    faces = _face_entries(FACES, src_dir)
    extra_faces = _face_entries(EXTRA_FACES, extra_src)
    sym_src = os.path.join(src_dir, SYMBOLS[1])
    return {
        "_comment": "generated by tools/subset-fonts.py; "
                    "regenerate, don't hand-edit. full faces "
                    "stay per-project (source set: gigglebitch"
                    "/assets/fonts; extraFaces source: dashboard"
                    "/assets/fonts); subsets + fonts.css + "
                    "preload snippet are canonical here.",
        "unicodeRange": UNICODE_RANGE,
        "faces": faces,
        "extraFaces": extra_faces,
        "symbols": {"family": SYMBOLS[0], "full": SYMBOLS[1],
                    "fullBytes": os.path.getsize(sym_src),
                    "fullSha256": sha256(sym_src)},
        "system": {"slug": "system",
                   "stack": "Arial,Helvetica,sans-serif"},
    }


def _face_entries(face_defs, src_dir):
    faces = []
    for slug, family, weights, do_subset in face_defs:
        adv, asc, desc = metrics(
            os.path.join(src_dir, weights[0][1]))
        adj = adv / FALLBACK_ADVANCE
        entry = {
            "slug": slug,
            "family": family,
            "weights": [],
            "fallback": {
                "family": f"{family} Fallback",
                "sizeAdjust": round(adj * 100, 1),
                "ascentOverride": round(asc / adj * 100, 1),
                "descentOverride": round(-desc / adj * 100, 1),
            },
        }
        for weight, fname in weights:
            src = os.path.join(src_dir, fname)
            w = {"weight": weight, "full": fname,
                 "fullBytes": os.path.getsize(src),
                 "fullSha256": sha256(src)}
            if do_subset:
                sub = subset_name(fname)
                dst = os.path.join(FONTS_DIR, sub)
                w["subset"] = sub
                w["subsetBytes"] = os.path.getsize(dst)
                w["subsetSha256"] = sha256(dst)
                print(f"{sub:42s} {w['fullBytes'] // 1024:5d}KiB"
                      f" -> {w['subsetBytes'] // 1024:3d}KiB")
            entry["weights"].append(w)
        faces.append(entry)
    return faces


# ---- css / snippet rendering (pure, from the manifest) ----

def render_css(manifest, url_prefix=DEFAULT_URL_PREFIX,
               stack_var="--font-mono", selector_prefix=":root",
               include_extra=False):
    lines = [
        "/* fonts.css — generated by tools/subset-fonts.py in",
        "   ozmos343/themes (dec 16 2026, fonts everywhere;",
        "   generalizes the blog dec 15 font-jump fix). subset",
        "   faces (5-42kb, latin+symbols, unicode-range) first",
        "   in every stack; glyphs outside the range fall",
        "   through to the full vendored face (~1mb, downloads",
        "   only if actually set), then a metric-matched local",
        "   fallback, then ui-monospace. regenerate, don't",
        "   hand-edit. no external font loads, ever. */",
    ]
    all_faces = manifest["faces"] + (
        manifest.get("extraFaces", []) if include_extra else [])
    for face in all_faces:
        family = face["family"]
        for w in face["weights"]:
            if "subset" in w:
                lines.append(
                    f'@font-face{{font-family:"{family} Subset";'
                    f"font-style:normal;font-weight:{w['weight']};"
                    f"font-display:swap;"
                    f'src:url("{url_prefix}{w["subset"]}")'
                    f' format("woff2");'
                    f"unicode-range:{manifest['unicodeRange']}}}")
            lines.append(
                f'@font-face{{font-family:"{family}";'
                f"font-style:normal;font-weight:{w['weight']};"
                f"font-display:swap;"
                f'src:url("{url_prefix}{w["full"]}")'
                f' format("woff2");}}')
        fb = face["fallback"]
        lines.append(
            f'@font-face{{font-family:"{fb["family"]}";'
            f"src:{FALLBACK_LOCALS};"
            f"size-adjust:{fb['sizeAdjust']}%;"
            f"ascent-override:{fb['ascentOverride']}%;"
            f"descent-override:{fb['descentOverride']}%;"
            f"line-gap-override:0%}}")
    sym = manifest["symbols"]
    lines.append(
        f'@font-face{{font-family:"{sym["family"]}";'
        f"font-style:normal;font-weight:400;font-display:swap;"
        f'src:url("{url_prefix}{sym["full"]}")'
        f' format("woff2");}}')
    lines.append(
        "/* font follows theme: data-font is the resolved slug"
        " (locked\n   cookie font, else theme-preferred)."
        " symbols fallback-only. */")
    for face in all_faces:
        family = face["family"]
        stack = []
        if any("subset" in w for w in face["weights"]):
            stack.append(f'"{family} Subset"')
        stack += [f'"{family}"', f'"{sym["family"]}"',
                  f'"{face["fallback"]["family"]}"', STACK_TAIL]
        lines.append(
            f'{selector_prefix}[data-font="{face["slug"]}"]'
            f'{{{stack_var}:{",".join(stack)}}}')
    lines.append(
        f'{selector_prefix}[data-font="system"]'
        f'{{{stack_var}:{manifest["system"]["stack"]};}}')
    return "\n".join(lines) + "\n"


def render_preload(manifest, base=DEFAULT_PRELOAD_BASE,
                   extra=None, include_extra=False):
    """inline-after-boot snippet: preloads the subset the cookie
    resolved to (data-font, set by the boot snippet pre-paint),
    before any stylesheet discovers it. regular weight only —
    bold swaps in later at subset size. gohu has no subset, its
    full face is 20kb. system needs no file."""
    files = {}
    for face in manifest["faces"] + (
            manifest.get("extraFaces", [])
            if include_extra else []):
        w = face["weights"][0]
        files[face["slug"]] = w.get("subset", w["full"])
    mapping = ",".join(
        f'{json.dumps(slug)}:{json.dumps(fn)}'
        for slug, fn in files.items())
    extra_js = json.dumps([extra] if extra else [])
    return (
        "<!-- font preload: paste inline in <head> right after"
        " the boot\n     snippet, before any stylesheet."
        " generated by\n     tools/subset-fonts.py"
        " (ozmos343/themes); regenerate variants\n     with"
        " --print-preload --preload-base/--preload-extra. -->\n"
        "<script>\n"
        f"(function(){{var F={{{mapping}}};\n"
        f"var files={extra_js},f=F[document.documentElement"
        ".dataset.font];\n"
        "if(f&&files.indexOf(f)<0)files.push(f);\n"
        "files.forEach(function(f){var l=document"
        ".createElement(\"link\");\n"
        "l.rel=\"preload\";l.as=\"font\";l.type=\"font/woff2\";"
        "l.crossOrigin=\"anonymous\";\n"
        f"l.href={json.dumps(base)}+f;"
        "document.head.appendChild(l);});})();\n"
        "</script>\n")


# ---- check (no fonttools, no source set) ----

def catalogue_slugs():
    import glob
    slugs = set()
    for path in glob.glob(os.path.join(ROOT, "themes", "*.json")):
        with open(path) as f:
            slugs.add(json.load(f)["font"]["preferred"])
    return slugs


def check():
    problems = []
    mpath = os.path.join(FONTS_DIR, "manifest.json")
    try:
        with open(mpath) as f:
            manifest = json.load(f)
    except (OSError, ValueError) as e:
        print(f"fonts/manifest.json: {e}")
        return 1
    slugs = {f["slug"] for f in manifest["faces"]} | {"system"}
    if slugs != catalogue_slugs():
        problems.append(
            f"manifest slugs {sorted(slugs)} != catalogue "
            f"preferred fonts {sorted(catalogue_slugs())}")
    for face in manifest["faces"] + manifest.get(
            "extraFaces", []):
        for w in face["weights"]:
            if "subset" not in w:
                continue
            path = os.path.join(FONTS_DIR, w["subset"])
            if not os.path.exists(path):
                problems.append(f"missing fonts/{w['subset']}")
                continue
            if os.path.getsize(path) != w["subsetBytes"]:
                problems.append(f"fonts/{w['subset']}: size "
                                "drift vs manifest")
            if sha256(path) != w["subsetSha256"]:
                problems.append(f"fonts/{w['subset']}: sha256 "
                                "drift vs manifest")
            # iosevkatermslab subsets land ~101kb (57k-glyph
            # face, latin alternates retained) vs 2.6mb full;
            # everything else is <=42kb.
            if w["subsetBytes"] >= 128 * 1024:
                problems.append(f"fonts/{w['subset']}: "
                                f"{w['subsetBytes']}b, not a subset")
    for name, rendered in [
            ("fonts.css", render_css(manifest)),
            ("font-preload-snippet.txt",
             render_preload(manifest))]:
        path = os.path.join(FONTS_DIR, name)
        try:
            with open(path) as f:
                actual = f.read()
        except OSError as e:
            problems.append(f"fonts/{name}: {e}")
            continue
        if actual != rendered:
            problems.append(
                f"fonts/{name}: stale vs manifest "
                "(rerun tools/subset-fonts.py)")
    for p in problems:
        print(p)
    print("fonts check clean" if not problems
          else f"{len(problems)} problem(s)")
    return 1 if problems else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--src", default=DEFAULT_SRC,
                    help="full-face source dir")
    ap.add_argument("--extra-src", default=DEFAULT_EXTRA_SRC,
                    help="superset full-face source dir")
    ap.add_argument("--include-extra", action="store_true",
                    help="render superset faces too (21 fonts)")
    ap.add_argument("--jobs", type=int, default=4,
                    help="parallel subset workers")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--print-css", action="store_true")
    ap.add_argument("--url-prefix", default=DEFAULT_URL_PREFIX)
    ap.add_argument("--stack-var", default="--font-mono")
    ap.add_argument("--selector-prefix", default=":root")
    ap.add_argument("--print-preload", action="store_true")
    ap.add_argument("--preload-base",
                    default=DEFAULT_PRELOAD_BASE)
    ap.add_argument("--preload-extra", default=None,
                    help="face file the property always sets")
    args = ap.parse_args()

    if args.check:
        return check()
    if args.print_css or args.print_preload:
        with open(os.path.join(FONTS_DIR, "manifest.json")) as f:
            manifest = json.load(f)
        if args.print_css:
            sys.stdout.write(render_css(
                manifest, args.url_prefix, args.stack_var,
                args.selector_prefix,
                include_extra=args.include_extra))
        else:
            sys.stdout.write(render_preload(
                manifest, args.preload_base, args.preload_extra,
                include_extra=args.include_extra))
        return 0

    if not os.path.isdir(args.src):
        print(f"error: full-face source not found: {args.src}\n"
              "pass --src DIR (the gigglebitch font set)",
              file=sys.stderr)
        return 1
    manifest = build_manifest(args.src, jobs=args.jobs,
                              extra_src=args.extra_src)
    with open(os.path.join(FONTS_DIR, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
        f.write("\n")
    with open(os.path.join(FONTS_DIR, "fonts.css"), "w") as f:
        f.write(render_css(manifest))
    with open(os.path.join(
            FONTS_DIR, "font-preload-snippet.txt"), "w") as f:
        f.write(render_preload(manifest))
    total = sum(w["subsetBytes"]
                for face in manifest["faces"]
                + manifest.get("extraFaces", [])
                for w in face["weights"] if "subsetBytes" in w)
    print(f"wrote fonts/ (manifest, fonts.css, preload "
          f"snippet; subsets total {total // 1024}KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
