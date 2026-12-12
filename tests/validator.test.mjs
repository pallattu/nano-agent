import assert from "node:assert/strict";
import test from "node:test";
import {
  createJsonSchemaValidator,
  createMockModel,
  createNanoAgent,
  validateJsonSchema,
} from "../dist/index.js";

const ticketSchema = {
  type: "object",
  required: ["category", "priority", "tags"],
  additionalProperties: false,
  properties: {
    category: { type: "string", enum: ["billing", "access", "bug"] },
    priority: { type: "integer", minimum: 1, maximum: 5 },
    tags: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: { type: "string", minLength: 2, pattern: "^[a-z-]+$" },
    },
    escalated: { type: "boolean" },
  },
};

test("validateJsonSchema validates valid objects and reports descriptive failures", () => {
  assert.deepEqual(validateJsonSchema({
    category: "access",
    priority: 1,
    tags: ["sso", "enterprise"],
    escalated: true,
  }, ticketSchema), { ok: true });

  const missing = validateJsonSchema({ category: "access", tags: ["sso"] }, ticketSchema);
  assert.equal(missing.ok, false);
  assert.match(missing.reason ?? "", /priority/);

  const extra = validateJsonSchema({
    category: "access",
    priority: 2,
    tags: ["sso"],
    unexpected: 123,
  }, ticketSchema);
  assert.equal(extra.ok, false);
  assert.match(extra.reason ?? "", /unexpected/);

  const badInt = validateJsonSchema({
    category: "access",
    priority: 1.5,
    tags: ["sso"],
  }, ticketSchema);
  assert.equal(badInt.ok, false);

  const badItem = validateJsonSchema({
    category: "bug",
    priority: 3,
    tags: ["BAD TAG"],
  }, ticketSchema);
  assert.equal(badItem.ok, false);
  assert.match(badItem.reason ?? "", /\$\.tags\[0\]/);
});

test("validateJsonSchema supports const, union types, and schema additionalProperties", () => {
  const schema = {
    type: "object",
    required: ["version", "meta"],
    properties: {
      version: { const: 2 },
      note: { type: ["string", "null"] },
      meta: {
        type: "object",
        additionalProperties: { type: "number", minimum: 0 },
      },
    },
  };

  assert.deepEqual(validateJsonSchema({
    version: 2,
    note: null,
    meta: { latencyMs: 12.5 },
  }, schema), { ok: true });

  assert.equal(validateJsonSchema({
    version: 1,
    meta: {},
  }, schema).ok, false);

  assert.equal(validateJsonSchema({
    version: 2,
    meta: { bad: -1 },
  }, schema).ok, false);
});

test("createJsonSchemaValidator parses fenced JSON and drives cheap-to-strong escalation", async () => {
  const validator = createJsonSchemaValidator(ticketSchema);

  const fencedValid = await validator({
    text: "```json\n{\"category\":\"access\",\"priority\":1,\"tags\":[\"sso\"]}\n```",
  });
  assert.equal(fencedValid.ok, true);

  const strictValidator = createJsonSchemaValidator(ticketSchema, { extractJson: false });
  const fencedRejected = await strictValidator({
    text: "```json\n{\"category\":\"access\",\"priority\":1,\"tags\":[\"sso\"]}\n```",
  });
  assert.equal(fencedRejected.ok, false);

  const agent = createNanoAgent({
    budget: { maxInputTokens: 200 },
    models: {
      cheap: createMockModel({
        name: "cheap",
        response: "{\"category\":\"unknown\",\"priority\":1,\"tags\":[\"sso\"]}",
      }),
      strong: createMockModel({
        name: "strong",
        response: "{\"category\":\"access\",\"priority\":1,\"tags\":[\"sso\"]}",
      }),
    },
    validator,
  });

  const result = await agent.run({
    goal: "Classify support ticket.",
    context: { ticket: "SSO login loop." },
  });

  assert.equal(result.report.modelUsed, "strong");
  assert.equal(result.report.escalated, true);
  assert.equal(result.report.validation?.ok, true);
});
