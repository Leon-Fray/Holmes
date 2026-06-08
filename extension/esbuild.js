const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const watch = process.argv.includes('--watch');
const distDir = path.join(__dirname, 'dist');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

const webviewDist = path.join(distDir, 'webview');
if (!fs.existsSync(webviewDist)) {
  fs.mkdirSync(webviewDist, { recursive: true });
}

fs.copyFileSync(
  path.join(__dirname, 'src', 'webview', 'main.css'),
  path.join(webviewDist, 'main.css')
);

const common = {
  bundle: true,
  minify: false,
  sourcemap: true,
  logLevel: 'info',
};

const extensionCtx = esbuild.context({
  ...common,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  platform: 'node',
  external: ['vscode'],
  format: 'cjs',
  target: 'node18',
});

const webviewCtx = esbuild.context({
  ...common,
  entryPoints: ['src/webview/main.ts'],
  outfile: 'dist/webview/main.js',
  platform: 'browser',
  format: 'iife',
  target: 'es2020',
});

async function main() {
  const ext = await extensionCtx;
  const web = await webviewCtx;

  if (watch) {
    await ext.watch();
    await web.watch();
    console.log('[holmes] watching...');
  } else {
    await ext.rebuild();
    await web.rebuild();
    await ext.dispose();
    await web.dispose();
    console.log('[holmes] build complete');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
