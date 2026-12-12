import assert from "node:assert/strict";
import test from "node:test";
import { buildNanoContext, createNanoMemory, estimateTokens, trimToTokens } from "../dist/index.js";

test("buildNanoContext keeps goal and drops low-priority bloated context under budget", () => {
  const largePolicy = Array.from({ length: 100 }, (_, index) => `Long policy example ${index}`).join("\n");
  const context = buildNanoContext({
    goal: "Answer refund question.",
    instructions: "Be concise.",
    context: {
      largePolicy,
      latestMessage: "Customer was charged twice.",
    },
    memory: {
      constraints: ["Refunds over $100 need approval."],
    },
  }, {
    budget: { maxInputTokens: 120 },
    memory: createNanoMemory(),
    maxRecentMessages: 2,
  });

  assert.equal(context.inputTokens <= 120, true);
  assert.equal(context.kept.some((item) => item.startsWith("goal")), true);
  assert.equal(context.savedTokens > 0, true);
  assert.equal(context.dropped.some((item) => item.includes("largePolicy")), true);
});

test("estimateTokens returns stable positive estimates for text", () => {
  assert.equal(estimateTokens(""), 0);
  assert.equal(estimateTokens("hello") > 0, true);
  assert.equal(estimateTokens("hello ".repeat(100)) > estimateTokens("hello"), true);
});

test("trimToTokens never exceeds maxTokens even on tight budgets", () => {
  const longText = Array.from({ length: 40 }, (_, index) => `word${index}`).join(" ");
  for (const limit of [2, 3, 5, 10, 20]) {
    const trimmed = trimToTokens(longText, limit);
    assert.equal(estimateTokens(trimmed) <= limit, true, `Expected <= ${limit} tokens, got ${estimateTokens(trimmed)}`);
  }
});

test("buildNanoContext includes dropped history messages in originalTokens and savedTokens", () => {
  const droppedMsg1 = { role: "user", content: "Old question about billing and account settings from last month." };
  const droppedMsg2 = { role: "assistant", content: "Old answer explaining legacy billing details and plan limits." };
  const recentMsg = { role: "user", content: "Current SSO error." };

  const packet = buildNanoContext({
    goal: "Fix SSO error.",
    messages: [droppedMsg1, droppedMsg2, recentMsg],
  }, {
    budget: { maxInputTokens: 200 },
    maxRecentMessages: 1,
  });

  const expectedDroppedTokens = estimateTokens(droppedMsg1.content) + estimateTokens(droppedMsg2.content);
  assert.equal(packet.originalTokens, packet.inputTokens + expectedDroppedTokens);
  assert.equal(packet.savedTokens, expectedDroppedTokens);
  assert.equal(packet.dropped.length, 1);
});

test("semantic context ranking keeps relevant entries ahead of shorter noise", () => {
  const input = {
    goal: "Debug the Cloudflare crypto import deployment failure.",
    context: {
      note: "Lunch menu.",
      deploymentError: "Cloudflare Pages Function failed with Uncaught Error: No such module node:crypto imported from functionsWorker.js.",
    },
  };

  const semanticPacket = buildNanoContext(input, {
    budget: { maxInputTokens: 38 },
  });

  assert.equal(semanticPacket.kept.includes("context:deploymentError"), true);
  assert.equal(semanticPacket.dropped.includes("context:note"), true);

  const lengthPacket = buildNanoContext(input, {
    budget: { maxInputTokens: 38 },
    contextRanking: "length",
  });

  assert.equal(lengthPacket.kept.includes("context:note"), true);
  assert.equal(lengthPacket.dropped.includes("context:deploymentError"), true);
});

test("custom contextRanking function controls context selection order", () => {
  const packet = buildNanoContext({
    goal: "Answer ticket.",
    context: {
      alpha: "short value",
      beta: "longer context entry prioritized by custom ranker",
    },
  }, {
    budget: { maxInputTokens: 22 },
    contextRanking: (entry) => (entry.key === "beta" ? 100 : 1),
  });

  assert.equal(packet.kept.includes("context:beta"), true);
  assert.equal(packet.dropped.includes("context:alpha"), true);
});

test("cache-aware prompt layout places stable prefix before dynamic entries without changing budget selection", () => {
  const sharedInput = {
    goal: "Classify support ticket.",
    instructions: ["Return JSON only."],
    memory: {
      constraints: ["Always require manager approval over $100."],
    },
    context: {
      policyManual: "Refunds follow standard tier rules.",
      accountTier: "enterprise",
      ticketDetails: "Customer cannot access admin panel.",
    },
    messages: [
      { role: "user", content: "Help with admin access." },
    ],
    stableContextKeys: ["policyManual", "accountTier"],
  };

  const priorityPacket = buildNanoContext(sharedInput, {
    budget: { maxInputTokens: 400 },
    promptLayout: "priority",
  });
  const cachePacket = buildNanoContext(sharedInput, {
    budget: { maxInputTokens: 400 },
    promptLayout: "cache-aware",
  });

  assert.equal(priorityPacket.layout, "priority");
  assert.equal(cachePacket.layout, "cache-aware");
  assert.equal(cachePacket.inputTokens, priorityPacket.inputTokens);
  assert.deepEqual([...cachePacket.kept].sort(), [...priorityPacket.kept].sort());

  const contents = cachePacket.messages.map((message) => message.content);
  assert.equal(contents[0].startsWith("Instruction:"), true);
  assert.equal(contents[1].startsWith("Constraints:"), true);
  assert.equal(contents[2].startsWith("Context: accountTier"), true);
  assert.equal(contents[3].startsWith("Context: policyManual"), true);
  assert.equal(contents[4].startsWith("Goal:"), true);
  assert.equal(contents[5].startsWith("Context: ticketDetails"), true);
  assert.equal(contents[6], "Help with admin access.");
});

test("reserveOutputTokens reduces available input budget", () => {
  const packet = buildNanoContext({
    goal: "Summarize.",
    context: {
      extra: "detail ".repeat(30),
    },
  }, {
    budget: {
      maxInputTokens: 40,
      reserveOutputTokens: 25,
    },
  });

  assert.equal(packet.inputTokens <= 15, true);
  assert.equal(packet.dropped.includes("context:extra"), true);
});
