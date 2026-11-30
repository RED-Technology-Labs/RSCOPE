import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import radarMark from '../../assets/icons/rscope-metal.svg'
import { investigationViews, productGroups, productNavigation, type ComingSoonEntry } from '../app/product-navigation'

type Props = { expanded: boolean; workspace: string; toggle: () => void; open: (destination: string) => void }
export function ProductSidebar({ expanded, workspace, toggle, open }: Props) {
  const [preview, setPreview] = useState<ComingSoonEntry | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (preview && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [preview])

  return <aside className="rail product-rail">
    <button className="brand-mark" aria-label="Toggle navigation" aria-expanded={expanded} onClick={toggle}>
      <img className="brand-icon" src={radarMark} alt=""/>
      <span className="brand-wordmark" aria-hidden="true"><b>R-Scope</b><small>Domain Intelligence</small></span>
    </button>
    <nav aria-label="Modules">
      {productGroups.map((group, index) => <section className="product-group" key={group} aria-labelledby={`product-group-${index}`}>
        <h2 id={`product-group-${index}`}>{group}</h2>
        {productNavigation.filter(entry => entry.group === group).map(entry => {
          const Icon = entry.icon
          const planned = entry.status === 'coming-soon'
          const active = !planned && (entry.destination === workspace || (entry.id === 'investigations' && investigationViews.includes(workspace)))
          const label = planned ? `${entry.label} (COMING SOON)` : entry.label
          return <button type="button" key={entry.id} data-navigation-id={entry.id} data-destination={entry.destination}
            aria-label={label} title={expanded ? undefined : label} aria-current={active ? 'page' : undefined}
            aria-haspopup={planned ? 'dialog' : undefined} onClick={() => planned ? setPreview(entry) : open(entry.destination)}>
            <Icon size={18} strokeWidth={1.75}/>
            <span className="rail-label" aria-hidden="true">{entry.label}{planned && <small className="coming-soon-badge">COMING SOON</small>}</span>
          </button>
        })}
      </section>)}
    </nav>
    <button className="rail-toggle" aria-label="Toggle navigation" aria-expanded={expanded} onClick={toggle}>{expanded ? <ChevronLeft/> : <ChevronRight/>}</button>
    <dialog className="coming-soon-dialog" ref={dialog} aria-labelledby="coming-soon-title" onClose={() => { if (!dialog.current?.open) setPreview(null) }}>
      {preview && <>
        <div className="coming-soon-heading"><preview.icon size={24}/><span className="coming-soon-badge">COMING SOON</span>
          <button className="icon-button" aria-label="Close module preview" onClick={() => dialog.current?.close()}><X size={15}/></button>
        </div>
        <h1 id="coming-soon-title">{preview.label}</h1>
        <p>{preview.description} This workspace is not available yet.</p>
        <h2>Planned capabilities</h2>
        <ul>{preview.capabilities.map(capability => <li key={capability}>{capability}</li>)}</ul>
      </>}
    </dialog>
  </aside>
}
