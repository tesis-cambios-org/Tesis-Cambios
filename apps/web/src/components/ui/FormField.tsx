import {
  useId,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  type ReactNode,
} from 'react';

type FieldProps = { label: string; hint?: string; error?: string };
export function TextareaField({
  label,
  hint,
  error,
  id: suppliedId,
  ...props
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const generatedId = useId(),
    id = suppliedId ?? generatedId;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {props.required ? ' (obligatorio)' : ''}
      </label>
      {hint ? (
        <p className="field-hint" id={id + '-hint'}>
          {hint}
        </p>
      ) : null}
      <textarea
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [hint ? id + '-hint' : '', error ? id + '-error' : ''].filter(Boolean).join(' ') ||
          undefined
        }
      />
      {error ? (
        <p className="field-error" id={id + '-error'}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
export function FormField({
  label,
  hint,
  error,
  trailingControl,
  id: suppliedId,
  ...props
}: FieldProps & InputHTMLAttributes<HTMLInputElement> & { trailingControl?: ReactNode }) {
  const generated = useId();
  const id = suppliedId ?? generated;
  const description =
    [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="form-field">
      <label htmlFor={id}>
        {label}
        {props.required ? <span className="required-text"> (obligatorio)</span> : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      <div className={trailingControl ? 'input-control input-control--action' : 'input-control'}>
        <input
          {...props}
          id={id}
          aria-describedby={description}
          aria-invalid={error ? true : undefined}
        />
        {trailingControl}
      </div>
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
export function SelectField({
  label,
  hint,
  error,
  id: suppliedId,
  children,
  ...props
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  const generated = useId();
  const id = suppliedId ?? generated;
  const description =
    [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="form-field">
      <label htmlFor={id}>
        {label}
        {props.required ? <span className="required-text"> (obligatorio)</span> : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      <select
        {...props}
        id={id}
        aria-describedby={description}
        aria-invalid={error ? true : undefined}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
