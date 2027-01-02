import { readFile } from "node:fs/promises";

import { beforeAll, describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";

// Drift tripwire for .github/dependabot.yml. Dependabot groups select by
// package name only — there is no "every 0.x package" selector — so the
// grouped minor-and-patch PR keeps 0.x packages out with a hand-written
// exclude list. For a 0.x package a minor bump may be breaking (satori
// 0.33 → 0.67 broke the OG cards inside a "minor and patch" PR), so each
// must arrive as its own PR. This fails when the list and package.json
// disagree in either direction.

interface DependabotGroup {
  readonly "update-types"?: readonly string[];
  readonly "exclude-patterns"?: readonly string[];
}

interface DependabotUpdate {
  readonly "package-ecosystem": string;
  readonly groups?: Readonly<Record<string, DependabotGroup>>;
}

interface DependabotConfig {
  readonly updates: readonly DependabotUpdate[];
}

interface PackageManifest {
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

const GROUP = "npm-minor-and-patch";

function isZeroMajor(spec: string): boolean {
  return /^[\^~>=<\s]*0\./.test(spec);
}

let excluded: readonly string[];
let zeroMajor: readonly string[];

beforeAll(async () => {
  const config = parseYaml(
    await readFile(".github/dependabot.yml", "utf8"),
  ) as DependabotConfig;
  const npm = config.updates.find(
    (update) => update["package-ecosystem"] === "npm",
  );
  excluded = npm?.groups?.[GROUP]?.["exclude-patterns"] ?? [];

  const manifest = JSON.parse(
    await readFile("package.json", "utf8"),
  ) as PackageManifest;
  zeroMajor = Object.entries({
    ...manifest.dependencies,
    ...manifest.devDependencies,
  })
    .filter(([, spec]) => isZeroMajor(spec))
    .map(([name]) => name);
});

describe("dependabot grouped updates", () => {
  it("recognises 0.x version specs", () => {
    expect(isZeroMajor("^0.128.0")).toBe(true);
    expect(isZeroMajor("0.5.0")).toBe(true);
    expect(isZeroMajor("~0.9.12")).toBe(true);
    expect(isZeroMajor("^10.0.1")).toBe(false);
    expect(isZeroMajor("^1.0.0")).toBe(false);
  });

  it("keeps every 0.x package out of the minor-and-patch group", () => {
    expect(zeroMajor.length).toBeGreaterThan(0);
    expect([...excluded].sort()).toEqual([...zeroMajor].sort());
  });
});
