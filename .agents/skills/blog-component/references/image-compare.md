# Before/after image comparisons

## Markup

The blog and the current Obsidian plugin provide the preset stylesheet and script. The fence needs only:

````markdown
```html component
<figure class="kc-compare">
  <img data-side="a" src="./a.png" alt="A: Before processing">
  <img data-side="b" src="./b.png" alt="B: After processing">
  <figcaption>Before and after processing</figcaption>
</figure>
```
````

Keep the two marked images and the caption as direct children of the figure. The preset adds the slider, divider, accessible name, and error state when the document is ready. Do not supply the internal markup, styles, script, or a caption ID. Multiple comparisons work independently, and reinitialization does not duplicate controls. If a script builds the markup, do so before `DOMContentLoaded`; later additions are not automatically discovered.

## Appearance and interaction

Show only the images, divider slider, and caption. A is on the left, B on the right, and the divider starts at 50%. Do not add panel classes, borders, rounded corners, shadows, a background card, title, toolbar, reset, or percentage readout. The handle and focus indicator are there for interaction.

- Click or drag with a mouse or touch. A drag can continue and finish outside the image.
- Tab focuses the slider. Arrow keys make small adjustments. Home shows all of B; End shows all of A.
- Vertical touch scrolling and pinch zoom remain available. Canceling a drag clears the drag state.
- The slider enables after both images load. If loading fails, an error identifies the path; interaction resumes after successful loading.
- There is no default animation. Without JS, the original images and caption remain visible, without comparison controls.

## Alignment, aspect ratio, and paths

Both images always occupy the same full coordinate space. Only their clipping paths change. Do not simulate clipping by resizing an image; that would distort or misalign it. The images are clipped separately, so transparent pixels do not reveal the other side.

Use matching dimensions, aspect ratios, and composition when possible. The frame uses A's natural aspect ratio. B uses centered `object-fit: cover`, which crops rather than stretches. If the compositions differ or cropping is unacceptable, confirm whether to align, crop, or pad before building the comparison.

To reserve space while images load, set their real `width` and `height` and optionally add `style="--compare-ratio: 1200 / 750"` to the figure. A's natural aspect ratio still takes over after it loads.

Replace both `src` and `alt` values and the caption. Image paths are relative to the article or note, not this skill. Blog paths must stay within the allowed content tree and Obsidian paths within the vault. The host injects CSS and JS; authors still have to reference their images explicitly. Do not use arbitrary disk paths.

Scope one-off CSS to the comparison, for example `.kc-compare { --compare-caption-color: #b7b3b0; }`. Do not change the shared preset for one image pair.

## Implementation and verification

- [Standalone example](../examples/image-compare.html): uses sample images, not user assets.
- [Production CSS](../../../../assets/component/image-compare.css) and [production JS](../../../../assets/component/image-compare.js): the only implementation, not copies maintained in the skill.
- [Registration guide](registration.md): adding or changing shared assets.

Omit the example's CSS/JS imports when posting in a host that provides presets. Load or inline the production assets explicitly only for standalone HTML.

The comparison does not read pixels or use Canvas, `fetch`, storage, or same-origin access. Its aspect ratio and caption determine the natural height; the host measures it.

Check layout at 0%, 50%, and 100%, including transparent pixels, alignment, and unchanged image sizes. Exercise mouse, touch, keyboard, failed loads, and multiple instances. At 375px and 320px, captions should wrap without horizontal overflow. Verify the minimal markup in the blog and plugin without adding manual CSS/JS that would hide a preset loading failure.
