# Design system

Use deep charcoal for application chrome, graphite for panel hierarchy and metallic gray for the 3D scene. Segoe UI is the Windows interface face. Use tabular numerals for timing and system monospace for addresses and JSON. Group related technical data with quiet one-pixel borders, small radii and restrained shadows. Reserve green for successful evidence, yellow for progress or warnings and red for failures.

The approved interface uses a compact tab/search row, entity header, scene, inspector and activity. The approved globe uses broad soft lighting and dark relief. The four supplied images were reviewed in chat. Their separately named PNG files are absent from the repository.

The canonical values live in [theme.css](../ui/styles/theme.css).

```css
:root {
  --background: #101214;
  --background-deep: #0B0D0F;
  --surface-1: #15181B;
  --surface-2: #1A1E22;
  --surface-3: #20252A;
  --surface-hover: #292F35;
  --viewport-background: #111416;
  --border-subtle: #2A3035;
  --border-default: #343B41;
  --border-highlight: #495158;
  --text-primary: #E2E5E7;
  --text-secondary: #A1A9AE;
  --text-muted: #727C83;
  --accent: #AEB8B3;
  --accent-soft: #82958B;
  --status-success: #6FAE87;
  --status-warning: #D4AF58;
  --status-danger: #D56D6D;
  --globe-ocean: #303337;
  --globe-land: #777B7D;
  --globe-highlight: #B3B6B7;
}
```


The current layout draws from the supplied chat reference. RSCOPE uses a compact icon rail, one top row for tabs and search, outlined graphite panels, a globe-centered viewport and evidence-backed activity cards. SVG icons use restrained 15?18 px sizes. Theme variables also define panel spacing, radii, shadows, sidebar motion and graphite scrollbar colors. The individually named reference image is absent from the repository.

The expanded sidebar uses the R-Scope wordmark and Domain Intelligence descriptor. The application icon uses the Lucide radar on a brushed graphite tile with a diagonal specular highlight. [Vector artwork](../assets/icons/rscope-metal.svg) and [512 px PNG](../assets/icons/rscope-metal.png).
