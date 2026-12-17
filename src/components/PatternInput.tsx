import type { RegexError } from '../engine'

interface Props {
  value: string
  onChange: (v: string) => void
  error: RegexError | null
  children?: React.ReactNode
  placeholder?: string
  label?: string
}

/** The big pattern box, with a red caret under the character where parsing failed. */
export function PatternInput({ value, onChange, error, children, placeholder, label = 'Pattern' }: Props) {
  return (
    <div className="pattern">
      <div className="pattern-row">
        <label className={error ? 'pattern-field bad' : 'pattern-field'}>
          <span className="sr-only">{label}</span>
          <span className="slashmark" aria-hidden>
            /
          </span>
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            placeholder={placeholder}
            aria-invalid={!!error}
          />
          <span className="slashmark" aria-hidden>
            /
          </span>
        </label>
        {children}
      </div>
      {error && (
        <>
          <div className="caret-line" aria-hidden>
            {' '.repeat(Math.min(error.pos, value.length))}^
          </div>
          <div className="error-text" role="alert">
            {error.message}
          </div>
        </>
      )}
    </div>
  )
}
