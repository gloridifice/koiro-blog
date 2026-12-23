import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { serve } from './dev.mjs';
import { completed, ROOT, start } from './site.mjs';

// Exercise the actual Markdown -> Kotlin generator -> browser boundary.
// Run separately from the fast Node tests: npm run test:components.
test('articles render responsive math and media with isolated interactive components', { timeout: 180000 }, async () => {
  const root = mkdtempSync(path.join(ROOT, '.component-browser-'));
  let server;
  let browser;
  const unregistered = path.join(ROOT, 'assets/component', `unregistered-${path.basename(root)}`);
  try {
    // Real, publishable files must stay inert unless explicitly registered in Kotlin.
    writeFileSync(`${unregistered}.js`, 'document.documentElement.dataset.unregisteredPreset="yes";');
    writeFileSync(`${unregistered}.css`, 'html { --unregistered-preset: yes !important; }');
    for (const kind of ['blogs', 'devlogs', 'actives', 'portfolio']) mkdirSync(path.join(root, 'data', kind), { recursive: true });
    writeFileSync(path.join(root, 'data/friends.toml'), 'friends = []\n');
    const post = path.join(root, 'data/blogs/demo');
    mkdirSync(post);
    writeFileSync(path.join(post, 'meta.toml'), 'id = "demo"\npublished = true\nclass = "Dev"\ndate = "2025-01-01"\n');
    const component = `<style>body { color: rgb(255, 0, 0); } #space { height: 40px; }</style>
<button id="counter">0</button><button id="resize">Resize</button><div id="space"></div>
<script>
let count = 0;
document.querySelector('#counter').onclick = () => document.querySelector('#counter').textContent = ++count;
document.querySelector('#resize').onclick = () => {
  const space = document.querySelector('#space');
  space.style.height = space.style.height === '400px' ? '40px' : '400px';
};
try { parent.document.body.dataset.escaped = 'yes'; } catch { document.body.dataset.isolated = 'yes'; }
</script>`;
    for (const [name, color] of [['a', 'red'], ['b', 'blue']]) {
      writeFileSync(path.join(post, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="${color}"/></svg>`);
    }
    const comparison = `<figure class="kc-compare"><img data-side="a" src="a.svg" alt="A"><img data-side="b" src="b.svg" alt="B"><figcaption>Comparison</figcaption></figure>`;
    const ranges = `<div class="kc-root" style="padding:20px"><label>Amount<input id="amount" class="kc-range" type="range" min="-8" max="8" step=".1" value="-3"></label>
<label>Other<input id="other" class="kc-range" type="range" value="42"></label>
<label>Disabled<input class="kc-range" type="range" value="25" disabled></label>
<output id="amount-value">-3</output><output id="committed">-3</output>
<button id="set-value" type="button">Set value</button></div>
<script>
const amount = document.querySelector('#amount');
amount.addEventListener('input', () => document.querySelector('#amount-value').value = amount.value);
amount.addEventListener('change', () => document.querySelector('#committed').value = amount.value);
document.querySelector('#set-value').onclick = () => {
  amount.max = '24'; amount.value = '12';
  amount.dispatchEvent(new Event('input', {bubbles:true}));
};
</script>`;
    const article = '\n# Article rendering and component layout\n\n浓度 $N_i$。\n\n' +
      '$$ N_{new} = N_{previous} e^{-a\\Delta t} + \\frac{S}{a}(1-e^{-a\\Delta t}) + ' +
      '\\frac{fa}{a-b}(e^{-b\\Delta t}-e^{-a\\Delta t}) $$\n\n' +
      '![Captioned](a.svg)\nFigure caption.\n\n`$literal$`\n\n![Standalone](b.svg)\n\n' +
      '| Channel | Source | Destination | Reference | Difference |\n|---|---|---|---|---|\n' +
      '| ColorTemperature | OriginalIlluminant | TargetIlluminant | ReferenceIlluminant | ChromaticAdaptation |\n';
    writeFileSync(path.join(post, 'zh-CN.md'), '```toml\ntitle = "Browser fixture"\nsummary = "Summary only"\n```\n' + article +
      `\n\`\`\`html component\n${component}\n\`\`\`\n\n\`\`\`html component\n<meta name="koiro-width" content="960">\n${component}\n\`\`\`\n` +
      `\n\`\`\`html component\n<style>.kc-compare { --compare-caption-color: rgb(0,128,0); }</style>${comparison}${comparison}\n\`\`\`\n` +
      `\n\`\`\`html component\n${ranges}\n\`\`\`\n`);
    const relative = path.relative(ROOT, root).replaceAll('\\', '/');
    const args = `${relative}/data ${relative}/output i18n`;
    await completed(start(path.join(ROOT, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew'),
      ['--no-daemon', 'run', process.platform === 'win32' ? `--args="${args}"` : `--args=${args}`]));
    const output = path.join(root, 'output');
    cpSync(path.join(ROOT, 'assets/assets'), path.join(output, 'assets'), { recursive: true });
    cpSync(path.join(ROOT, 'assets/component'), path.join(output, 'component'), { recursive: true });
    await completed(start(process.execPath, [path.join(ROOT, 'node_modules/sass/sass.js'),
      `src/main/stylesheet:${path.relative(ROOT, output).replaceAll('\\', '/')}/assets/css`, '--no-source-map']));
    const feed = readFileSync(path.join(output, 'zh-CN/rss.xml'), 'utf8');
    assert.ok(feed.includes('Summary only'));
    assert.ok(feed.includes('/zh-CN/pages/blogs/demo.html'));
    assert.ok(!feed.includes('<iframe') && !feed.includes('srcdoc') && !feed.includes('let count'));

    server = await serve(output, { port: 0 });
    browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/zh-CN/pages/blogs/demo.html`);
    assert.equal(await page.locator('.inline_math .katex').count(), 1);
    assert.equal(await page.locator('.equation .katex-display').count(), 1);
    assert.equal(await page.locator('.katex-error').count(), 0);
    assert.equal(await page.locator('code').textContent(), '$literal$');
    for (const width of [1440, 1200, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px page overflow`);
      const layout = await page.evaluate(() => {
        const bounds = el => el.getBoundingClientRect();
        const [normal, wide] = document.querySelectorAll('iframe.article-component');
        const title = document.querySelector('.page_description');
        const text = document.querySelector('p > img').parentElement;
        const photo = document.querySelector('img[alt="Standalone"]');
        const table = document.querySelector('.page_content table');
        return {
          widths: [text, normal, wide, photo].map(el => bounds(el).width),
          componentGap: bounds(wide).top - bounds(normal).bottom,
          centered: [title, text, normal, wide, photo, table.parentElement].every(el =>
            Math.abs(bounds(el).left + bounds(el).right - document.documentElement.clientWidth) < 1),
          tableWidth: bounds(table).width,
          tableScroll: table.parentElement.scrollWidth > table.parentElement.clientWidth,
          navLeft: bounds(document.querySelector('.sidebar_wrapper_right .navi')).left,
          wideRight: bounds(wide).right,
        };
      });
      assert.ok(layout.centered, `${width}px article center line`);
      assert.ok(layout.componentGap >= 16, `${width}px gap between adjacent components`);
      if (width === 1440) {
        assert.deepEqual(layout.widths, [600, 600, 960, 800]);
        assert.ok(layout.tableWidth > 600 && !layout.tableScroll, 'wide table uses available room');
      }
      if (width >= 1200) assert.ok(layout.wideRight < layout.navLeft, 'reserve space for navigation');
      if (width < 400) {
        assert.ok(layout.widths.every(w => w === width - 48), 'keep mobile gutters');
        assert.ok(layout.tableScroll, 'wide table scrolls locally');
      }
      const image = await page.locator('p > img').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { width: rect.width, height: rect.height, naturalWidth: el.naturalWidth, naturalHeight: el.naturalHeight,
          available: el.parentElement.clientWidth };
      });
      assert.ok(image.width <= image.available, `${width}px captioned image`);
      assert.ok(Math.abs(image.width / image.height - image.naturalWidth / image.naturalHeight) < 0.01);
      const math = await page.locator('.katex-display').evaluate(el => {
        el.scrollLeft = 0;
        const start = el.scrollLeft;
        el.scrollLeft = el.scrollWidth;
        return { start, end: el.scrollLeft, overflow: el.scrollWidth > el.clientWidth,
          height: el.clientHeight, contentHeight: el.scrollHeight };
      });
      assert.ok(math.contentHeight <= math.height + 1, `${width}px math vertical clipping`);
      if (width < 400) {
        assert.ok(math.overflow && math.end > math.start, `${width}px long math must scroll locally`);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const frames = page.locator('iframe.article-component');
    const first = frames.nth(0).contentFrame();
    const second = frames.nth(1).contentFrame();
    await first.locator('#counter').click();
    assert.equal(await first.locator('#counter').textContent(), '1');
    assert.equal(await second.locator('#counter').textContent(), '0');
    assert.equal(await first.locator('body').getAttribute('data-isolated'), 'yes');
    assert.equal(await page.locator('body').getAttribute('data-escaped'), null);
    assert.equal(await first.locator('body').evaluate(el => getComputedStyle(el).color), 'rgb(255, 0, 0)');
    assert.notEqual(await page.locator('body').evaluate(el => getComputedStyle(el).color), 'rgb(255, 0, 0)');

    const height = () => frames.nth(0).evaluate(el => parseFloat(el.style.height));
    await page.waitForFunction(() => parseFloat(document.querySelector('iframe.article-component').style.height) < 150);
    const small = await height();
    // Computed backgrounds can be transparent while Chromium paints a white canvas
    // when the dark host and srcdoc use different color schemes. Compare real pixels.
    await first.locator('#space').scrollIntoViewIfNeeded();
    const space = await first.locator('#space').boundingBox();
    const clip = { x: Math.ceil(space.x + 4), y: Math.ceil(space.y + 4), width: 4, height: 4 };
    const visible = await page.screenshot({ clip });
    await frames.nth(0).evaluate(el => { el.style.visibility = 'hidden'; });
    const backdrop = await page.screenshot({ clip });
    await frames.nth(0).evaluate(el => { el.style.visibility = ''; });
    assert.deepEqual(visible, backdrop, 'component canvas must reveal the host background');
    await first.locator('body').evaluate(el => { el.style.background = 'rgb(255, 255, 255)'; });
    assert.notDeepEqual(await page.screenshot({ clip }), backdrop, 'author backgrounds must remain visible');
    await first.locator('body').evaluate(el => { el.style.background = ''; });
    await first.locator('#resize').click();
    await page.waitForFunction(() => parseFloat(document.querySelector('iframe.article-component').style.height) > 400);
    await first.locator('#resize').click();
    await page.waitForFunction(expected => parseFloat(document.querySelector('iframe.article-component').style.height) === expected, small);

    // A different sandboxed window must not be able to resize registered components.
    await page.evaluate(() => new Promise(resolve => {
      const rogue = document.createElement('iframe');
      rogue.sandbox = 'allow-scripts';
      rogue.srcdoc = '<script>parent.postMessage({type:"koiro:component-height",height:9999}, "*")<\/script>';
      rogue.onload = () => setTimeout(resolve, 100);
      document.body.append(rogue);
    }));
    assert.equal(await height(), small);
    // A genuine component's malformed measurement is ignored; huge values are bounded.
    await first.locator('body').evaluate(() => {
      parent.postMessage({ type: 'koiro:component-height', height: '9999' }, '*');
      parent.postMessage({ type: 'koiro:component-height', height: Infinity }, '*');
      parent.postMessage({ type: 'koiro:component-height', height: -1 }, '*');
    });
    await page.waitForTimeout(100);
    assert.equal(await height(), small);
    await first.locator('body').evaluate(() => parent.postMessage({ type: 'koiro:component-height', height: 1000000 }, '*'));
    await page.waitForFunction(() => document.querySelector('iframe.article-component').style.height === '10000px');

    // Declarative markup needs no author CSS/JS or control scaffolding.
    const compare = frames.nth(2).contentFrame();
    await compare.locator('[data-state="ready"]').first().waitFor();
    assert.equal(await compare.getByRole('slider').count(), 2);
    const sliders = compare.getByRole('slider');
    await sliders.first().focus();
    await sliders.first().press('Home');
    assert.equal(await sliders.first().inputValue(), '0');
    assert.equal(await sliders.nth(1).inputValue(), '50');
    await sliders.first().press('End');
    assert.equal(await sliders.first().inputValue(), '100');
    assert.equal(await compare.locator('figcaption').first().evaluate(el => getComputedStyle(el).color), 'rgb(0, 128, 0)');
    assert.notEqual(await sliders.first().getAttribute('aria-describedby'), await sliders.nth(1).getAttribute('aria-describedby'));
    assert.equal(await compare.locator('.kc-compare-stage').first().evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
    for (const frame of [first, compare]) {
      assert.equal(await frame.locator('html').getAttribute('data-unregistered-preset'), null);
      assert.equal(await frame.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--unregistered-preset')), '');
    }
    await page.setViewportSize({ width: 375, height: 700 });
    assert.ok(await frames.nth(0).evaluate(el => el.getBoundingClientRect().width <= innerWidth));
    await compare.locator('.kc-compare-stage').first().scrollIntoViewIfNeeded();
    const stage = await compare.locator('.kc-compare-stage').first().boundingBox();
    await compare.locator('.kc-compare-stage').first().click({ position: { x: stage.width / 4, y: stage.height / 2 } });
    assert.ok(Math.abs(Number(await sliders.first().inputValue()) - 25) <= 1);
    assert.equal(await compare.locator('body').evaluate(el => el.scrollWidth <= innerWidth), true);

    // Public parameter-slider behavior, through the real sandbox and injected registry.
    await frames.nth(3).scrollIntoViewIfNeeded();
    const controls = frames.nth(3).contentFrame();
    const amount = controls.getByRole('slider', { name: 'Amount', exact: true });
    const track = controls.locator('.kc-slider-track').first();
    const fill = controls.locator('.kc-slider-fill').first();
    await controls.locator('.kc-slider').first().scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(250);
    assert.equal(await track.evaluate(el => el.getBoundingClientRect().height), 3);
    await amount.hover();
    await page.waitForTimeout(250);
    assert.equal(await track.evaluate(el => el.getBoundingClientRect().height), 6);
    const rangeBox = await amount.boundingBox();
    await page.mouse.click(rangeBox.x + rangeBox.width * .25, rangeBox.y + rangeBox.height / 2);
    assert.equal(await controls.locator('#amount-value').textContent(), '-4');
    assert.equal(await controls.locator('#committed').textContent(), '-4');
    assert.equal(await amount.evaluate(el => getComputedStyle(el.parentElement).outlineStyle), 'none');
    await page.mouse.down();
    await page.waitForTimeout(250);
    assert.equal(await track.evaluate(el => el.getBoundingClientRect().height), 8);
    await page.mouse.move(rangeBox.x - 10, rangeBox.y + rangeBox.height / 2, { steps: 5 });
    assert.equal(await amount.inputValue(), '-8');
    await page.mouse.up();
    assert.equal(await controls.locator('#committed').textContent(), '-8');
    assert.equal(await controls.locator('#other').inputValue(), '42');
    await amount.press('Home');
    await amount.press('ArrowRight');
    assert.equal(await amount.inputValue(), '-7.9');
    assert.equal(await amount.evaluate(el => getComputedStyle(el.parentElement).outlineStyle), 'solid');
    await controls.locator('#set-value').click();
    assert.equal(await amount.inputValue(), '12');
    await page.waitForTimeout(250);
    const fraction = await fill.evaluate(el => el.getBoundingClientRect().width / el.parentElement.getBoundingClientRect().width);
    assert.ok(Math.abs(fraction - .625) < .01, 'programmatic value and limits update the visual progress');
    const disabled = controls.getByRole('slider', { name: 'Disabled', exact: true });
    const disabledBox = await disabled.boundingBox();
    await page.mouse.click(disabledBox.x + disabledBox.width * .8, disabledBox.y + disabledBox.height / 2);
    assert.equal(await disabled.inputValue(), '25');
    for (const width of [740, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await controls.locator('body').evaluate(el => el.scrollWidth <= innerWidth), true, `${width}px slider overflow`);
    }
  } finally {
    await browser?.close();
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    rmSync(root, { recursive: true, force: true });
    rmSync(`${unregistered}.css`, { force: true });
    rmSync(`${unregistered}.js`, { force: true });
  }
});
