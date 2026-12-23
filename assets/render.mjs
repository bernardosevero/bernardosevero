// Redraws the README art from the website's own village image and fonts.
// Usage: node assets/render.mjs <path to a bernardosevero.dev checkout with npm ci done>
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const site = path.resolve(process.argv[2] ?? '../bernardosevero.dev');
const require = createRequire(path.join(site, 'package.json'));
const { chromium } = require('playwright');
const sharp = require('sharp');
const out = import.meta.dirname;

const name = 'Bernardo Severo';
const role = 'Product engineer with 7+ years of experience';
const buttons = { resume: 'Resume', projects: 'Projects', blog: 'Blog', linkedin: 'LinkedIn' };

// Plays once and stays under 5 seconds, so it needs no pause control (WCAG 2.2.2).
const frameMs = 125;
const frameCount = 36;
const charsPerFrame = 2;

const uri = async (file, type) =>
  `data:${type};base64,${(await readFile(path.join(site, file))).toString('base64')}`;
const [village, vt323] = await Promise.all([
  uri('public/images/village.webp', 'image/webp'),
  uri('node_modules/@fontsource/vt323/files/vt323-latin-400-normal.woff2', 'font/woff2'),
]);

const css = `
@font-face { font-family: VT323; src: url(${vt323}); }
* { box-sizing: border-box; margin: 0; }
body { background: transparent; }
.hero { position: relative; display: grid; place-items: center; overflow: hidden; border-radius: 6px;
  background: url(${village}); }
#hero { width: 846px; height: 124px; background-size: 846px auto; background-position: 0 -135px; }
#hero .sign { padding: 6px; }
#hero .paper { padding: 3px 24px 6px; font-size: 23px; }
#hero .paper b { font-size: 34px; }
#hero-phone { width: 340px; height: 168px; background-size: 700px auto; background-position: -170px -70px; }
.fly { position: absolute; width: 4px; height: 4px; background: #fff0a0; box-shadow: 0 0 6px 2px #f8c454aa; }
.sign { padding: 9px; background: linear-gradient(#845333, #704126 60%, #59321f); border: 3px solid #321b10;
  box-shadow: inset 0 3px #ab794c, inset 3px 0 #a06b3f, inset -3px -3px #241910; }
.paper { padding: 8px 26px 11px; font: 26px/1.1 VT323; text-align: center; color: #301a0d; background: #ecd59c;
  border: 2px solid #f9e5b1; outline: 2px solid #321b10; }
.paper b { display: block; font-size: 40px; font-weight: 400; }
#hero-phone .paper { width: 270px; padding: 6px 12px 9px; font-size: 22px; text-wrap: balance; }
#hero-phone .paper b { font-size: 32px; }
.hidden { visibility: hidden; }
.button { display: inline-block; width: 132px; height: 44px; font: 24px/36px VT323; text-align: center; color: #fff0cb;
  text-shadow: 2px 2px #173e2d; background: #2e704d; border: 3px solid #173e2d;
  box-shadow: inset 0 3px #9ec578, inset 3px 0 #429365, inset -3px -3px #1f5239; }
#resume { color: #301a0d; text-shadow: none; background: #f8c454; border-color: #5a3a12;
  box-shadow: inset 0 3px #fff0a0, inset 3px 0 #fbd777, inset -3px -3px #b58242; }`;

const letters = [...role].map((c) => `<span class="char">${c}</span>`).join('');
const sign = (text) => `<div class="sign"><div class="paper"><b>${name}</b>${text}</div></div>`;
const html = `<style>${css}</style>
<div class="hero" id="hero">${'<i class="fly"></i>'.repeat(6)}${sign(letters)}</div>
<div class="hero" id="hero-phone">${sign(role)}</div>
${Object.entries(buttons).map(([id, label]) => `<div class="button" id="${id}">${label}</div>`).join('')}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 600 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);

  const overflowing = await page.evaluate(() =>
    [...document.querySelectorAll('.hero, .button')].filter(
      (box) => box.scrollHeight > box.clientHeight || box.scrollWidth > box.clientWidth,
    ).map((box) => box.id),
  );
  if (overflowing.length > 0) throw new Error(`Text does not fit: ${overflowing.join(', ')}`);

  const draw = (frame) =>
    page.evaluate(
      ({ frame, charsPerFrame }) => {
        document.querySelectorAll('.fly').forEach((fly, i) => {
          const side = i % 2 === 0 ? 24 + i * 14 : 846 - 10 - i * 18;
          fly.style.left = `${Math.round(side + Math.sin(frame / 7 + i * 2) * 14)}px`;
          fly.style.top = `${Math.round(20 + ((i * 47) % 80) + Math.cos(frame / 5 + i) * 10)}px`;
        });
        document.querySelectorAll('.char').forEach((c, i) => c.classList.toggle('hidden', i >= frame * charsPerFrame));
      },
      { frame, charsPerFrame },
    );

  const hero = page.locator('#hero');
  const frames = [];
  for (let frame = 0; frame < frameCount; frame += 1) {
    await draw(frame);
    frames.push(await hero.screenshot({ omitBackground: true }));
  }
  const animation = await sharp(frames, { join: { animated: true }, limitInputPixels: false })
    .webp({ quality: 78, effort: 4, loop: 1, delay: frames.map(() => frameMs) })
    .toFile(path.join(out, 'hero.webp'));
  await sharp(frames.at(-1)).webp({ quality: 85 }).toFile(path.join(out, 'hero-still.webp'));
  const phone = await page.locator('#hero-phone').screenshot({ omitBackground: true });
  await sharp(phone).webp({ quality: 85 }).toFile(path.join(out, 'hero-phone.webp'));
  for (const id of Object.keys(buttons)) {
    await page.locator(`#${id}`).screenshot({ path: path.join(out, `button-${id}.png`) });
  }
  console.log(`hero.webp: ${Math.round(animation.size / 1000)} KB`);
} finally {
  await browser.close();
}
