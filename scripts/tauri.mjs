import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const result = spawnSync(process.execPath, [
  fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url)),
  ...process.argv.slice(2),
], { cwd: fileURLToPath(new URL('../platform/', import.meta.url)), stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
