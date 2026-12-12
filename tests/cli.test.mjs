import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);

test("CLI budget command emits compact context JSON", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nano-agent-cli-"));
  const inputPath = join(directory, "input.json");
  await writeFile(inputPath, JSON.stringify({
    goal: "Summarize support ticket.",
    context: {
      longHistory: "old context ".repeat(400),
      latest: "Customer cannot log in.",
    },
    budget: {
      maxInputTokens: 120,
    },
  }));

  const { stdout } = await execFileAsync("node", [
    "dist/cli.js",
    "budget",
    "--input",
    inputPath,
    "--format",
    "json",
  ]);
  const result = JSON.parse(stdout);

  assert.equal(result.goal, "Summarize support ticket.");
  assert.equal(result.inputTokens <= 120, true);
  assert.equal(result.savedTokens > 0, true);
});

test("CLI --fail-on-dropped exits with code 2 when context is dropped and 0 otherwise", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nano-agent-cli-drop-"));
  const droppedPath = join(directory, "dropped.json");
  await writeFile(droppedPath, JSON.stringify({
    goal: "Summarize ticket.",
    context: {
      bloated: "filler ".repeat(150),
    },
  }));

  await assert.rejects(
    () => execFileAsync("node", [
      "dist/cli.js",
      "budget",
      "--input",
      droppedPath,
      "--max-input-tokens",
      "40",
      "--fail-on-dropped",
    ]),
    (error) => error.code === 2,
  );

  const cleanPath = join(directory, "clean.json");
  await writeFile(cleanPath, JSON.stringify({
    goal: "Summarize ticket.",
    context: {
      short: "One line.",
    },
  }));

  const { stdout } = await execFileAsync("node", [
    "dist/cli.js",
    "budget",
    "--input",
    cleanPath,
    "--max-input-tokens",
    "200",
    "--fail-on-dropped",
    "--format",
    "json",
  ]);
  const result = JSON.parse(stdout);
  assert.equal(result.dropped.length, 0);
});

test("CLI --fail-on-naive-over-budget exits with code 2 when originalTokens exceeds budget", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nano-agent-cli-naive-"));
  const inputPath = join(directory, "naive.json");
  await writeFile(inputPath, JSON.stringify({
    goal: "Answer question.",
    context: {
      history: "old context ".repeat(100),
    },
  }));

  await assert.rejects(
    () => execFileAsync("node", [
      "dist/cli.js",
      "budget",
      "--input",
      inputPath,
      "--max-input-tokens",
      "50",
      "--fail-on-naive-over-budget",
    ]),
    (error) => error.code === 2,
  );
});

test("CLI supports --prompt-layout cache-aware and --context-ranking length", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nano-agent-cli-opts-"));
  const inputPath = join(directory, "opts.json");
  await writeFile(inputPath, JSON.stringify({
    goal: "Debug deployment error.",
    instructions: ["Be concise."],
    context: {
      note: "short",
      deploymentError: "deployment error stack trace with details ".repeat(5),
    },
  }));

  const { stdout } = await execFileAsync("node", [
    "dist/cli.js",
    "budget",
    "--input",
    inputPath,
    "--max-input-tokens",
    "35",
    "--prompt-layout",
    "cache-aware",
    "--context-ranking",
    "length",
    "--format",
    "json",
  ]);
  const result = JSON.parse(stdout);
  assert.equal(result.layout, "cache-aware");
  assert.equal(result.kept.includes("context:note"), true);
  assert.equal(result.messages[0].content.startsWith("Instruction:"), true);
});
