import { invoke } from '@tauri-apps/api/core'
import { useEffect, useState, type FormEvent } from 'react'

type Status = { state: string; provider?: string; version?: string; license?: string; expires_at?: string; records?: number }

export function GeoDatasetSettings() {
  const [status, setStatus] = useState<Status>()
  const [file, setFile] = useState<File>()
  const [digest, setDigest] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let current = true
    void invoke<Status>('geo_dataset_status').then(value => { if (current) setStatus(value) })
      .catch(reason => { if (current) setError(String(reason)) })
    return () => { current = false }
  }, [])
  async function install(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy) return
    setBusy(true)
    setError('')
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('Select a dataset of 4 MiB or less.')
      const document = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
      setStatus(await invoke<Status>('install_geo_dataset', { document, sha256: digest.trim() }))
    } catch (reason) {
      setError(String(reason))
    } finally {
      setBusy(false)
    }
  }
  return <form className="geo-dataset-form" onSubmit={install}>
    <h2>Local GeoIP dataset</h2>
    <p role="status">{error || (status ? [status.state, status.provider, status.version, status.license, status.expires_at].filter(Boolean).join(' · ') : 'Checking local data…')}</p>
    <label>Dataset JSON <input type="file" accept=".json,application/json" onChange={event => setFile(event.target.files?.[0])}/></label>
    <label>Publisher SHA-256 <input value={digest} onChange={event => setDigest(event.target.value)} maxLength={64}/></label>
    <button type="submit" disabled={busy || !file || !/^[a-f\d]{64}$/i.test(digest.trim())}>{busy ? 'Validating…' : 'Install dataset'}</button>
  </form>
}
