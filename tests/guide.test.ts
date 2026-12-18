import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { topics, destination } from "../app/how-to/examples";
import { tabs } from "../lib/research";
import { evidenceSlice, resultMenu } from "../lib/results-menu";
import type { Coverage, Result } from "../lib/types";

test("guide examples open the intended analysis, result and comparison", () => {
  const results: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
  const figures: Coverage[] = JSON.parse(readFileSync("data/coverage.json", "utf8"));
  const menus = new Map(tabs.map(({ id }) => [id, resultMenu(id,
    results.filter(r => r.tab === id), figures.filter(f => f.tab === id))]));
  const visited = new Set<string>();
  for (const topic of topics) {
    assert.equal(new Set(topic.examples.map(ex => ex.label)).size, topic.examples.length);
    for (const ex of topic.examples) {
      const url = new URL(destination(topic, ex), "https://example.org");
      const tab = url.pathname.split("/")[2];
      const menu = menus.get(tab);
      assert.ok(menu, ex.id);
      visited.add(tab);
      const result = url.searchParams.get("result");
      if (!result) continue;
      assert.equal(menu.resolve(result).id, result);
      assert.equal(url.hash, "#results");
      const slice = evidenceSlice(result, url.searchParams.get("hypothesis") ?? undefined,
        url.searchParams.get("window") ?? undefined);
      if (result === "joint-contrasts") assert.equal(slice, ex.label);
      if (result === "did-estimates")
        assert.equal(slice, ex.id === "extended" ? "30" : ex.id === "both" ? "all" : "");
    }
  }
  assert.deepEqual(visited, new Set(menus.keys()));
});

test("each guide screenshot contains local captures and two numbered pointers", () => {
  const referenced = new Set(topics.flatMap(t => t.examples.map(ex => ex.id + ".svg")));
  assert.deepEqual(referenced, new Set(readdirSync("public/guide").filter(name => name.endsWith(".svg"))));
  for (const file of referenced) {
    const svg = readFileSync("public/guide/" + file, "utf8");
    const shots = [...svg.matchAll(/<image [^>]+href="data:image\/webp;base64,([^"]+)"/g)];
    assert.ok(shots.length >= 2, file);
    for (const shot of shots) {
      const data = Buffer.from(shot[1], "base64");
      assert.equal(data.toString("ascii", 8, 12), "WEBP");
      assert.equal(data.readUInt32LE(4) + 8, data.length);
    }
    assert.deepEqual([...svg.matchAll(/<text [^>]*>(\d)<\/text>/g)].map(m => m[1]), ["1", "2"], file);
  }
});
