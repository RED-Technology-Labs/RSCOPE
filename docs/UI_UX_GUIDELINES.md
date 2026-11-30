# UI and UX

The sidebar opens workspaces. Its expanded view displays workspace names beside the icons. Icon controls expose accessible names, and hovering or focusing a control displays its label in the toolbar. Workspace titles, evidence entries and menu commands keep their text. The sidebar width animates over 220 ms and respects reduced-motion preferences.

Tabs support arrow keys, Home, End, Delete and a Shift+F10 context menu. Closing every tab opens a safe Investigation workspace. Opening equivalent persisted resources reuses their tabs. Switching scenes releases the canvas and its frame listeners.

Use Ctrl+K for domain, IP, ASN, workspace and command search. Arrow keys select a result, Enter opens it and Escape cancels. The global field can also send a non-domain query into the palette. IP and ASN matches inspect current evidence.

Each scroll container reveals its graphite scrollbar independently while scrolling. The thumb and track fade over 240 ms after 850 ms of inactivity. A native hit area stays in place for wheel, keyboard and drag interaction. Forced-colors mode exposes the native scrollbar.

Selecting an evidence row, stage, event, marker or timeline lane opens the Inspector. DNS answers show their resolver and available TTL. Logs show collector lifecycle events, while Metrics selects DNS and HTTP evidence. The timeline opens in 2D and offers a 3D toggle. Starting a new accepted investigation returns the globe to its initial view.

The activity pane uses a 4:2 split. The wider terminal shows Events. The narrower dock contains the view menu and the selected Logs, Metrics or Timeline output. Replay advances the side timeline while the terminal keeps the recorded events.

The [product sidebar](NAVIGATION_ARCHITECTURE.md) has four groups. Investigations, History and Settings open working primary views. COMING SOON entries open information dialogs. Domain results and visualization tools live inside Investigations. Saved Overview tabs still resolve to Globe.
