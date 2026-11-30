# ADR 0005 | Event-backed 3D timeline

Accepted. Use event timestamps and sequence values for playback and layout. The engine pairs started and terminal events and supplies the renderer with relative timestamps, duration, status and run membership. Collector lanes run in parallel. The timeline links each collector to its run and does not infer that one collector waited for another. Keep the event projection independent of Tauri and React.
