import { useEffect, useState } from 'react'

const idleDelay = 850

export function useDesktopFeedback() {
  const [hint, setHint] = useState('')
  useEffect(() => {
    const reveal = new Map<HTMLElement, number>()
    let hovered: HTMLButtonElement | null = null
    let focused: HTMLButtonElement | null = null
    const button = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLButtonElement>('button[aria-label]') : null
    const hint = () => setHint((hovered ?? focused)?.getAttribute('aria-label') ?? '')
    function pointerIn(event: PointerEvent) { hovered = button(event.target); hint() }
    function pointerOut(event: PointerEvent) { hovered = button(event.relatedTarget); hint() }
    function focusIn(event: FocusEvent) { focused = button(event.target); hint() }
    function focusOut(event: FocusEvent) { focused = button(event.relatedTarget); hint() }
    function scroll(event: Event) {
      if (!(event.target instanceof HTMLElement)) return
      const panel = event.target
      window.clearTimeout(reveal.get(panel))
      panel.dataset.scrolling = 'true'
      reveal.set(panel, window.setTimeout(() => {
        delete panel.dataset.scrolling
        reveal.delete(panel)
      }, idleDelay))
    }
    document.addEventListener('pointerover', pointerIn)
    document.addEventListener('pointerout', pointerOut)
    document.addEventListener('focusin', focusIn)
    document.addEventListener('focusout', focusOut)
    document.addEventListener('scroll', scroll, { capture: true, passive: true })
    return () => {
      document.removeEventListener('pointerover', pointerIn)
      document.removeEventListener('pointerout', pointerOut)
      document.removeEventListener('focusin', focusIn)
      document.removeEventListener('focusout', focusOut)
      document.removeEventListener('scroll', scroll, true)
      for (const [panel, timer] of reveal) {
        window.clearTimeout(timer)
        delete panel.dataset.scrolling
      }
    }
  }, [])
  return hint
}
