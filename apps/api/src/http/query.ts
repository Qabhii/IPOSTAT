/**
 * Strict query-string validation with Zod. Unknown, duplicated or malformed
 * parameters are rejected with 400 invalid-query; issues report the parameter
 * name and a code, never the submitted value.
 */
import { z } from "zod";
import { HttpProblem, type ValidationIssue } from "./problem.ts";

/** Schema for a route that accepts no query parameters at all. */
export const noQuery = z.object({}).strict();

export function parseQuery<T extends z.ZodType>(schema: T, query: unknown): z.infer<T> {
  // Fastify represents a repeated parameter as an array; treat it as a
  // duplicate, which the contract defines as invalid.
  if (query && typeof query === "object") {
    const duplicates: ValidationIssue[] = Object.entries(query as Record<string, unknown>)
      .filter(([, value]) => Array.isArray(value))
      .map(([param]) => ({ param: safeParamName(param), code: "duplicate" }));
    if (duplicates.length > 0) throw new HttpProblem("invalid-query", { errors: duplicates });
  }
  const result = schema.safeParse(query ?? {});
  if (result.success) return result.data;
  throw new HttpProblem("invalid-query", { errors: toIssues(result.error) });
}

function toIssues(error: z.ZodError): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) issues.push({ param: safeParamName(key), code: "unknown" });
    } else {
      issues.push({ param: safeParamName(issue.path.map(String).join(".")), code: issue.code });
    }
  }
  return issues;
}

/** Parameter names are echoed back, so bound and sanitize them. */
function safeParamName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_.[\]-]/g, "_").slice(0, 40);
  return cleaned === "" ? "_" : cleaned;
}
