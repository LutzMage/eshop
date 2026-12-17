import { type ChangeEvent, useState } from 'react';
import { flushSync } from 'react-dom';

type Errors<F> = Partial<Record<keyof F, string>>;

/**
 * A checkout form's fields and their messages. A field is checked when it loses focus (once
 * something is typed), its message goes away as soon as it is fixed, and `checkAll` checks
 * every field on Continue.
 */
export function useFieldChecks<F extends Record<string, string>>(
  initial: F,
  validate: (fields: F) => Errors<F>,
  format: Partial<Record<keyof F, (value: string) => string>> = {},
) {
  const [fields, setFields] = useState(initial);
  const [errors, setErrors] = useState<Errors<F>>({});

  const field = (name: keyof F) => ({
    value: fields[name],
    error: errors[name],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const next = { ...fields, [name]: format[name]?.(event.target.value) ?? event.target.value };
      setFields(next);
      if (errors[name]) setErrors({ ...errors, [name]: validate(next)[name] });
    },
    onBlur: () => {
      if (fields[name]) setErrors({ ...errors, [name]: validate(fields)[name] });
    },
  });

  /** Shows every message and focuses the first invalid field in `form`; true when all pass. */
  const checkAll = (form: HTMLFormElement) => {
    const found = validate(fields);
    flushSync(() => setErrors(found));
    // Fields are in form order, so the first marked one is the first to fix.
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    return Object.keys(found).length === 0;
  };

  return { fields, field, checkAll };
}
