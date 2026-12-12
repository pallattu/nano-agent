import type { NanoValidationResult, NanoValidator } from "./types.js";

export type JsonSchemaType = "string" | "number" | "integer" | "boolean" | "object" | "array" | "null";

export type JsonSchema = {
  type?: JsonSchemaType | JsonSchemaType[];
  enum?: unknown[];
  const?: unknown;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minimum?: number;
  maximum?: number;
};

export type JsonSchemaValidatorOptions = {
  extractJson?: boolean;
};

/** Build a NanoValidator that parses response JSON and validates it against a JSON Schema. */
export function createJsonSchemaValidator(
  schema: JsonSchema,
  options: JsonSchemaValidatorOptions = {},
): NanoValidator {
  const extractJson = options.extractJson ?? true;

  return (response) => {
    const rawText = extractJson ? stripJsonFence(response.text) : response.text.trim();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        reason: `Response is not valid JSON: ${detail}`,
      };
    }

    return validateJsonSchema(parsed, schema);
  };
}

/** Validate a parsed JavaScript value against a subset of JSON Schema. */
export function validateJsonSchema(
  value: unknown,
  schema: JsonSchema,
  path = "$",
): NanoValidationResult {
  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!allowed.some((item) => matchesType(value, item))) {
      return {
        ok: false,
        reason: `${path}: expected type ${allowed.join(" | ")}, received ${describeType(value)}.`,
      };
    }
  }

  if ("const" in schema && !deepEqual(value, schema.const)) {
    return {
      ok: false,
      reason: `${path}: expected constant value ${JSON.stringify(schema.const)}.`,
    };
  }

  if (schema.enum !== undefined && !schema.enum.some((option) => deepEqual(value, option))) {
    return {
      ok: false,
      reason: `${path}: value must be one of ${schema.enum.map((item) => JSON.stringify(item)).join(", ")}.`,
    };
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      return {
        ok: false,
        reason: `${path}: string length ${value.length} is less than minLength ${schema.minLength}.`,
      };
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      return {
        ok: false,
        reason: `${path}: string length ${value.length} exceeds maxLength ${schema.maxLength}.`,
      };
    }
    if (schema.pattern !== undefined) {
      const regex = new RegExp(schema.pattern);
      if (!regex.test(value)) {
        return {
          ok: false,
          reason: `${path}: string does not match pattern ${schema.pattern}.`,
        };
      }
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      return {
        ok: false,
        reason: `${path}: number ${value} is less than minimum ${schema.minimum}.`,
      };
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      return {
        ok: false,
        reason: `${path}: number ${value} exceeds maximum ${schema.maximum}.`,
      };
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      return {
        ok: false,
        reason: `${path}: array length ${value.length} is less than minItems ${schema.minItems}.`,
      };
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      return {
        ok: false,
        reason: `${path}: array length ${value.length} exceeds maxItems ${schema.maxItems}.`,
      };
    }
    if (schema.items !== undefined) {
      for (let index = 0; index < value.length; index += 1) {
        const result = validateJsonSchema(value[index], schema.items, `${path}[${index}]`);
        if (!result.ok) return result;
      }
    }
  }

  if (isPlainObject(value)) {
    const properties = schema.properties ?? {};
    if (schema.required !== undefined) {
      for (const key of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, key) || value[key] === undefined) {
          return {
            ok: false,
            reason: `${path}: missing required property "${key}".`,
          };
        }
      }
    }

    for (const [key, propValue] of Object.entries(value)) {
      if (Object.prototype.hasOwnProperty.call(properties, key)) {
        const result = validateJsonSchema(propValue, properties[key], `${path}.${key}`);
        if (!result.ok) return result;
      } else if (schema.additionalProperties === false) {
        return {
          ok: false,
          reason: `${path}: unexpected additional property "${key}".`,
        };
      } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        const result = validateJsonSchema(propValue, schema.additionalProperties, `${path}.${key}`);
        if (!result.ok) return result;
      }
    }
  }

  return { ok: true };
}

function stripJsonFence(text: string): string {
  const trimmed = String(text ?? "").trim();
  const match = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  return match ? match[1].trim() : trimmed;
}

function matchesType(value: unknown, expected: JsonSchemaType): boolean {
  switch (expected) {
    case "null":
      return value === null;
    case "array":
      return Array.isArray(value);
    case "object":
      return isPlainObject(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
  }
}

function describeType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number" && Number.isInteger(value)) return "integer";
  return typeof value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== typeof right || left === null || right === null) return false;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]));
  }
  return false;
}
