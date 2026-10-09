import type { ComponentProps } from "react";

type FieldProps = ComponentProps<"input"> & { label: string; name: string; errors?: string[]; hint?: string };

// A labelled input with its errors (from the shared Zod schemas or the API's `issues`) underneath,
// linked by aria-describedby so screen readers read them with the field.
export function Field({ label, name, errors, hint, className = "", ...input }: FieldProps) {
  const describedBy = [hint && `${name}-hint`, errors && `${name}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${name}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {/* text-base (16px) stops iOS Safari zooming in when the input is focused. */}
      <input
        id={name}
        name={name}
        aria-invalid={errors ? true : undefined}
        aria-describedby={describedBy}
        className={`h-12 rounded-xl border border-border bg-surface px-3.5 text-base text-text outline-none transition-[border-color,box-shadow] placeholder:text-muted focus:border-primary focus:ring-3 focus:ring-primary-soft aria-invalid:border-danger aria-invalid:focus:ring-danger-soft ${className}`}
        {...input}
      />
      {errors && (
        <p id={`${name}-error`} className="text-sm font-medium text-danger">
          {errors.join(". ")}
        </p>
      )}
    </div>
  );
}
