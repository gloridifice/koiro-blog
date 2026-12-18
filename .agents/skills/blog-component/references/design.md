# Component design conventions

## Style sources

The presets approximate the blog's current styles; they do not inherit or regenerate the host theme. The production files live in `assets/component/`. Kotlin registers them explicitly for the blog and Obsidian component iframes. Links below are relative to this guide.

| Source | Preset conventions |
| --- | --- |
| [Colors](../../../../src/main/stylesheet/color_scheme_v2.dark_mode.scss) | Backgrounds `#0d0d0d`, `#171717`, `#212121`; text `#eae7e7` and `#b7b3b0`; accent `#ce4623` |
| [Fonts and buttons](../../../../src/main/stylesheet/root.scss) | System sans-serif, JetBrains Mono, 5px button corners, 4px inset bottom shadow, interactive borders |
| [Article content](../../../../src/main/stylesheet/page_content.scss) | 6px content corners, gray dividers and table borders |
| [Article layout](../../../../src/main/stylesheet/post.scss) | Near-black content surface and a 15px base font size |

Do not reproduce the full article layout inside a component. The preset controls supplement the site's visual style; they are not a UI framework. [Image comparisons](image-compare.md) use their own borderless styles, not the panel preset.

## Shared classes

| Class | Use |
| --- | --- |
| `.kc-root` | Panel component scope: variables, fonts, local styles, no outer margin |
| `.kc-compare` | Standalone A/B comparison: A on the left, B on the right, a slider and a caption |
| `.kc-panel` | Optional shared boundary: near-black surface, thin border, 6px corners |
| `.kc-panel-head` | Toolbar for navigation or current mode, not an extra title |
| `.kc-tabs` | Two or more views; the active state uses both color and an underline |
| `.kc-badge` | Useful status such as current mode, medium, or count |
| `.kc-figure`, `.kc-caption` | SVG or canvas, units and legend; keep coordinates and drawing logic local |
| `.kc-controls`, `.kc-field` | Related inputs; `.kc-controls--weighted` gives the first field extra width |
| `.kc-range`, `.kc-input`, `.kc-select` | Native inputs; see the [slider guide](range.md) for the custom 3/6/8px track |
| `.kc-switch` | A single labeled checkbox |
| `.kc-toolbar`, `.kc-actions` | Wrapping groups of controls or actions |
| `.kc-button`, `.kc-button--primary` | At most one primary action per group; preserve hover, active, focus, and disabled states |
| `.kc-metrics`, `.kc-metric` | Compare results; separate labels, values, and units |
| `.kc-status`, `.kc-error` | Text feedback for results, invalid inputs, and actions |
| `.kc-table-region`, `.kc-table`, `.kc-empty` | Actual data or records; native headers, aligned numbers, a clear empty state |

Shared scripts can initialize preset controls; the component still owns its formulas, data structures, drawing, and interaction logic. Register shared changes through the [Kotlin registry](registration.md), not a directory scan.

## Variables and dimensions

- `--kc-canvas`, `--kc-surface`, `--kc-input-bg`: panel, head/result surface, input background.
- `--kc-ink`, `--kc-muted`: primary and secondary text. Keep required information readable.
- `--kc-line`, `--kc-control-line`: dividers and control borders.
- `--kc-accent`, `--kc-accent-border`, `--kc-accent-shadow`: highlights and primary-action details. Use the red-orange accent for tracks, lines, and selected states rather than flooding controls or coloring small body text.
- `--kc-danger` (`#f19b91`), `--kc-focus` (`#93c5fd`): error and focus colors. Keep a text explanation and a visible focus shape.
- `--kc-font`, `--kc-mono`: system sans-serif and local JetBrains Mono with a monospace fallback. No bundled font.
- Use 1px borders, 6px panel corners, and 4–5px control corners. The preset uses squircle corners where supported.
- Typical internal spacing is 8, 12, 16, 20, or 24px. Avoid extra outer space that imitates a standalone page.
- Labels and buttons are about 13px; use monospaced digits for readouts. Mobile tap targets should generally be at least 40px tall; the compact parameter slider defaults to a 20px hit area. Use approximately 200ms transitions and disable nonessential transitions for reduced motion.

## Default structure

```html
<main class="kc-root">
  <section class="kc-panel" aria-label="Component name">
    <!-- Optional: navigation or current mode -->
    <!-- Required: diagram, result, or interactive content -->
    <!-- As needed: controls, values, and status -->
  </section>
</main>
```

Do not add space for an omitted title or toolbar. A single diagram or slider does not need every section. Image comparisons use `<figure class="kc-compare">` with two `data-side` images and a caption. The preset script supplies the comparison slider, without `.kc-root` or `.kc-panel`.

## Responsive layout and feedback

- Let graphics resize independently of the controls. On narrow screens, give sliders a full row and place other controls where they fit.
- Use `textContent` for dynamic table rows. Let a wide table scroll locally without forcing the component wider.
- On invalid input, explain the problem, keep the last valid result, and disable actions that require valid input. Clear the error and `aria-invalid` once the value is valid.
- Do not announce every update during dragging. Put changing values in `output` elements and use a live status for meaningful changes such as errors, recovery, and completed actions.
- Do not assume the sandbox can access storage. Keep results in memory unless persistence is requested and supported.

## Examples

Open [refraction.html](../examples/refraction.html), [image-compare.html](../examples/image-compare.html), or [range.html](../examples/range.html) directly in a browser for the panel, comparison, and slider examples. Their CSS/JS imports are for standalone previews only. In an article or note, omit the preset imports, keep the local logic, and resolve image paths from the article or note.

The refraction example's 10m depth, 40° incident angle, and 1.333 refractive index belong to that example. It assumes a uniform medium and flat boundaries and does not simulate reflected intensity. Do not carry these assumptions or defaults into another topic.
