import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { completed, ROOT, start } from './site.mjs';

test('published article contains safe, highlighted code without reader-side JavaScript', { timeout: 180000 }, async t => {
  const root = mkdtempSync(path.join(ROOT, '.code-browser-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const kind of ['blogs', 'devlogs', 'actives', 'portfolio']) mkdirSync(path.join(root, 'data', kind), { recursive: true });
  writeFileSync(path.join(root, 'data/friends.toml'), 'friends = []\n');
  const post = path.join(root, 'data/blogs/demo');
  mkdirSync(post);
  writeFileSync(path.join(post, 'meta.toml'), 'id = "demo"\npublished = true\nclass = "Dev"\ndate = "2025-01-01"\n');

  // Distinct comments force a cold highlight even if the build cache already exists.
  const comment = `// ${path.basename(root)}`;
  const cases = [
    ['glsl', `${comment}\nuniform vec3 color;`, 'hljs-'],
    ['js', `${comment}\nconst\ttea = "<b>🍵 & tea</b>";`, 'hljs-'],
    ['unknown-fixture', `${comment}\nreturn "<b>🍵</b>";`, 'syntax-'],
    ['', `${comment}\nif (n < 42) {\n\n\treturn n;\n}`, 'syntax-'],
    ['plaintext', 'if (a < b && c)\t\treturn "<img src=x> &lt; 🍵";', null],
  ];
  const inline = 'return 42;';
  const component = '<pre><code class="language-js">const answer = 42;</code></pre>';
  const fence = (lang, source) => `\`\`\`${lang}\n${source}\n\`\`\``;
  writeFileSync(path.join(post, 'zh-CN.md'), [
    fence('toml', 'title = "Offline highlighting"\nsummary = "Fixture"'),
    `Inline: \`${inline}\``, ...cases.map(([lang, source]) => fence(lang, source)),
    fence('html component', component),
  ].join('\n\n') + '\n');

  const relative = path.relative(ROOT, root).replaceAll('\\', '/');
  const args = `${relative}/data ${relative}/output i18n`;
  await completed(start(path.join(ROOT, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew'),
    ['--no-daemon', 'run', process.platform === 'win32' ? `--args="${args}"` : `--args=${args}`]));

  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.route(/^https?:/, route => route.abort());
  await page.goto(pathToFileURL(path.join(root, 'output/zh-CN/pages/blogs/demo.html')).href);
  const scripts = await page.locator('script[src]').evaluateAll(nodes => nodes.map(node => node.getAttribute('src')));
  assert.ok(!scripts.some(src => /article-code|gpu-lexer|highlight\.?(?:js)?\b/i.test(src)), `Unexpected highlighting runtime: ${scripts}`);

  const blocks = page.locator('.page_content pre > code');
  assert.equal(await blocks.count(), cases.length);
  for (const [i, [lang, source, prefix]] of cases.entries()) {
    const block = blocks.nth(i);
    assert.equal(await block.textContent(), source.replaceAll('\t', '    '), `${lang || 'unlabelled'} source`);
    if (prefix) {
      const tokens = await block.locator(`span[class*="${prefix}"]`).allTextContents();
      assert.ok(tokens.some(text => text.trim()), `${lang || 'unlabelled'} needs ${prefix} tokens`);
    } else {
      assert.equal(await block.locator('*').count(), 0, 'plaintext must contain only text');
    }
  }
  const inlineCode = page.locator('.page_content p code');
  assert.equal(await inlineCode.textContent(), inline);
  assert.equal(await inlineCode.locator('*').count(), 0);
  const componentCode = page.frameLocator('iframe.article-component').locator('pre > code');
  assert.equal(await componentCode.textContent(), 'const answer = 42;');
  assert.equal(await componentCode.locator('*').count(), 0);
});
