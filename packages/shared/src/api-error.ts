// Every error the API returns has this shape, so the web app handles errors one way.
//   error:   machine-readable code, e.g. "validation", "not_found", "internal"
//   message: human-readable summary (optional)
//   issues:  per-field messages for validation errors, keyed by field path ("items.0.amount")
export type ApiError = {
  error: string;
  message?: string;
  issues?: Record<string, string[]>;
};

// Groups a Zod error's issues by field into the `issues` shape above. The API's validation pipe
// and the web app's forms both use it, so a field's errors look the same wherever they come from.
export function issuesByField(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string[]> {
  const byField: Record<string, string[]> = {};
  for (const issue of issues) {
    const field = issue.path.map(String).join(".") || "_root";
    (byField[field] ??= []).push(issue.message);
  }
  return byField;
}
