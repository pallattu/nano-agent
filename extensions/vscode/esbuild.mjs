import * as esbuild from "esbuild";

const runTests = process.argv.includes("--test");

await esbuild.build({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outfile: "dist/extension.js",
  external: ["vscode"],
  sourcemap: true,
});

if (runTests) {
  await esbuild.build({
    entryPoints: ["src/test/nano.test.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    outfile: "dist/test/nano.test.cjs",
    sourcemap: true,
  });
}
