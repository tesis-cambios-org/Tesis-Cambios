import { useState, type FormEvent } from 'react';
import { demonstrationFormSchema } from '@el-flaco/contracts';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { speciesOptions } from './reference-data';

export function ReferenceForm() {
  const [errors, setErrors] = useState<{ petName?: string; species?: string }>({});
  const [checked, setChecked] = useState(false);
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = demonstrationFormSchema.safeParse(Object.fromEntries(new FormData(form)));
    setChecked(result.success);
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      setErrors({ petName: fieldErrors.petName?.[0], species: fieldErrors.species?.[0] });
      const fieldName = result.error.issues[0]?.path[0];
      if (typeof fieldName === 'string')
        (form.elements.namedItem(fieldName) as HTMLElement | null)?.focus();
    } else setErrors({});
  }
  return (
    <form
      onSubmit={validate}
      noValidate
      onChange={() => setChecked(false)}
      className="reference-form"
    >
      <p className="muted">
        Ejemplo de controles y validación. No registra mascotas ni envía datos.
      </p>
      {Object.values(errors).some(Boolean) ? (
        <Notice tone="error">Revisa los campos indicados para continuar.</Notice>
      ) : null}
      <div className="form-grid">
        <FormField
          name="petName"
          label="Nombre de ejemplo"
          placeholder="Por ejemplo, Canela"
          required
          maxLength={80}
          autoComplete="off"
          error={errors.petName}
        />
        <SelectField name="species" label="Especie" required defaultValue="" error={errors.species}>
          <option value="" disabled>
            Selecciona una especie
          </option>
          {speciesOptions.map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>
      <div>
        <Button type="submit">Comprobar campos</Button>
      </div>
      {checked ? (
        <Notice tone="success">
          Revisión local completada. Los datos no se han guardado ni enviado.
        </Notice>
      ) : null}
    </form>
  );
}
