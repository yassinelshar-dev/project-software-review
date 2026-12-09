import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Form fields with a label, an optional hint and an inline error (GEN-02,
 * ACC-01). Pass `error` from ApiError.fieldErrors[name] or your own checks.
 */

const control =
  "block w-full rounded-lg border bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-400 transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-ink-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-page disabled:text-ink-500";

interface WrapperProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
}

function FieldWrapper({ id, label, hint, error, required, children }: WrapperProps) {
  return (
    <div className="group space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink-700 transition-colors duration-200 group-focus-within:text-brand-700">
        {label}
        {required && <span className="ml-0.5 text-danger-600" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p key={error} id={`${id}-error`} className="animate-nudge text-sm text-danger-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

interface TextFieldProps extends Omit<ComponentProps<"input">, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
}

export function TextField({ label, hint, error, required, className, ...rest }: TextFieldProps) {
  const id = useId();
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} required={required}>
      <input
        id={id}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(control, "h-10", error ? "border-danger-600" : "border-line-strong", className)}
        {...rest}
      />
    </FieldWrapper>
  );
}

interface TextAreaFieldProps extends Omit<ComponentProps<"textarea">, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
}

export function TextAreaField({ label, hint, error, required, className, rows = 4, ...rest }: TextAreaFieldProps) {
  const id = useId();
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        rows={rows}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(control, "py-2", error ? "border-danger-600" : "border-line-strong", className)}
        {...rest}
      />
    </FieldWrapper>
  );
}

interface SelectFieldProps extends Omit<ComponentProps<"select">, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  options: { value: string; label: string }[];
  /** Adds an empty first option with this text. */
  placeholder?: string;
}

export function SelectField({ label, hint, error, required, options, placeholder, className, ...rest }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} required={required}>
      <select
        id={id}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(control, "h-10", error ? "border-danger-600" : "border-line-strong", className)}
        {...rest}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  );
}

interface CheckboxFieldProps extends Omit<ComponentProps<"input">, "id" | "type"> {
  label: ReactNode;
  error?: string;
}

export function CheckboxField({ label, error, className, ...rest }: CheckboxFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className="flex items-start gap-2">
        <input
          id={id}
          type="checkbox"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn("mt-0.5 h-4 w-4 rounded border-line-strong accent-brand-600 transition-transform active:scale-90", className)}
          {...rest}
        />
        <label htmlFor={id} className="text-sm text-ink-700">
          {label}
        </label>
      </div>
      {error && (
        <p key={error} id={`${id}-error`} className="animate-nudge text-sm text-danger-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
