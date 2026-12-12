import { useState } from 'react'

interface PasswordFieldProps {
  id: string
  label: string
  name: string
  value: string
  placeholder: string
  autoComplete: 'current-password' | 'new-password'
  error?: string
  onChange: (value: string) => void
}

export default function PasswordField({ id, label, name, value, placeholder, autoComplete, error, onChange }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  return <div className="field-group">
    <label htmlFor={id}>{label}</label>
    <div className="password-wrap">
      <input id={id} name={name} type={visible ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
      <button className="password-toggle" type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} onClick={() => setVisible((current) => !current)}>{visible ? 'Hide' : 'Show'}</button>
    </div>
    {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
  </div>
}
