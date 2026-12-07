---
name: blog-component
description: Build interactive HTML components for this blog, including diagrams, simulations, parameter sliders, color pickers, and before/after image comparisons. Use when adding an `html component` block to Markdown or registering shared component CSS or JavaScript for the blog and its Obsidian preview.
---

# Blog components

## Choose what to build

Read the [design conventions](references/design.md), then open the references you need:

| Component | Reference |
| --- | --- |
| Panels, calculators, diagrams | [Shared CSS](../../../assets/component/component.css) and the [refraction example](examples/refraction.html) |
| Parameter sliders | [Slider guide](references/range.md) and [example](examples/range.html). Use `input.kc-range[type="range"]` rather than recreating the track and drag behavior. |
| Before/after images | [Image comparison guide](references/image-compare.md) and [example](examples/image-compare.html). Usually a figure, two images, and a caption are enough. |
| New shared CSS or behavior | [Registration guide](references/registration.md) and the [Kotlin registry](../../../src/main/kotlin/htmlgen/component/ComponentAssets.kt) |

Resolve these paths from this skill's directory. The repository root is `../../..`. Keep the user's images, captions, formulas, variable names, language, defaults, and precision. Do not substitute example assets for user content. If the image alignment, physical assumptions, or algorithm inputs are unknown, say so rather than inventing results.

## Deliver the component

Use the case-sensitive `html` and `component` tokens in a fenced Markdown block. The block contains ordinary HTML:

````markdown
```html component
<figure class="kc-compare">
  <img data-side="a" src="./a.png" alt="Image A">
  <img data-side="b" src="./b.png" alt="Image B">
  <figcaption>Comparison of two treatments</figcaption>
</figure>
```
````

An image comparison shows A on the left, B on the right, a divider slider, and a caption. Do not add a panel, border, title, or toolbar around it.

For a parameter experiment, use `.kc-root` and add `.kc-panel` when the controls and results need a shared boundary. Include the diagram, canvas, table, or result first, then the controls and feedback the task needs. Add a top bar only if there is navigation or a mode to show.

Deliver the component itself, not a showcase page. Use functional text: labels, units, captions, errors, and accessible names. Do not add an article title, introduction, branding, theme picker, source viewer, or footer unless requested. A document `<title>` or SVG `<title>` and `<desc>` can provide accessible names without adding visible headings.

## Use the shared presets

- Shared files live in `assets/component/`. The only auto-injection list is `registered.css` and `registered.js` in `ComponentAssets.kt`. A file in the directory is not automatically registered. Do not discover presets by scanning folders, using globs, or checking file extensions.
- The blog injects the listed CSS and JS into component iframes. The Obsidian build exports the same Kotlin registry and bundles CSS as inline styles and JS as offline data URLs. Ordinary code fences, raw article HTML, and external iframes do not receive the presets.
- Shared CSS loads before author styles. Shared JS runs in registry order and only enhances elements with its explicit marker. Scope shared styles to `.kc-*` classes.
- Use `.kc-root` / `.kc-panel` for panels, `input.kc-range[type="range"]` for parameter sliders, and `.kc-compare` for image comparisons. Do not put an image comparison inside a panel just to get the preset.
- Do not duplicate or link registered assets in an article or note. Keep component-specific styles, formulas, and scripts in the fence. The examples link shared files only so they can also be opened directly in a browser.
- Preset colors approximate the blog theme; they do not track the host theme or fonts dynamically. The font stack uses system sans-serif and locally available JetBrains Mono without downloading fonts.

Register new assets only if they need to be shared. Follow the [registration guide](references/registration.md) for resource, registry, documentation, and validation changes. Do not make every iframe run an article-specific script.

## Implement custom interactions

- Prefer native `button`, `input`, `select`, `output`, and `table` elements. Give inputs accessible names and set `type="button"` on non-submit buttons.
- Use tabs only for multiple views. Show the active tab and support focus order, arrow keys, Home, and End.
- Calculate and draw from real inputs. On invalid input, explain the error, keep the last valid result, and disable actions that require valid inputs. Do not show `NaN` or `Infinity` or silently change the input.
- Show units and keep diagrams in sync with the values. Do not rely on color alone to convey meaning.
- Make reset behavior, record limits, what gets cleared, and how long records are kept explicit. Store state in memory unless persistence is requested and supported.
- Keep script variables local, for example in an IIFE, and use `textContent` for dynamic text. Shared scripts should do nothing when their marker is absent and should not bind events twice.
- Avoid unnecessary animation. When continuous animation is needed, provide a pause control and respect reduced-motion preferences.

## Sandbox and resources

- The iframe uses `sandbox="allow-scripts"` without same-origin access. Do not add a bridge to the parent DOM, cookies, storage, the Obsidian API, or arbitrary local files.
- The body is transparent and has no margin. Let content determine its height; avoid `100vh` or percentages tied to iframe height. The host measures and resizes the iframe. Do not duplicate its message protocol.
- Reference local assets explicitly with HTML `src` or `href`. Paths are relative to the article or note, not the skill. The blog restricts them to allowed content paths; Obsidian restricts them to the vault.
- The host does not rewrite CSS `url()`, JS `import` or `fetch`, `srcset`, or transitive dependencies. Do not make shared presets depend on that behavior.

## Verify and hand off

1. Check widths of 740px and 375px, and 320px when needed. Captions should wrap; controls should stay usable without horizontal overflow.
2. Exercise input boundaries, invalid values, calculations, and the actions actually offered. For image comparisons, check the left/right arrangement at 0%, 50%, and 100%, transparency, mouse/touch/keyboard input, failed loads, and multiple instances.
3. Verify the real blog output in an iframe that allows only scripts. For shared changes, also rebuild and verify the offline Obsidian plugin. Unregistered files must not load or execute, and unmarked components must keep their existing behavior and styles.
4. Do not add production interfaces just for testing or claim checks you did not run. Return the full fence if the user asks for code, or link the file if they ask for an edit. Leave unrelated files and worktree changes alone.
