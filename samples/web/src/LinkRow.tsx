import styles from './App.module.scss'
import type { Response } from './fetch.ts'

/** One checked link: its status code, when the browser can read it. */
export function LinkRow({ response }: { response: Response }) {
  const { code, status, url } = response

  return (
    <li className={styles[status]}>
      <code>{code ?? '---'}</code>
      <a href={url} target="_blank" rel="noreferrer">
        {url}
      </a>
    </li>
  )
}
