import { createNanoMemory, memoryToText, mergeMemory, summarizeMessages } from "./memory.js";
import { rankContextEntries } from "./ranking.js";
import { estimateTokens as defaultEstimateTokens, trimToTokens } from "./tokenizer.js";
import type {
  NanoAgentConfig,
  NanoContextEntry,
  NanoContextInput,
  NanoContextPacket,
  NanoModelMessage,
  NanoPromptLayout,
} from "./types.js";

type CandidateKind = "goal" | "instruction" | "memory" | "recent-message" | "context";

type Candidate = {
  label: string;
  kind: CandidateKind;
  contextKey?: string;
  order: number;
  priority: number;
  message: NanoModelMessage;
};

type SelectedCandidate = {
  candidate: Candidate;
  message: NanoModelMessage;
};

export function buildNanoContext(
  input: NanoContextInput,
  config: Pick<
    NanoAgentConfig,
    "budget" | "memory" | "maxRecentMessages" | "estimateTokens" | "contextRanking" | "promptLayout" | "stableContextKeys"
  >,
): NanoContextPacket {
  validateInput(input);
  validateBudget(config.budget.maxInputTokens);

  const estimate = config.estimateTokens ?? defaultEstimateTokens;
  const memory = mergeMemory(createNanoMemory(config.memory), input.memory);
  const memoryText = memoryToText(memory);
  const recent = summarizeMessages(input.messages, config.maxRecentMessages ?? 6);
  const instructions = normalizeInstructions(input.instructions);
  const rawContextEntries = flattenContext(input.context);
  const query = buildRelevanceQuery(input.goal, instructions, memoryText, recent.recent);
  const contextEntries = rankContextEntries(rawContextEntries, query, config.contextRanking ?? "semantic");

  let order = 0;
  const candidates: Candidate[] = [
    {
      label: "goal",
      kind: "goal" as const,
      order: order++,
      priority: 100,
      message: {
        role: "system" as const,
        content: `Goal:\n${input.goal}`,
      },
    },
    ...instructions.map((instruction, index) => ({
      label: `instruction:${index + 1}`,
      kind: "instruction" as const,
      order: order++,
      priority: 90,
      message: {
        role: "system" as const,
        content: `Instruction:\n${instruction}`,
      },
    })),
    {
      label: "memory",
      kind: "memory" as const,
      order: order++,
      priority: 80,
      message: {
        role: "system" as const,
        content: memoryText,
      },
    },
    ...recent.recent.map((message, index) => ({
      label: `recent-message:${index + 1}`,
      kind: "recent-message" as const,
      order: order++,
      priority: 70,
      message,
    })),
    ...contextEntries.map((entry, index) => ({
      label: `context:${entry.key}`,
      kind: "context" as const,
      contextKey: entry.key,
      order: order++,
      priority: 60 - index,
      message: {
        role: "user" as const,
        content: `Context: ${entry.key}\n${entry.value}`,
      },
    })),
  ].filter((candidate) => candidate.message.content.trim().length > 0);

  const droppedHistoryTokens = recent.droppedMessages.reduce(
    (sum, message) => sum + estimate(message.content),
    0,
  );
  const originalTokens = candidates.reduce((sum, candidate) => sum + estimate(candidate.message.content), 0)
    + droppedHistoryTokens;
  const budget = Math.max(1, config.budget.maxInputTokens - (config.budget.reserveOutputTokens ?? 0));
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority);
  const selected: SelectedCandidate[] = [];
  const kept: string[] = [];
  const dropped: string[] = [...recent.dropped];
  let inputTokens = 0;

  for (const candidate of sorted) {
    const candidateTokens = estimate(candidate.message.content);
    if (inputTokens + candidateTokens <= budget) {
      selected.push({ candidate, message: candidate.message });
      kept.push(candidate.label);
      inputTokens += candidateTokens;
      continue;
    }

    const remaining = budget - inputTokens;
    if (candidate.priority >= 80 && remaining > 24) {
      const trimmed = trimToTokens(candidate.message.content, remaining, estimate);
      if (trimmed) {
        selected.push({ candidate, message: { ...candidate.message, content: trimmed } });
        kept.push(`${candidate.label}:trimmed`);
        inputTokens += estimate(trimmed);
      } else {
        dropped.push(candidate.label);
      }
    } else {
      dropped.push(candidate.label);
    }
  }

  const layout: NanoPromptLayout = config.promptLayout ?? "priority";
  const stableKeys = new Set([
    ...(config.stableContextKeys ?? []),
    ...(input.stableContextKeys ?? []),
  ]);
  const messages = layout === "cache-aware"
    ? orderCacheAware(selected, stableKeys)
    : selected.map((item) => item.message);

  return {
    goal: input.goal,
    messages,
    layout,
    inputTokens,
    originalTokens,
    savedTokens: Math.max(0, originalTokens - inputTokens),
    savedRatio: originalTokens === 0 ? 0 : Math.max(0, (originalTokens - inputTokens) / originalTokens),
    kept,
    dropped,
    memory,
  };
}

function orderCacheAware(selected: SelectedCandidate[], stableKeys: Set<string>): NanoModelMessage[] {
  const rankForLayout = (candidate: Candidate): number => {
    switch (candidate.kind) {
      case "instruction":
        return 0;
      case "memory":
        return 1;
      case "context":
        return candidate.contextKey && stableKeys.has(candidate.contextKey) ? 2 : 4;
      case "goal":
        return 3;
      case "recent-message":
        return 5;
    }
  };

  return [...selected]
    .sort((a, b) => {
      const rankDiff = rankForLayout(a.candidate) - rankForLayout(b.candidate);
      if (rankDiff !== 0) return rankDiff;
      if (rankForLayout(a.candidate) === 2) {
        return (a.candidate.contextKey ?? "").localeCompare(b.candidate.contextKey ?? "");
      }
      return a.candidate.order - b.candidate.order;
    })
    .map((item) => item.message);
}

function buildRelevanceQuery(
  goal: string,
  instructions: string[],
  memoryText: string,
  recentMessages: NanoModelMessage[],
): string {
  const lastUserMessage = [...recentMessages]
    .reverse()
    .find((message) => message.role === "user")?.content ?? "";
  return [goal, ...instructions, memoryText, lastUserMessage].filter(Boolean).join("\n");
}

function validateInput(input: NanoContextInput): void {
  if (!input || typeof input !== "object") throw new TypeError("Nano context input must be an object.");
  if (typeof input.goal !== "string" || input.goal.trim().length === 0) {
    throw new TypeError("Nano context input goal must be a non-empty string.");
  }
}

function validateBudget(maxInputTokens: number): void {
  if (!Number.isFinite(maxInputTokens) || maxInputTokens <= 0) {
    throw new TypeError("maxInputTokens must be a positive number.");
  }
}

function normalizeInstructions(instructions: NanoContextInput["instructions"]): string[] {
  if (instructions === undefined) return [];
  if (typeof instructions === "string") return [instructions].filter((item) => item.trim().length > 0);
  if (!Array.isArray(instructions)) throw new TypeError("instructions must be a string or string array.");
  return instructions.map((item) => String(item).trim()).filter(Boolean);
}

function flattenContext(context: NanoContextInput["context"]): NanoContextEntry[] {
  if (context === undefined) return [];
  if (!context || typeof context !== "object" || Array.isArray(context)) {
    throw new TypeError("context must be an object when provided.");
  }
  return Object.entries(context)
    .map(([key, value]) => ({
      key,
      value: typeof value === "string" ? value : JSON.stringify(value, null, 2),
    }))
    .filter((entry) => entry.value !== undefined && entry.value.length > 0);
}
