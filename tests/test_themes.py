"""tests for the themes repo: schema validation, generator output,
token coverage, and playa equivalence with the player's hand-set
values. run: python3 -m unittest discover -s tests -v
"""
import copy
import glob
import json
import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import generate as g  # noqa: E402


def load(name):
    with open(os.path.join(ROOT, "themes", name)) as f:
        return json.load(f)


def rule_vars(css, selector):
    """custom properties of one rule, as an ordered dict."""
    m = re.search(re.escape(selector) + r"\s*\{([^}]*)\}", css)
    assert m, f"rule {selector} not found"
    out = {}
    for decl in m.group(1).split(";"):
        decl = decl.strip()
        if decl.startswith("--"):
            name, _, value = decl.partition(":")
            out[name.strip()] = value.strip()
    return out


# playa's hand-set values in the player before extraction
# (tools/generate_themes.py EXTRA["playa"], assets/themes.css).
# the adapter output must reproduce these exactly.
PLAYA_PLAYER_VARS = {
    "--bg": "#050505", "--pane": "#0a0a0a", "--pane2": "#111111",
    "--row": "#111111", "--line": "#222222", "--line-strong": "#333333",
    "--dim": "#555555", "--text": "#d8ffe9", "--muted": "#9aa79f",
    "--green": "#00ff66", "--amber": "#ffb000", "--pink": "#ff00c8",
    "--cyan": "#00e5d0", "--red": "#ff5d8f", "--tint": "#131a13",
    "--tint2": "#0d2b18", "--on-green": "#050505",
    "--on-cyan": "#050505", "--on-pink": "#050505",
}


class TestDefinitions(unittest.TestCase):
    def test_every_definition_validates(self):
        paths = glob.glob(os.path.join(ROOT, "themes", "*.json"))
        self.assertTrue(paths, "no theme definitions found")
        for path in paths:
            with open(path) as f:
                g.validate(json.load(f))

    def test_playa_is_palette_less_with_gohu(self):
        playa = load("playa.json")
        self.assertEqual(playa["palettes"], [])
        self.assertEqual(playa["font"]["preferred"], "gohu")

    def test_schema_json_matches_generator_constants(self):
        with open(os.path.join(ROOT, "schema.json")) as f:
            schema = json.load(f)
        self.assertEqual(schema["properties"]["colors"]["required"],
                         g.COLOR_TOKENS)
        groups = schema["properties"]["structure"]["properties"]
        self.assertEqual(set(groups), set(g.STRUCTURE_DEFAULTS))
        for group, defaults in g.STRUCTURE_DEFAULTS.items():
            self.assertEqual(set(groups[group]["properties"]),
                             set(defaults), group)


class TestPlayaEquivalence(unittest.TestCase):
    def test_adapter_output_reproduces_hand_set_vars_exactly(self):
        css = g.generate(load("playa.json"), g.load_adapter("player"))
        got = rule_vars(css, ':root[data-theme="playa"]')
        self.assertEqual(got, PLAYA_PLAYER_VARS)
        # order too: the player's declared VAR_ORDER
        self.assertEqual(list(got), list(PLAYA_PLAYER_VARS))

    def test_adapter_output_has_no_other_rules(self):
        css = g.generate(load("playa.json"), g.load_adapter("player"))
        rules = re.findall(r":root[^{]+\{", css)
        self.assertEqual(len(rules), 1)

    def test_canonical_playa_emits_no_selection_rule(self):
        # playa selection is the browser default; emitting a rule
        # would change rendering in adopting projects.
        css = g.generate(load("playa.json"))
        self.assertNotIn("::selection", css)


class TestTokenCoverage(unittest.TestCase):
    def test_canonical_emits_every_token(self):
        css = g.generate(load("playa.json"))
        for token in g.COLOR_TOKENS:
            self.assertIn(f"--theme-{g._kebab(token)}:", css, token)
        for group, defaults in g.STRUCTURE_DEFAULTS.items():
            for token in defaults:
                self.assertIn(f"--theme-{group}-{g._kebab(token)}:", css,
                              f"{group}.{token}")

    def test_defaults_fill_omitted_structure(self):
        theme = load("playa.json")
        del theme["structure"]
        resolved = g.resolved_structure(theme)
        self.assertEqual(resolved["radius"]["card"], "8px")
        self.assertEqual(resolved["overlay"]["kind"], "none")
        css = g.generate(theme)  # still generates, fully covered
        self.assertIn("--theme-radius-card: 8px;", css)


