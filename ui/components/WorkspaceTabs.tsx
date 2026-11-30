import { workspaceLabel } from '../app/product-navigation'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { useWorkspace, update } from '../stores/workspace'
import { defaultTab } from '../app/workspace.types'
import { activate } from '../services/workspace.service'

export function WorkspaceTabs() {
  const { tabs, tabId } = useWorkspace()
  const [menu, setMenu] = useState<{ id: string; x: number; y: number }>()
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    menuRef.current?.querySelector('button')?.focus()
    function outside(e: PointerEvent) { if (!menuRef.current?.contains(e.target as Node)) setMenu(undefined) }
    window.addEventListener('pointerdown', outside)
    return () => window.removeEventListener('pointerdown', outside)
  }, [menu])

  function close(id: string, mode: 'one' | 'others' | 'right' | 'all') {
    const index = tabs.findIndex(t => t.id === id)
    const remaining = tabs.filter((t, i) => mode === 'one' ? t.id !== id : mode === 'others' ? t.id === id : mode === 'right' ? i <= index : false)
    const next = remaining.find(t => t.id === tabId) ?? remaining[Math.min(index, remaining.length - 1)] ?? defaultTab
    update({ tabs: remaining.length ? remaining : [defaultTab], tabId: next.id, module: next.title })
    setMenu(undefined)
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.tabs [aria-selected=true]')?.focus())
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
      activate(tabs[next])
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.tabs [aria-selected=true]')?.focus())
    }
    if (e.key === 'Delete') close(tabs[index].id, 'one')
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault()
      const rect = e.currentTarget.getBoundingClientRect()
      setMenu({ id: tabs[index].id, x: rect.left, y: rect.bottom })
    }
  }
  return <><div className="tabs" role="tablist" aria-label="Workspace tabs">{tabs.map((tab, index) =>
    <div className={tabId === tab.id ? 'current' : ''} key={tab.id} onContextMenu={e => {
      e.preventDefault()
      setMenu({ id: tab.id, x: Math.min(e.clientX, innerWidth - 165), y: Math.min(e.clientY, innerHeight - 138) })
    }}>
      <button role="tab" aria-selected={tabId === tab.id} aria-controls="workspace-panel" tabIndex={tabId === tab.id ? 0 : -1} onKeyDown={e => keys(e, index)} onClick={() => activate(tab)}>{workspaceLabel(tab.title)}{tab.dirty ? ' *' : ''}</button>
      <button aria-label={'Close ' + workspaceLabel(tab.title)} onClick={() => close(tab.id, 'one')}><X size={12}/></button>
    </div>)}</div>
    {menu && <div className="tab-menu" ref={menuRef} style={{ left: menu.x, top: menu.y }} onKeyDown={e => {
      if (e.key === 'Escape') { setMenu(undefined); document.querySelector<HTMLButtonElement>('.tabs [aria-selected=true]')?.focus() }
    }}>
      <button onClick={() => close(menu.id, 'one')}>Close tab</button>
      <button onClick={() => close(menu.id, 'others')}>Close other tabs</button>
      <button onClick={() => close(menu.id, 'right')}>Close tabs to the right</button>
      <button onClick={() => close(menu.id, 'all')}>Close all tabs</button>
    </div>}
  </>
}
