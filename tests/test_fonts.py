"""tests for the shared subset fonts (fonts/ + tools/subset-fonts.py,
dec 16 2026 fonts-everywhere). no fonttools needed: these verify
the committed artifacts agree with each other and with the
catalogue, the same gate ci runs via --check. run:
python3 -m unittest discover -s tests -v
"""
import glob
import hashlib
import importlib.util
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "fonts")

spec = importlib.util.spec_from_file_location(
    "subset_fonts", os.path.join(ROOT, "tools", "subset-fonts.py"))
sf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sf)

with open(os.path.join(FONTS, "manifest.json")) as f:
    MANIFEST = json.load(f)
with open(os.path.join(FONTS, "fonts.css")) as f:
    CSS = f.read()
with open(os.path.join(FONTS, "font-preload-snippet.txt")) as f:
    SNIPPET = f.read()


class TestManifest(unittest.TestCase):
    def test_slugs_match_catalogue_preferred_fonts(self):
        catalogue = set()
        for path in glob.glob(os.path.join(ROOT, "themes", "*.json")):
            with open(path) as f:
                catalogue.add(json.load(f)["font"]["preferred"])
        slugs = {f["slug"] for f in MANIFEST["faces"]} | {"system"}
        self.assertEqual(slugs, catalogue)
        self.assertEqual(len(slugs), 14)

    def test_every_big_face_has_a_small_subset(self):
        subsets = 0
        for face in MANIFEST["faces"]:
            for w in face["weights"]:
                if face["slug"] == "gohu":
                    # already 20kb; no subset by design
                    self.assertNotIn("subset", w)
                    continue
                subsets += 1
                self.assertIn("subset", w, face["slug"])
                self.assertLess(w["subsetBytes"], 64 * 1024)
                # the whole point: ~1mb -> tens of kb
                self.assertGreater(w["fullBytes"], 900 * 1024)
                self.assertLess(w["subsetBytes"],
                                w["fullBytes"] // 10)
        self.assertEqual(subsets, 17)

    def test_subset_files_on_disk_match_manifest(self):
        for face in MANIFEST["faces"] + MANIFEST.get(
                "extraFaces", []):
            for w in face["weights"]:
                if "subset" not in w:
                    continue
                path = os.path.join(FONTS, w["subset"])
                with open(path, "rb") as f:
                    data = f.read()
                self.assertEqual(data[:4], b"wOF2", w["subset"])
                self.assertEqual(len(data), w["subsetBytes"])
                self.assertEqual(
                    hashlib.sha256(data).hexdigest(),
                    w["subsetSha256"])

    def test_no_stray_subset_files(self):
        declared = {w["subset"] for f in MANIFEST["faces"]
                    + MANIFEST.get("extraFaces", [])
                    for w in f["weights"] if "subset" in w}
        on_disk = {os.path.basename(p) for p in
                   glob.glob(os.path.join(FONTS, "*-subset.woff2"))}
        self.assertEqual(on_disk, declared)


class TestCss(unittest.TestCase):
    def test_css_current_vs_manifest(self):
        self.assertEqual(CSS, sf.render_css(MANIFEST))

    def test_no_external_font_loads(self):
        self.assertNotIn("googleapis", CSS)
        self.assertNotIn("http://", CSS)
        self.assertNotIn("https://", CSS)

    def test_subset_faces_carry_unicode_range_full_do_not(self):
        faces = re.findall(r"@font-face\{([^}]*)\}", CSS)
        subset_faces = [f for f in faces if " Subset\"" in f]
        self.assertEqual(len(subset_faces), 17)
        for f in subset_faces:
            self.assertIn(
                f"unicode-range:{MANIFEST['unicodeRange']}", f)
            self.assertIn("-subset.woff2", f)
        full_faces = [f for f in faces
                      if " Subset\"" not in f
                      and " Fallback\"" not in f]
        # 18 full (incl gohu) + symbols; no unicode-range, so
        # out-of-range glyphs fall through to them
        self.assertEqual(len(full_faces), 19)
        for f in full_faces:
            self.assertNotIn("unicode-range", f)

    def test_metric_fallback_per_family(self):
        for face in MANIFEST["faces"]:
            m = re.search(
                r'@font-face\{font-family:"'
                + re.escape(face["fallback"]["family"])
                + r'";src:(local\([^}]*)\}', CSS)
            self.assertIsNotNone(m, face["slug"])
            for prop in ("size-adjust:", "ascent-override:",
                         "descent-override:"):
                self.assertIn(prop, m.group(1))

    def test_stacks_subset_first_then_full_symbols_fallback(self):
        for face in MANIFEST["faces"]:
            m = re.search(
                r':root\[data-font="'
                + re.escape(face["slug"])
                + r'"\]\{--font-mono:([^}]*)\}', CSS)
            self.assertIsNotNone(m, face["slug"])
            stack = m.group(1)
            family = face["family"]
            if face["slug"] == "gohu":
                self.assertTrue(
                    stack.startswith('"GohuFont",'), stack)
            else:
                self.assertTrue(stack.startswith(
                    f'"{family} Subset","{family}",'), stack)
            self.assertIn('"Symbols Nerd Font Mono"', stack)
            self.assertIn(f'"{family} Fallback"', stack)
            self.assertTrue(stack.endswith(
                "ui-monospace,Menlo,Consolas,monospace"), stack)

    def test_system_stack(self):
        self.assertIn(
            ':root[data-font="system"]'
            '{--font-mono:Arial,Helvetica,sans-serif;}', CSS)

    def test_variant_rendering(self):
        # blog layout: fonts/ beside site.css, specificity bump
        css = sf.render_css(MANIFEST, url_prefix="fonts/",
                            selector_prefix=":root[data-theme]")
        self.assertIn('url("fonts/hack-regular-subset.woff2")',
                      css)
        self.assertIn(':root[data-theme][data-font="hack"]', css)
        self.assertNotIn("../../fonts/", css)


class TestPreloadSnippet(unittest.TestCase):
    def test_snippet_current_vs_manifest(self):
        self.assertEqual(SNIPPET, sf.render_preload(MANIFEST))

    def test_snippet_maps_every_slug_to_subset_or_gohu(self):
        for face in MANIFEST["faces"]:
            w = face["weights"][0]
            expect = w.get("subset", w["full"])
            self.assertIn(
                f'"{face["slug"]}":"{expect}"', SNIPPET)
        self.assertNotIn('"system"', SNIPPET)

    def test_snippet_reads_resolved_data_font(self):
        self.assertIn("dataset.font", SNIPPET)
        self.assertIn('rel="preload"', SNIPPET)
        self.assertIn('as="font"', SNIPPET)
        self.assertIn("crossOrigin", SNIPPET)

    def test_check_passes(self):
        self.assertEqual(sf.check(), 0)


if __name__ == "__main__":
    unittest.main()
