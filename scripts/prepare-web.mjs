import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_DIR = path.join(ROOT_DIR, 'www');

const FILES_TO_COPY = [
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'icon.svg',
  'sw.js',
];

const DIRS_TO_COPY = ['src', 'assets', 'vendor'];

function copyDirFiltered(src, dest, excludeRelPaths = new Set()) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    const relFromRoot = path.relative(ROOT_DIR, srcPath).replace(/\\/g, '/');
    if (excludeRelPaths.has(relFromRoot)) continue;

    if (entry.isDirectory()) {
      copyDirFiltered(srcPath, destPath, excludeRelPaths);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

fs.rmSync(WWW_DIR, { recursive: true, force: true });
fs.mkdirSync(WWW_DIR, { recursive: true });

for (const file of FILES_TO_COPY) {
  const srcPath = path.join(ROOT_DIR, file);
  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, path.join(WWW_DIR, file));
  }
}

const EXCLUDED_DIRS = new Set(['assets/previews']);
for (const dir of DIRS_TO_COPY) {
  const srcDir = path.join(ROOT_DIR, dir);
  if (fs.existsSync(srcDir)) {
    copyDirFiltered(srcDir, path.join(WWW_DIR, dir), EXCLUDED_DIRS);
  }
}

console.log(`Prepared web assets in ${WWW_DIR}`);
