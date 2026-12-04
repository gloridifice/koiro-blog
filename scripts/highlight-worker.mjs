import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createCodeHighlighter } from './highlight-code.mjs';

// stdout belongs exclusively to the generator protocol (including library diagnostics).
console.log = console.error;
const lexer = await createCodeHighlighter({ cacheDir: fileURLToPath(new URL('../build/code-highlights/', import.meta.url)) });
try {
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const { source, language } = JSON.parse(line);
    const html = await lexer.highlight(source, language);
    process.stdout.write(JSON.stringify(html) + '\n');
  }
} finally {
  await lexer.close();
}