class TestPalettes(unittest.TestCase):
    def synthetic(self):
        theme = load("playa.json")
        theme["id"] = "synthetic"
        theme["palettes"] = [
            {"id": "amber", "name": "Amber phosphor",
             "colors": {"background": "#120b00", "text": "#ffb000"}},
            {"id": "green", "name": "Green phosphor",
             "colors": {"background": "#001203"}},
        ]
        theme["defaultPalette"] = "amber"
        return theme

    def test_bare_rule_carries_default_palette(self):
        css = g.generate(self.synthetic())
        bare = rule_vars(css, ':root[data-theme="synthetic"]')
        self.assertEqual(bare["--theme-background"], "#120b00")
        self.assertEqual(bare["--theme-text"], "#ffb000")
        # untouched tokens inherit the theme colors
        self.assertEqual(bare["--theme-positive"], "#00ff66")

    def test_palette_rules_override_subset_and_inherit_rest(self):
        css = g.generate(self.synthetic())
        green = rule_vars(
            css, ':root[data-theme="synthetic"][data-palette="green"]')
        self.assertEqual(green["--theme-background"], "#001203")
        self.assertEqual(green["--theme-text"], "#d8ffe9")


class TestStructuralRules(unittest.TestCase):
    def test_selection_and_heading_rules_when_set(self):
        theme = load("playa.json")
        theme["structure"]["selection"] = {"background": "text",
                                           "color": "background"}
        theme["structure"]["typography"]["headingCase"] = "uppercase"
        theme["structure"]["typography"]["headingLetterSpacing"] = ".08em"
        css = g.generate(theme)
        self.assertIn("::selection{background: var(--theme-text);"
                      "color: var(--theme-background)}", css)
        self.assertIn("text-transform:uppercase", css)
        self.assertIn("letter-spacing:.08em", css)

    def test_escape_hatch_emitted_with_reason(self):
        theme = load("playa.json")
        theme["escapeHatch"] = {
            "reason": "a meter strip no token describes",
            "css": ':root[data-theme="playa"] .meter{height:6px}',
        }
        css = g.generate(theme)
        self.assertIn("escape hatch: a meter strip", css)
        self.assertIn(".meter{height:6px}", css)


class TestValidationRejects(unittest.TestCase):
    def setUp(self):
        self.theme = load("playa.json")

    def assert_rejected(self, mutate):
        theme = copy.deepcopy(self.theme)
        mutate(theme)
        with self.assertRaises(g.ThemeError):
            g.validate(theme)

    def test_unknown_top_level_key(self):
        self.assert_rejected(lambda t: t.update({"colour": {}}))

    def test_unknown_color_token(self):
        self.assert_rejected(lambda t: t["colors"].update({"bg": "#000"}))

    def test_missing_color_token(self):
        self.assert_rejected(lambda t: t["colors"].pop("muted"))

    def test_bad_color_value(self):
        self.assert_rejected(
            lambda t: t["colors"].update({"background": "blackish"}))

    def test_bad_enum(self):
        self.assert_rejected(lambda t: t["structure"]["overlay"].update(
            {"kind": "sparkles"}))

    def test_unknown_structure_token(self):
        self.assert_rejected(lambda t: t["structure"]["radius"].update(
            {"pill": "999px"}))

    def test_duplicate_palette_id(self):
        def mutate(t):
            t["palettes"] = [{"id": "amber", "name": "a", "colors": {}},
                             {"id": "amber", "name": "b", "colors": {}}]
        self.assert_rejected(mutate)

    def test_escape_hatch_needs_reason(self):
        self.assert_rejected(lambda t: t.update(
            {"escapeHatch": {"css": ".x{}"}}))

    def test_default_palette_must_exist(self):
        self.assert_rejected(lambda t: t.update(
            {"defaultPalette": "nope"}))


if __name__ == "__main__":
    unittest.main()
