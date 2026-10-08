// Every error the API returns has this shape, so the web app handles errors one way.
//   error:   machine-readable code, e.g. "validation", "not_found", "internal"
//   message: human-readable summary (optional)
//   issues:  per-field messages for validation errors, keyed by field path ("items.0.amount")
export type ApiError = {
  error: string;
  message?: string;
  issues?: Record<string, string[]>;
};
