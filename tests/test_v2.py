"""tests for themes v2 slice 1 (SPEC-V2.md): bundle generation,
manifest schema, and the byte-parity gate — per-theme token blocks
in v2/themes/<id>/style.css equal that theme's blocks in
themes-all.css (order/whitespace normalized), 24/24.

run: python3 -m unittest discover -s tests -v
"""
import hashlib
import json
import os
import pathlib
import re
import sys
import tempfile
import unittest

ROOT = pathlib.Path(os.path.dirname(
    os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, str(ROOT))
import build_v2  # noqa: E402
import generate as gen  # noqa: E402
from build_themes_all import ORDER  # noqa: E402

MANIFEST = json.loads((ROOT / "v2" / "manifest.json").read_text())


def token_blocks(css, theme_id):
    """every rule scoped to data-theme="<id>", normalized: selector
    whitespace collapsed, declarations whitespace-collapsed and
    sorted, blocks sorted. comments stripped. innermost-brace
    matching keeps @media-wrapped rules (classic colorsDark) and
    drops @keyframes stops, which are not token blocks."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    blocks = []
    for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
        selector = " ".join(selector.split())
        if f'data-theme="{theme_id}"' not in selector:
            continue
        decls = sorted(" ".join(d.split())
                       for d in body.split(";") if d.strip())
        blocks.append((selector, tuple(decls)))
    return sorted(blocks)


class ParityTest(unittest.TestCase):
    """the slice 1 gate: splitting the bundle changed no tokens."""

    def test_token_blocks_equal_themes_all_24_of_24(self):
        themes_all = (ROOT / "themes-all.css").read_text()
        self.assertEqual(len(ORDER), 24)
        for theme_id in ORDER:
            with self.subTest(theme=theme_id):
                v2_css = (ROOT / "v2" / "themes" / theme_id
                          / "style.css").read_text()
                self.assertEqual(token_blocks(v2_css, theme_id),
                                 token_blocks(themes_all, theme_id))

    def test_style_css_is_generator_output_verbatim(self):
        for theme_id in ORDER:
            with self.subTest(theme=theme_id):
                theme = json.loads(
                    (ROOT / "themes" / f"{theme_id}.json").read_text())
                on_disk = (ROOT / "v2" / "themes" / theme_id
                           / "style.css").read_text()
                self.assertEqual(on_disk, gen.generate(theme))

    def test_theme_json_is_byte_copy_of_definition(self):
        for theme_id in ORDER:
            with self.subTest(theme=theme_id):
                self.assertEqual(
                    (ROOT / "v2" / "themes" / theme_id
                     / "theme.json").read_bytes(),
                    (ROOT / "themes" / f"{theme_id}.json").read_bytes())

    def test_committed_v2_is_current(self):
        # rebuild into a temp dir seeded with the committed manifest
        # (so the preserved `generated` stamp applies) and require
        # every file byte-equal: a definition edit without a
        # build_v2.py regen fails here and in CI.
        with tempfile.TemporaryDirectory() as tmp:
            out = pathlib.Path(tmp) / "v2"
            out.mkdir()
            (out / "manifest.json").write_bytes(
                (ROOT / "v2" / "manifest.json").read_bytes())
            build_v2.build(out)
            committed = sorted(
                p.relative_to(ROOT / "v2")
                for p in (ROOT / "v2").rglob("*") if p.is_file())
            rebuilt = sorted(
                p.relative_to(out) for p in out.rglob("*") if p.is_file())
            self.assertEqual(committed, rebuilt)
            for rel in committed:
                self.assertEqual((ROOT / "v2" / rel).read_bytes(),
                                 (out / rel).read_bytes(), str(rel))


class ManifestTest(unittest.TestCase):
    def test_shape_and_order(self):
        self.assertEqual(MANIFEST["v"], 2)
        self.assertRegex(MANIFEST["generated"],
                         r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
        self.assertEqual(MANIFEST["order"], ORDER)
        self.assertEqual([t["id"] for t in MANIFEST["themes"]], ORDER)

    def test_theme_entries(self):
        for entry in MANIFEST["themes"]:
            with self.subTest(theme=entry["id"]):
                theme = json.loads((ROOT / "themes"
                                    / f"{entry['id']}.json").read_text())
                self.assertEqual(entry["name"], theme["name"])
                self.assertEqual(entry["description"],
                                 theme.get("description") or "")
                self.assertEqual(entry["origin"], theme["origin"])
                self.assertEqual(entry["scheme"],
                                 theme.get("scheme") or "dark")
                self.assertEqual(entry["font"],
                                 theme["font"]["preferred"])
                self.assertEqual(
                    entry["swatches"],
                    {t: theme["colors"][t]
                     for t in build_v2.SWATCH_TOKENS})
                self.assertEqual(
                    [p["id"] for p in entry["palettes"]],
                    [p["id"] for p in theme.get("palettes") or []])
                for palette in entry["palettes"]:
                    self.assertEqual(set(palette),
                                     {"id", "name", "scheme"})
                self.assertIn(entry["material"],
                              {"css", "living", "engine"})
                if entry["enter"] is not None:
                    self.assertEqual(set(entry["enter"]),
                                     {"durationMs", "delayMs"})
                    self.assertIsInstance(entry["enter"]["durationMs"],
                                          (int, float))
                # hashed css path + bytes describe the file on disk
                css = (ROOT / "v2" / "themes" / entry["id"]
                       / "style.css").read_bytes()
                digest = hashlib.sha256(css).hexdigest()[:12]
                self.assertEqual(
                    entry["css"],
                    f"/v2/themes/{entry['id']}/style.{digest}.css")
                self.assertEqual(entry["bytes"], len(css))
                # the hashed file must not exist on disk: the router
                # serves it (immutable), a static file would shadow
                # the router on vercel and lose the header.
                self.assertFalse(
                    (ROOT / "v2" / "themes" / entry["id"]
                     / f"style.{digest}.css").exists())

    def test_material_kind_derivation(self):
        by_id = {t["id"]: t for t in MANIFEST["themes"]}
        # hub's living texture is the one engine-backed material
        self.assertEqual(by_id["hub"]["material"], "living")
        self.assertEqual(
            [t["id"] for t in MANIFEST["themes"]
             if t["material"] != "css"], ["hub"])

    def test_fonts_from_catalogue(self):
        preferred = {
            json.loads((ROOT / "themes" / f"{tid}.json").read_text())
            ["font"]["preferred"] for tid in ORDER}
        self.assertEqual([f["slug"] for f in MANIFEST["fonts"]],
                         sorted(preferred))
        self.assertEqual(len(MANIFEST["fonts"]), 14)


if __name__ == "__main__":
    unittest.main()
