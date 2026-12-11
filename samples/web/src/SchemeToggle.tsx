import { useEffect, useState } from 'react'

type Scheme = 'light' | 'dark'

const STORAGE_KEY = 'linkcheck:scheme'

function initialScheme(): Scheme {
  // index.html applies the saved choice before React loads
  const saved = document.documentElement.dataset.scheme
  if (saved === 'light' || saved === 'dark') return saved

  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

/** Switches between the light and dark scheme and remembers the choice. */
export function SchemeToggle() {
  const [scheme, setScheme] = useState(initialScheme)

  useEffect(() => {
    document.documentElement.dataset.scheme = scheme
    localStorage.setItem(STORAGE_KEY, scheme)
  }, [scheme])

  const next = scheme === 'light' ? 'dark' : 'light'

  return (
    <button type="button" onClick={() => setScheme(next)}>
      Use {next} scheme
    </button>
  )
}
