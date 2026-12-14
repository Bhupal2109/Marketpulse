import { useEffect, useRef, useState } from 'react';

const EDITABLE_FIELDS = [
  ['website', 'Website', 2048],
  ['industry', 'Industry', 120],
  ['companySize', 'Company size', 64],
  ['location', 'Location', 200],
];

function initialValues(company) {
  return {
    name: company?.name ?? '',
    website: company?.website ?? '',
    industry: company?.industry ?? '',
    companySize: company?.companySize ?? '',
    location: company?.location ?? '',
    description: company?.description ?? '',
    intentScore: '',
  };
}

function validate(values, mode) {
  const errors = {};
  const name = values.name.trim();

  if (!name) errors.name = 'Company name is required.';
  else if (name.length > 200) errors.name = 'Company name must be 200 characters or fewer.';

  for (const [field, label, maxLength] of EDITABLE_FIELDS) {
    if (values[field].length > maxLength) {
      errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    }
  }
  if (values.description.length > 5000) {
    errors.description = 'Description must be 5000 characters or fewer.';
  }
  if (mode === 'create' && values.intentScore !== '') {
    const score = Number(values.intentScore);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      errors.intentScore = 'Intent score must be between 0 and 100.';
    }
  }
  return errors;
}

function CompanyFormDialog({ mode, company, saving, error, onClose, onSubmit }) {
  const [values, setValues] = useState(() => initialValues(company));
  const [fieldErrors, setFieldErrors] = useState({});
  const nameInput = useRef(null);
  const isEditing = mode === 'edit';

  useEffect(() => {
    nameInput.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = event => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, saving]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues(current => ({ ...current, [name]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validate(values, mode);
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = { name: values.name.trim() };
    for (const [field] of EDITABLE_FIELDS) {
      if (isEditing || values[field].trim()) payload[field] = values[field].trim();
    }
    if (isEditing) {
      payload.description = values.description.trim();
    } else {
      if (values.description.trim()) payload.description = values.description.trim();
      if (values.intentScore !== '') payload.intentScore = Number(values.intentScore);
    }
    onSubmit(payload);
  }

  function renderInput(field, label, maxLength, inputType = 'text') {
    const inputId = `company-${field}`;
    return (
      <div className="company-form-field" key={field}>
        <label htmlFor={inputId}>{label}</label>
        <input
          id={inputId}
          name={field}
          type={inputType}
          value={values[field]}
          onChange={updateField}
          maxLength={maxLength}
          aria-invalid={Boolean(fieldErrors[field])}
          aria-describedby={fieldErrors[field] ? `${inputId}-error` : undefined}
        />
        {fieldErrors[field] && <span className="company-field-error" id={`${inputId}-error`}>{fieldErrors[field]}</span>}
      </div>
    );
  }

  return (
    <div
      className="company-dialog-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="company-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="company-dialog-title"
      >
        <header className="company-dialog-header">
          <div>
            <p className="page-kicker">{isEditing ? 'Company details' : 'New account'}</p>
            <h2 id="company-dialog-title">{isEditing ? 'Edit company' : 'Create company'}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} disabled={saving} aria-label="Close form">
            ×
          </button>
        </header>
        {error && <div className="company-form-alert" role="alert">{error}</div>}
        <form className="company-form" onSubmit={handleSubmit} noValidate>
          <div className="company-form-grid">
            <div className="company-form-field company-form-field-wide">
              <label htmlFor="company-name">Company name</label>
              <input
                ref={nameInput}
                id="company-name"
                name="name"
                value={values.name}
                onChange={updateField}
                maxLength={200}
                required
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'company-name-error' : undefined}
              />
              {fieldErrors.name && <span className="company-field-error" id="company-name-error">{fieldErrors.name}</span>}
            </div>
            {EDITABLE_FIELDS.map(([field, label, maxLength]) => renderInput(field, label, maxLength))}
            <div className="company-form-field company-form-field-wide">
              <label htmlFor="company-description">Description</label>
              <textarea
                id="company-description"
                name="description"
                value={values.description}
                onChange={updateField}
                maxLength={5000}
                rows={3}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={fieldErrors.description ? 'company-description-error' : undefined}
              />
              {fieldErrors.description && <span className="company-field-error" id="company-description-error">{fieldErrors.description}</span>}
            </div>
            {isEditing ? (
              <div className="company-intent-readonly">
                <span>Current intent score</span>
                <strong>{company.intentScore ?? 0}</strong>
                <small>Intent scores cannot be edited through the company API.</small>
              </div>
            ) : (
              <div className="company-form-field">
                <label htmlFor="company-intentScore">Initial intent score (optional)</label>
                <input
                  id="company-intentScore"
                  name="intentScore"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={values.intentScore}
                  onChange={updateField}
                  aria-invalid={Boolean(fieldErrors.intentScore)}
                  aria-describedby={fieldErrors.intentScore ? 'company-intentScore-error' : undefined}
                />
                {fieldErrors.intentScore && <span className="company-field-error" id="company-intentScore-error">{fieldErrors.intentScore}</span>}
              </div>
            )}
          </div>
          <footer className="company-dialog-actions">
            <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button className="button button-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create company'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default CompanyFormDialog;
