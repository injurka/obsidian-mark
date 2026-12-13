#!/usr/bin/env node
/**
 * Validate every Mermaid block in the Vue vault.
 * Usage: node check_mermaid.mjs ["Frontend/05 Frameworks/Vue"]
 */
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const root = process.argv[2] || path.join('Frontend', '05 Frameworks', 'Vue');

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
try {
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
} catch {
  /* Node 22+ already exposes navigator */
}
globalThis.Element = dom.window.Element;
globalThis.SVGElement = dom.window.SVGElement;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.DOMParser = dom.window.DOMParser;
globalThis.Node = dom.window.Node;
globalThis.getComputedStyle = dom.window.getComputedStyle;

const mermaid = (await import('mermaid')).default;
mermaid.initialize({ startOnLoad: false, securityLevel: 'loose', theme: 'default' });

const BLOCK = /```mermaid[ \t]*\r?\n([\s\S]*?)```/g;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', '.output', '.obsidian', 'node_modules'].includes(entry.name)) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.name.endsWith('.md')) out.push(p);
  }
  return out;
}

const files = walk(root);
let total = 0;
const failures = [];

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  let index = 0;
  while ((m = BLOCK.exec(text)) !== null) {
    const code = m[1].trim();
    index += 1;
    if (!code) continue;
    total += 1;
    try {
      await mermaid.parse(code);
    } catch (err) {
      failures.push({
        file: path.relative(root, file),
        index,
        error: String((err && err.message) || err).slice(0, 300),
      });
    }
  }
}

console.log(`mermaid blocks: ${total} in ${files.length} files`);
console.log(`failures: ${failures.length}`);
for (const f of failures.slice(0, 50)) {
  console.log(`  FAIL  ${f.file} #${f.index}: ${f.error}`);
}
if (failures.length > 50) console.log(`  ... and ${failures.length - 50} more`);
process.exit(failures.length ? 1 : 0);
