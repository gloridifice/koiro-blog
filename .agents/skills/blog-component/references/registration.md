# Registering shared CSS and JavaScript

## The registry

`registered` in [ComponentAssets.kt](../../../../src/main/kotlin/htmlgen/component/ComponentAssets.kt) is the only manifest:

```kotlin
val registered = ComponentAssetManifest(
    css = listOf("component.css", "image-compare.css"),
    js = listOf("image-compare.js", "range.js"),
)
```

File names are relative to `assets/component/` in the repository. The published URL path is `/component/…`, not `/assets/component/…`.

Do not auto-inject files by scanning directories, recursing, globbing, or filtering by extension. Unregistered files may still be published as static assets; they do not load as presets. Registration controls automatic execution, not access to the files. Authors can still explicitly reference a script.

## Adding a preset

1. **Decide whether it needs to be shared.** An article's formulas, experiment data, and interaction logic belong in its fence. A registered script loads into every component iframe.
2. **Add the files under `assets/component/`.** Do not add shared assets to the skill directory.
   - Scope CSS to a distinct `.kc-xxx` class. Do not restyle `body`, `img`, `button`, or `input` globally or override the author's theme.
   - Use a classic JS script with local scope. Wait for the DOM and look only for your component's marker. Do nothing when the marker is absent.
   - Make initialization idempotent. Do not insert controls or bind handlers twice. Use `textContent` for dynamic text and do not add a host or vault message bridge.
   - Avoid external dependencies, module imports, `fetch`, and CSS `url()`. The host does not resolve or package transitive dependencies from the preset directory.
3. **Register each file by name** in `registered.css` or `registered.js`, for example `"plot.css"` or `"plot.js"`. Keep dependencies in load order. Do not maintain a second manifest in Node or Obsidian.
4. **Verify the blog** from the repository root:
   ```sh
   ./gradlew test exportComponentAssets
   npm run test:components
   npm run build
   ```
   With Chrome installed, you can use `BROWSER_CHANNEL=chrome npm run test:components`. The full build also requires the project's Sass and Rust/Wasm setup.
5. **Build and test the plugin** from `data/.obsidian/plugins/koiro_blog/`:
   ```sh
   npm ci
   npm run build
   BROWSER_CHANNEL=chrome npm test
   ```
   The build needs Node.js 24+, JDK 21, and the repository's Gradle wrapper. The installed plugin does not need these tools.
6. **Document the preset.** Update the skill entry, relevant reference, and example with the minimal markup, parameters, and limits. Do not make articles depend on skill paths or keep a second copy of the implementation.

## Injection and offline bundling

- The blog's `ArticleContent` calls `ComponentAssets.inject`. Listed styles come before author CSS and follow the normal cascade. Listed classic scripts are deferred and load in manifest order.
- `exportComponentAssets` invokes the Kotlin exporter, which validates the type, path, and existence of each registered file and writes `build/generated/component-assets.json`. Do not edit or commit that generated file as a second configuration.
- The plugin build's `component-assets.mjs` runs the exporter first and aborts on failure rather than using a stale manifest. It packages only the listed CSS text and JS data URLs.
- The plugin uses the same order inside its iframe. It inlines preset styles before author CSS so the inherited Obsidian CSP does not block a `data:` stylesheet. It does not weaken the policy or scan the vault, blog server, or plugin installation directory for assets at runtime.
- Rebuild the blog and plugin after changing registered assets or the Kotlin registry. An installed plugin does not automatically pick up repository changes.

## Acceptance checks

- An unregistered file does not load or execute automatically in either host.
- Shared behavior only activates for its marker. Custom, unmarked components retain their styles and behavior.
- Native HTML and local author styles still work; the iframe gains no sandbox permissions.
- Image comparisons still have no border, title, or panel. Check narrow layouts, keyboard access, separate instances, teardown, and iframe resizing.
- A browser test of the plugin is not a check in the Obsidian desktop client. Say so if client compatibility was not verified.
