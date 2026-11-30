import { useDesktopFeedback } from '../hooks/useDesktopFeedback'

export function ToolbarHint() {
  const hint = useDesktopFeedback()
  return <div className="toolbar-hint" aria-live="polite"><span>{hint}</span></div>
}
