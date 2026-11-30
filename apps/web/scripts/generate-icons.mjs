// Rasterize the shared, repository-owned corn mark for browsers, PWA and iOS.
// Uses the project's Playwright Chromium; no network access or remote assets.
import { chromium } from "playwright";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
const publicDir = new URL("../public/", import.meta.url);
const iosAssets = new URL("../../ios/Porchday/Assets.xcassets/", import.meta.url);
const svg = await readFile(new URL("icon.svg", publicDir), "utf8");
// The shared mark is a resolved vector path. Preserve its geometry; the header
// uses winter blue on its light panel while the app icon uses white on blue.
const markPath = svg.match(/<path data-porchday-mark="true"[^>]+\/>/)?.[0];
const transform = svg.match(/<g data-porchday-mark-group="true" transform="([^"]+)"/)?.[1];
if (!markPath || !transform) throw new Error("Expected the shared Porchday vector mark");
await writeFile(new URL("logo.svg", publicDir), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="12 12 168 168"><g transform="${transform}">${markPath.replace('fill="#fffaf0"', 'fill="#365e73"')}</g></svg>\n`);
const browser = await chromium.launch({ headless: true });
try {
  for (const size of [180, 192, 512, 1024]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.route("**/*", route => route.abort());
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
    const output = new URL(size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`, publicDir);
    await writeFile(output, await page.screenshot({ type: "png", omitBackground: false }));
    await page.close();
  }
  await copyFile(new URL("icon-1024.png", publicDir), new URL("AppIcon.appiconset/icon-1024.png", iosAssets));
  const mark = new URL("PorchdayMark.imageset/", iosAssets);
  await mkdir(mark, { recursive: true });
  await copyFile(new URL("icon-512.png", publicDir), new URL("corn.png", mark));
  await writeFile(new URL("Contents.json", mark), JSON.stringify({
    images: [{ filename: "corn.png", idiom: "universal" }],
    info: { author: "xcode", version: 1 },
  }, null, 2) + "\n");
} finally {
  await browser.close();
}
