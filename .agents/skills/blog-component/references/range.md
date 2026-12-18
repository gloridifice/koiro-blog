# Parameter sliders

## Minimal markup

```html
<div class="kc-root">
  <label for="density">Density</label>
  <input class="kc-range" id="density" type="range" min="0" max="1" step="0.01" value="0.42">
</div>
```

The blog and Obsidian already inject `component.css` and `range.js`. Do not link them again or copy the track implementation into Markdown. The imports in the [standalone example](../examples/range.html) are only for opening the example directly in a browser.

## Appearance and behavior

- The track has no circular thumb, border, or shadow. The default base is `#212121` and the fill is `#ce4623`; override them on an ancestor with `--kc-input-bg` or `--kc-accent`.
- The centered track is 3px tall at rest, 6px on hover, and 8px during dragging. The default hit area is 20px tall.
- Thickness transitions take 180ms. Progress changes take 160ms for clicks and keyboard input and 45ms during a drag. The preset respects `prefers-reduced-motion`.
- The shared script handles clicking and mouse or touch dragging, including clamping the value when the pointer leaves the track. Vertical touch gestures can still scroll the page.
- Pointer interaction does not show a focus ring. Keyboard focus stays visible. A disabled slider does not respond or thicken.

## Native input contract

Only `input.kc-range[type="range"]` is enhanced. After the document is ready, the script wraps the original input with `.kc-slider` and draws the track. The transparent native input still owns its label, form value, `min`, `max`, `step`, `disabled`, and keyboard behavior. Unmarked ranges and image comparison sliders are unaffected. Initialization is idempotent and does not discover inputs inserted after the document is ready. Without JS, the input retains its native appearance.

Listen for `input` on the native element to recalculate results and update readouts. A drag that changes the value emits `change` on completion. If code assigns the value, dispatch a bubbling `input` event to refresh the preset and component logic:

```js
input.max = '24';
input.value = '12';
input.dispatchEvent(new Event('input', { bubbles: true }));
```

Do not maintain the old `--value` variable. Changes to the `min`, `max`, `step`, and `value` attributes and a form reset also refresh the track.

The extra wrapper means the input is no longer a direct child of its original container. Avoid selectors that assume it is, or broad rules like `label span` that also hit the generated track. Add a class for label text if needed. Keep formulas, formatting, and component state in the article script.
