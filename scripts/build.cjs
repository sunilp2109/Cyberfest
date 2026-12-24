const { cpSync, copyFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');
cpSync(resolve(root, 'public'), dist, { recursive: true });
copyFileSync(resolve(root, 'vendor/jsQR.js'), resolve(dist, 'jsQR.js'));
copyFileSync(resolve(root, 'vendor/LICENSE-jsQR.txt'), resolve(dist, 'LICENSE-jsQR.txt'));
