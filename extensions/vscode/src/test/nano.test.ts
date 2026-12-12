import assert from "node:assert/strict";
import test from "node:test";
import { analyzeText, compactPacketJson, createFixture } from "../nano.js";

test("analyzeText returns a budget report for prompt text", () => {
  const result = analyzeText([
    "Goal: answer refund request",
    "",
    "Latest request: customer was charged twice.",
    "",
    "Old context: " + "irrelevant old chat ".repeat(100),
  ].join("\n"), {
    maxInputTokens: 80,
  });

  assert.equal(result.inputTokens <= 80, true);
  assert.equal(result.originalTokens > result.inputTokens, true);
  assert.equal(result.dropped.length > 0, true);
});

test("compactPacketJson emits parseable packet", () => {
  const result = analyzeText("Goal: summarize\n\nContext: short", {
    maxInputTokens: 120,
  });
  const packet = JSON.parse(compactPacketJson(result));

  assert.equal(packet.goal.startsWith("Goal"), true);
  assert.equal(Array.isArray(packet.messages), true);
});

test("createFixture wraps prompt text for nano-agent benchmark fixtures", () => {
  const fixture = JSON.parse(createFixture("Goal: answer\n\nPolicy: keep it short", 100, "sample"));

  assert.equal(fixture.name, "sample");
  assert.equal(fixture.budget, 100);
  assert.equal(fixture.input.goal.startsWith("Goal"), true);
});

test("analyzeText supports semantic vs length contextRanking", () => {
  const prompt = [
    "Debug the Cloudflare crypto import deployment failure.",
    "",
    "note:\nLunch menu.",
    "",
    "deploymentError:\nCloudflare Pages Function failed with Uncaught Error: No such module node:crypto imported from functionsWorker.js.",
  ].join("\n");

  const semantic = analyzeText(prompt, {
    maxInputTokens: 70,
    contextRanking: "semantic",
  });
  assert.equal(semantic.kept.includes("context:deploymentError"), true);
  assert.equal(semantic.dropped.includes("context:note"), true);

  const byLength = analyzeText(prompt, {
    maxInputTokens: 70,
    contextRanking: "length",
  });
  assert.equal(byLength.kept.includes("context:note"), true);
  assert.equal(byLength.dropped.includes("context:deploymentError"), true);
});

test("analyzeText supports cache-aware promptLayout in reports and JSON", () => {
  const result = analyzeText([
    "Classify the support ticket.",
    "",
    "ticket: Customer cannot access admin dashboard after SSO migration.",
  ].join("\n"), {
    maxInputTokens: 200,
    promptLayout: "cache-aware",
  });

  assert.equal(result.layout, "cache-aware");
  assert.equal(result.messages[0].content.startsWith("Instruction:"), true);
  assert.equal(result.messages[1].content.startsWith("Goal:"), true);

  const packet = JSON.parse(compactPacketJson(result));
  assert.equal(packet.layout, "cache-aware");
});
