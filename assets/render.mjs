// Redraws the README art from the website's own images and fonts.
// Usage: node assets/render.mjs <path to a bernardosevero.dev checkout with npm ci done>
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const site = path.resolve(process.argv[2] ?? '../bernardosevero.dev');
const require = createRequire(path.join(site, 'package.json'));
const { chromium } = require('playwright');
const sharp = require('sharp');
const out = import.meta.dirname;

const greeting = "Welcome, traveler! I'm Bernardo.";
const intro = 'A product engineer from Brazil, building with AI, the web, and real people in mind.';
const prompt = 'Where would you like to go?';
const buttons = { resume: 'Resume', projects: 'Projects', blog: 'Blog', books: 'Books', mcp: 'Ask your AI' };

const frameMs = 125;
const frameCount = 112;
const charsPerFrame = 4;

const uri = async (file, type) =>
  `data:${type};base64,${(await readFile(path.join(site, file))).toString('base64')}`;
const [village, wizard, tiny5, vt323] = await Promise.all([
  uri('public/images/village.webp', 'image/webp'),
  uri('src/assets/bernardo-wizard.png', 'image/png'),
  uri('node_modules/@fontsource/tiny5/files/tiny5-latin-700-normal.woff2', 'font/woff2'),
  uri('node_modules/@fontsource/vt323/files/vt323-latin-400-normal.woff2', 'font/woff2'),
]);

const css = `
@font-face { font-family: Tiny5; font-weight: 700; src: url(${tiny5}); }
@font-face { font-family: VT323; src: url(${vt323}); }
* { box-sizing: border-box; margin: 0; }
body { background: transparent; }
#hero { position: relative; width: 830px; height: 400px; overflow: hidden; border-radius: 6px;
  background: url(${village}) 0 -20px / 830px auto; }
.fly { position: absolute; width: 6px; height: 6px; background: #fff0a0; box-shadow: 0 0 8px 3px #f8c454aa; }
.box { position: absolute; left: 14px; right: 14px; bottom: 14px; height: 216px; padding: 14px;
  background: linear-gradient(#845333, #704126 60%, #59321f); border: 3px solid #321b10;
  box-shadow: inset 0 3px #ab794c, inset 3px 0 #a06b3f, inset -3px -3px #241910, 0 5px 0 #2a201b; display: flex; gap: 14px; }
.name { position: absolute; top: -26px; left: 14px; padding: 3px 16px 5px; font: 700 23px Tiny5; color: #fff0cb;
  text-transform: uppercase; background: #2e704d; border: 3px solid #173e2d; box-shadow: inset 0 3px #9ec578; }
.box img { width: 182px; height: 182px; border: 3px solid #321b10; outline: 2px solid #f8c454; outline-offset: -5px; }
.text { position: relative; flex: 1; padding: 10px 20px; font: 28px/1.08 VT323; color: #301a0d;
  background: #ecd59c; border: 3px solid #f9e5b1; outline: 3px solid #321b10; }
.text p + p { margin-top: 9px; }
.text p:first-child { font-size: 34px; }
.hidden { visibility: hidden; }
#arrow { position: absolute; right: 18px; bottom: 10px; width: 0; border: 9px solid transparent; border-top: 11px solid #704129; border-bottom: 0; }
.button { display: inline-block; width: 158px; height: 52px; font: 27px/43px VT323; text-align: center; color: #fff0cb;
  text-shadow: 2px 2px #173e2d; background: #2e704d; border: 3px solid #173e2d; box-shadow: inset 0 3px #9ec578, inset 3px 0 #429365, inset -3px -3px #1f5239; }`;

const letters = (text) => [...text].map((c) => `<span class="char">${c}</span>`).join('');
const html = `<style>${css}</style>
<div id="hero">${'<i class="fly"></i>'.repeat(9)}
  <div class="box"><div class="name">Bernardo</div><img src="${wizard}">
    <div class="text">${[greeting, intro, prompt].map((t) => `<p>${letters(t)}</p>`).join('')}<i id="arrow"></i></div>
  </div>
</div>
${Object.entries(buttons).map(([id, label]) => `<div class="button" id="${id}">${label}</div>`).join('')}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 860, height: 700 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));

  const overflows = await page.evaluate(() => {
    const box = document.querySelector('.text');
    return box.scrollHeight > box.clientHeight;
  });
  if (overflows) throw new Error('The dialogue text does not fit its box; shorten it.');

  // Every motion repeats a whole number of times per loop, so the last frame meets the first.
  const draw = (frame) =>
    page.evaluate(
      ({ frame, frameCount, charsPerFrame }) => {
        const turn = (frame / frameCount) * Math.PI * 2;
        document.querySelectorAll('.fly').forEach((fly, i) => {
          fly.style.left = `${Math.round((40 + i * 92 + Math.sin(turn + i * 2) * 26) / 2) * 2}px`;
          fly.style.top = `${Math.round((30 + ((i * 47) % 100) + Math.cos(turn * 2 + i) * 12) / 2) * 2}px`;
          fly.style.opacity = Math.sin(turn * 3 + i * 1.7) > -0.2 ? '1' : '0';
        });
        const chars = document.querySelectorAll('.char');
        const typed = frame * charsPerFrame;
        chars.forEach((c, i) => c.classList.toggle('hidden', i >= typed));
        const arrow = document.querySelector('#arrow');
        arrow.classList.toggle('hidden', typed < chars.length);
        arrow.style.marginBottom = frame % 8 < 4 ? '0' : '4px';
      },
      { frame, frameCount, charsPerFrame },
    );

  const hero = page.locator('#hero');
  const frames = [];
  for (let frame = 0; frame < frameCount; frame += 1) {
    await draw(frame);
    frames.push(await hero.screenshot({ omitBackground: true }));
  }
  const animation = await sharp(frames, { join: { animated: true }, limitInputPixels: false })
    .webp({ quality: 80, effort: 3, loop: 0, delay: frames.map(() => frameMs) })
    .toFile(path.join(out, 'hero.webp'));
  await sharp(frames.at(-1)).webp({ quality: 88 }).toFile(path.join(out, 'hero-still.webp'));
  for (const id of Object.keys(buttons)) {
    await page.locator(`#${id}`).screenshot({ path: path.join(out, `button-${id}.png`) });
  }
  console.log(`hero.webp: ${(animation.size / 1e6).toFixed(2)} MB`);
} finally {
  await browser.close();
}
