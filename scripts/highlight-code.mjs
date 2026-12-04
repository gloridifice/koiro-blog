import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import hljs from 'highlight.js';
import { chromium } from 'playwright';
import playwright from 'playwright/package.json' with { type: 'json' };

const gpuModule = new URL(import.meta.resolve('gpu-lexer'));
const { version: gpuVersion } = JSON.parse(await readFile(new URL('../package.json', gpuModule), 'utf8'));
// Invalidate saved snippets on renderer edits as well as dependency upgrades.
const rendererHash = createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
const policy = [rendererHash, hljs.versionString, gpuVersion, playwright.version];
const gpuClasses = new Set(['comment', 'string', 'number', 'keyword', 'type', 'function', 'constant', 'operator']);
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };
const escape = text => text.replace(/[&<>"']/g, c => entities[c]);

async function openGpuPage() {
  const browser = await chromium.launch({
    // Use full Chromium's headless mode rather than the standalone headless shell.
    channel: process.env.BROWSER_CHANNEL || 'chromium',
    args: ['--enable-unsafe-webgpu', ...(process.platform === 'linux' ? [
      '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader',
      '--enable-unsafe-swiftshader',
    ] : [])],
  });
  try {
    const page = await browser.newPage();
    // A secure loopback origin for WebGPU and ESM, without a listening socket.
    const origin = 'http://localhost';
    await page.route('**/*', route => {
      switch (route.request().url()) {
        case `${origin}/`: return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' });
        case `${origin}/lexer.js`: return route.fulfill({ contentType: 'text/javascript', path: fileURLToPath(gpuModule) });
        default: return route.abort();
      }
    });
    await page.goto(origin);
    return { browser, page };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

async function gpuHighlight(page, source) {
  const spans = await page.evaluate(async text => (await import('/lexer.js')).parse(text), source);
  const parts = [];
  let cursor = 0;
  for (const { type, start, end } of spans) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < cursor || end < start || end > source.length) {
      throw new Error('Invalid gpu-lexer span');
    }
    parts.push(escape(source.slice(cursor, start)));
    const text = escape(source.slice(start, end));
    parts.push(gpuClasses.has(type) ? `<span class="syntax-${type}">${text}</span>` : text);
    cursor = end;
  }
  return parts.join('') + escape(source.slice(cursor));
}

/** Returns inner HTML for a code element. cacheDir must be a trusted build directory. */
export async function createCodeHighlighter({ cacheDir }) {
  await mkdir(cacheDir, { recursive: true });
  let gpu;

  // The generator sends one block at a time over the worker's stdin.
  async function highlight(source, language) {
    const lang = (language ?? '').trim().toLowerCase();
    const key = createHash('sha256').update(JSON.stringify([policy, lang, source])).digest('hex');
    const file = join(cacheDir, `${key}.html`);
    try {
      return await readFile(file, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    let html;
    if (lang === 'text' || lang === 'plaintext') html = escape(source);
    else if (hljs.getLanguage(lang)) html = hljs.highlight(source, { language: lang, ignoreIllegals: true }).value;
    else {
      gpu ??= await openGpuPage();
      html = await gpuHighlight(gpu.page, source);
    }
    const temp = `${file}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, html, 'utf8');
      await rename(temp, file);
    } finally {
      await rm(temp, { force: true });
    }
    return html;
  }

  return { highlight, close: () => gpu?.browser.close() };
}
