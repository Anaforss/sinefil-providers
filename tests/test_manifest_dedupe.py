#!/usr/bin/env python3
"""Standalone guard: main manifest is one-entry-per-site, selectable, hash-consistent. Run: python3 tests/test_manifest_dedupe.py"""
import hashlib, json, os, unittest
from pathlib import Path
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def J(n):
    with open(os.path.join(R, n), encoding="utf-8") as f: return json.load(f)

def _rb(p):
    with open(p, "rb") as f: return f.read()

class T(unittest.TestCase):
    def setUp(self):
        self.m = J("manifest.all-sources.json"); self.s = self.m["scrapers"]; self.main = J("manifest.json")["scrapers"]
        self.c = J("CANONICAL.json"); self.src = {x["file"]: x for x in J("SOURCES.json")}
    def test_ids_unique(self):
        ids = [x["id"] for x in self.s]; self.assertEqual(len(ids), len(set(ids)))
    def test_all_selectable(self):
        self.assertTrue(all(x["enabled"] is True for x in self.s))
    def test_files_and_hashes(self):
        for x in self.s:
            p = os.path.join(R, x["filename"]); self.assertTrue(os.path.isfile(p), x["id"])
            self.assertEqual(hashlib.sha256(_rb(p)).hexdigest(), self.src[x["filename"]]["vendoredSha256"], x["id"])
    def test_groups_kept_present_removed_absent(self):
        ids = {x["id"] for x in self.s}
        for g in self.c["groups"]:
            self.assertIn(g["keptId"], ids)
            for r in g["removedIds"]: self.assertNotIn(r, ids)
        added = set(self.c.get("addedAfterDeduplication", []))
        retired = set(self.c.get("removedAfterDeduplication", []))
        self.assertTrue(added <= ids)
        self.assertFalse(retired & ids)
        self.assertEqual(self.c["after"], len(self.s))
        self.assertEqual(self.c["before"] + len(added) - len(retired) - self.c["after"], sum(len(g["removedIds"]) for g in self.c["groups"]))
    def test_provider_tree_contains_only_flat_canonical_scripts(self):
        provider_dir = Path(R) / "providers"
        actual = {f.relative_to(R).as_posix() for f in provider_dir.iterdir()}
        expected = {x["filename"] for x in self.s}
        self.assertEqual(len(expected), len(self.s))
        self.assertEqual(actual, expected)
        self.assertEqual(set(self.src), expected)
        self.assertTrue(all(f.is_file() and f.suffix == ".js" for f in provider_dir.iterdir()))
    def test_alternates_survive_as_provenance_not_imports(self):
        self.assertFalse(Path(R, "manifest.alternates.json").exists())
        archived = {r["file"] for r in self.c["archivedProviderSources"]}
        self.assertEqual(archived, {g["files"][i] for g in self.c["groups"] for i in g["removedIds"]}
                         | {r["filename"] for r in self.c["retiredProviders"]})
        for g in self.c["groups"]:
            canonical = next(x for x in self.s if x["id"] == g["keptId"])
            self.assertEqual(g["files"][g["keptId"]], canonical["filename"])
    def test_all_import_views_use_the_canonical_paths(self):
        by_id = {x["id"]: x for x in self.s}
        for manifest in Path(R).glob("manifest*.json"):
            for entry in J(manifest.name)["scrapers"]:
                self.assertEqual(entry["filename"], by_id[entry["id"]]["filename"])
    def test_verified_subset_kept(self):
        ids = {x["id"] for x in self.s}
        for x in J("manifest.verified.json")["scrapers"]: self.assertIn(x["id"], ids)
    def test_no_variant_suffix_in_names(self):
        for x in self.s: self.assertNotRegex(x["name"].lower(), r"\((wekmed|mooncrown|anthology)\)|turkish-nuvio\)") if x["id"] in {g["keptId"] for g in self.c["groups"]} else None
    def test_main_manifest_lists_every_provider_except_temporarily_held_sources(self):
        self.assertTrue(all(x["enabled"] is True for x in self.main))
        full = {x["id"]: x for x in self.s}
        self.assertEqual(len(full), 46)
        held = {"filmmakinesi-wekmed", "cinemacity-mooncrown",
                "sezonlukdizi-wekmed", "sinewix",
                "rec-mooncrown", "netmirror-mooncrown", "youtube_dizifilm"}
        self.assertTrue(held <= full.keys())
        self.assertEqual(len(self.main), 39)
        self.assertEqual({x["id"] for x in self.main}, full.keys() - held)
        self.assertEqual(full["cizgimax-wekmed"]["version"], "1.0.8")
        for x in self.main: self.assertEqual(x, full[x["id"]])
        self.assertEqual(J("manifest.json")["version"], J("manifest.all-sources.json")["version"])
        for x in self.main:
            self.assertEqual(hashlib.sha256(_rb(os.path.join(R, x["filename"]))).hexdigest(), self.src[x["filename"]]["vendoredSha256"])
    def test_promoted_sources_do_not_ship_third_party_credentials(self):
        for filename in ("puhutv.js", "anthology_diziler.js"):
            self.assertFalse(b"&SecretKey=" in _rb(Path(R, "providers", filename)), filename)
        self.assertFalse(b"dle_password=" in _rb(Path(R, "providers", "cinemacity.js")), "cinemacity.js")
    def test_anime_only_providers_are_not_importable(self):
        retired = {"animecix", "animecix-turkish-nuvio", "anizm", "animom", "animeprax",
                   "anizium", "asyaanimeleri", "sonanime", "seicode"}
        for manifest in Path(R).glob("manifest*.json"):
            with self.subTest(manifest=manifest.name):
                self.assertFalse(retired & {entry["id"] for entry in J(manifest.name)["scrapers"]})
    def test_canonical_catalog_keeps_one_implementation_per_shared_feed(self):
        ids = {x["id"] for x in self.s}
        self.assertTrue({"vidmody", "anthology_m3u"} <= ids)
        self.assertFalse({"moonvidmodyfilmdizi-mooncrown", "MoOnCrOwNFilmM3U-mooncrown",
                          "MoOnCrOwNDiziM3U-mooncrown"} & ids)
        self.assertTrue({"m3u_provider-wekmed", "m3u-mooncrown", "cizgimax-wekmed",
                         "cizgivedizi-wekmed"} <= ids)
    def test_quarantine_and_verified_partition_canonical_catalog(self):
        v = {x["id"] for x in J("manifest.verified.json")["scrapers"]}
        q = {x["id"] for x in J("manifest.quarantine.json")["scrapers"]}
        self.assertFalse(v & q)
        self.assertEqual(v | q, {x["id"] for x in self.s})
    def test_all_sources_reference_existing_files(self):
        for x in self.s: self.assertTrue(os.path.isfile(os.path.join(R, x["filename"])), x["id"])
if __name__ == "__main__": unittest.main()
