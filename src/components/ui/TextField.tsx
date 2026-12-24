import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/cn';

/** Shared look of text inputs, selects and text areas. */
export function inputClassName(hasError = false, className?: string): string {
  return cn(
    'block min-h-11 w-full rounded-lg border bg-card px-3 text-base text-foreground shadow-sm transition-colors',
    'placeholder:text-muted-foreground/80 focus:outline-2 focus:outline-offset-0 sm:text-sm',
    'disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground',
    hasError ? 'border-danger focus:outline-danger' : 'border-input focus:outline-ring',
    className,
  );
}

interface FieldChrome {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Shown after the label in muted text, e.g. "optional". */
  labelNote?: string;
}

/** Label, control, then the error (or hint) linked by aria-describedby. */
function Field({
  id,
  label,
  labelNote,
  error,
  hint,
  className,
  children,
}: FieldChrome & { id: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
        {label}
        {labelNote && <span className="font-normal text-muted-foreground"> ({labelNote})</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <div id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string, hint?: ReactNode): string | undefined {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement>, FieldChrome {
  /** Text or an icon shown inside the field on the left (e.g. a currency or search icon). */
  leading?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, labelNote, error, hint, id, className, leading, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field id={inputId} label={label} labelNote={labelNote} error={error} hint={hint} className={className}>
      <div className="relative">
        {leading && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground [&_svg]:size-4">
            {leading}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error, hint)}
          className={inputClassName(Boolean(error), leading ? 'pl-9' : undefined)}
          {...rest}
        />
      </div>
    </Field>
  );
});

export const PasswordField = forwardRef<HTMLInputElement, Omit<TextFieldProps, 'type' | 'leading'>>(function PasswordField(
  { label, labelNote, error, hint, id, className, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  return (
    <Field id={inputId} label={label} labelNote={labelNote} error={error} hint={hint} className={className}>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error, hint)}
          className={inputClassName(Boolean(error), 'pr-12')}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
    </Field>
  );
});

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement>, FieldChrome {}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, labelNote, error, hint, id, className, children, ...rest },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <Field id={selectId} label={label} labelNote={labelNote} error={error} hint={hint} className={className}>
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(selectId, error, hint)}
        className={inputClassName(Boolean(error), 'pr-8')}
        {...rest}
      >
        {children}
      </select>
    </Field>
  );
});

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldChrome {}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField(
  { label, labelNote, error, hint, id, className, rows = 3, ...rest },
  ref,
) {
  const generatedId = useId();
  const areaId = id ?? generatedId;
  return (
    <Field id={areaId} label={label} labelNote={labelNote} error={error} hint={hint} className={className}>
      <textarea
        ref={ref}
        id={areaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(areaId, error, hint)}
        className={inputClassName(Boolean(error), 'py-2.5')}
        {...rest}
      />
    </Field>
  );
});
