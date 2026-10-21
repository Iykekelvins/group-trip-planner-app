import type { ApiError } from "@trip/shared";

// What a form shows when the API says no. With per-field issues, the form shows them under its
// fields, so the API's generic "Some fields are invalid" would only repeat them. Issues for fields
// the form doesn't have are shown as the message instead (their own words, not the generic ones).
export function refusal(error: ApiError, fallback: string, shown: (field: string) => boolean) {
  const issues = error.issues ?? {};
  const unshown = Object.entries(issues).flatMap(([field, messages]) => (shown(field) ? [] : messages));
  if (Object.keys(issues).length > 0 && unshown.length === 0) return { issues, message: undefined };
  return { issues, message: unshown.length > 0 ? unshown.join(". ") : (error.message ?? fallback) };
}

// The fields a form shows errors under: `among("name", "email")`.
export const among =
  (...fields: string[]) =>
  (field: string) =>
    fields.includes(field);
