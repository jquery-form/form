import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"));
const pkg = read("package.json");
const bower = read("bower.json");
const composer = read("composer.json");
const registry = read("form.jquery.json");

const distFiles = ["dist/jquery.form.js", "dist/jquery.form.mjs", "dist/jquery.form.min.js"];
const license = "(LGPL-2.1-or-later OR MIT)";

describe("when the package manifests are read", () => {
  it("should point every entry point at a built dist file", () => {
    const entries = [
      pkg.main,
      pkg.module,
      pkg.jsdelivr,
      pkg.unpkg,
      bower.main,
      registry.main,
      registry.browser,
      ...composer.extra.component.scripts,
    ];

    for (const entry of entries) {
      expect(distFiles).toContain(entry);
      expect(existsSync(new URL(`../../${entry}`, import.meta.url))).toBe(true);
    }
  });

  it("should keep the classic build as main and the module build as module", () => {
    expect(pkg.main).toBe("dist/jquery.form.js");
    expect(pkg.module).toBe("dist/jquery.form.mjs");
  });

  it("should leave bundlers on module and main and serve the minified build from CDNs", () => {
    expect(pkg).not.toHaveProperty("browser");
    expect(pkg.jsdelivr).toBe("dist/jquery.form.min.js");
    expect(pkg.unpkg).toBe("dist/jquery.form.min.js");
  });

  it("should publish the entry points through the files list", () => {
    expect(pkg.files).toContain("dist");
  });

  // 4.3.0 published its classic build at src/jquery.form.js, and projects still copy it by path.
  it("should publish src/jquery.form.js as a copy of the classic build", () => {
    const source = readFileSync(new URL("../../src/jquery.form.js", import.meta.url), "utf8");
    const classic = readFileSync(new URL("../../dist/jquery.form.js", import.meta.url), "utf8");

    expect(pkg.files).toContain("src/jquery.form.js");
    expect(source).toBe(classic);
  });

  it("should not publish the module sources the builds are made from", () => {
    expect(pkg.files).not.toContain("src");
    expect(pkg.files.filter((entry) => entry.startsWith("src/"))).toEqual(["src/jquery.form.js"]);
  });

  it("should publish both licenses of the dual license", () => {
    expect(pkg.files).toContain("LICENSE-MIT");
  });

  it("should agree on the version with the registry manifest and every dist banner", () => {
    expect(registry.version).toBe(pkg.version);
    for (const file of distFiles) {
      const banner = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8").slice(0, 400);
      expect(banner).toContain(`version: ${pkg.version}`);
    }
  });

  it("should agree on the license", () => {
    expect(pkg.license).toBe(license);
    expect(bower.license).toBe(license);
    expect(composer.license).toBe(license);
    expect(registry.licenses.map((entry) => entry.type)).toEqual(["LGPL-2.1-or-later", "MIT"]);
  });

  it("should agree on the jQuery dependency range", () => {
    const range = pkg.dependencies.jquery;

    expect(bower.dependencies.jquery).toBe(range);
    expect(registry.dependencies.jquery).toBe(range);
    expect(composer.require["components/jquery"]).toBe(range);
  });
});

describe("when the dist files are read", () => {
  // The module build must share the page's jQuery: a bundler resolves the bare specifier to the
  // app's copy, where a path or URL would load a second jQuery and register the plugin on it.
  it("should import jQuery in the module build only by the bare jquery specifier", () => {
    const source = readFileSync(new URL("../../dist/jquery.form.mjs", import.meta.url), "utf8");

    const specifiers = [...source.matchAll(/^(?:import|export)\b.*?from\s+['"]([^'"]+)['"]/gm)].map(
      (match) => match[1]
    );

    expect(specifiers).toEqual(["jquery", "jquery"]);
  });

  // #553: a block ESLint configuration comment in the classic build applies to code concatenated after it.
  it("should not ship file-wide ESLint configuration comments", () => {
    const builds = ["dist/jquery.form.js", "dist/jquery.form.mjs"];

    const sources = builds.map((file) =>
      readFileSync(new URL(`../../${file}`, import.meta.url), "utf8")
    );

    for (const source of sources) {
      expect(source).not.toMatch(/\/\*\s*eslint\s/);
    }
  });
});
