const { copyFileSync, mkdirSync } = require('node:fs');
const { dirname, join } = require('node:path');

const root = join(__dirname, '..');
const files = [
  ['node_modules/marked/lib/marked.umd.js', 'vendor/marked/marked.umd.js'],
  ['node_modules/marked/LICENSE', 'vendor/marked/LICENSE'],
  ['node_modules/marked-highlight/lib/index.umd.js', 'vendor/marked-highlight/index.umd.js'],
  ['node_modules/marked-highlight/LICENSE', 'vendor/marked-highlight/LICENSE'],
  ['node_modules/dompurify/dist/purify.min.js', 'vendor/dompurify/purify.min.js'],
  ['node_modules/dompurify/LICENSE', 'vendor/dompurify/LICENSE'],
  ['node_modules/@highlightjs/cdn-assets/highlight.min.js', 'vendor/highlight/highlight.min.js'],
  ['node_modules/@highlightjs/cdn-assets/styles/github.min.css', 'vendor/highlight/github.min.css'],
  ['node_modules/@highlightjs/cdn-assets/LICENSE', 'vendor/highlight/LICENSE']
];

for (const [source, destination] of files) {
  const target = join(root, destination);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(root, source), target);
}
