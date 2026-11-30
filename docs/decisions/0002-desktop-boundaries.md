# ADR 0002 | Desktop process boundary

Accepted. Use Tauri IPC between the React workspace and Rust collectors. Keep network validation and timeouts in Rust and scene interactions in React Three Fiber. Retain one Rust crate and one npm package until a second consumer justifies a package split.
