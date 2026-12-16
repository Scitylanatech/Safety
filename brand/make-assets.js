// Regenerates every logo PNG (app icons, splash, favicons, email logo) from the SVGs in this folder.
//   npm i --no-save @resvg/resvg-js@2
//   node brand/make-assets.js . SpaceGrotesk-Medium.ttf SpaceGrotesk-Bold.ttf
// Space Grotesk is free from Google Fonts; use static Medium (500) and Bold (700) files.
const fs = require('fs'), path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const [,, repo, ...fonts] = process.argv;
const B = (f) => fs.readFileSync(path.join(repo, 'brand', f), 'utf8');
const inner = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const png = (svg, w, out) => {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: w }, font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Space Grotesk' } });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, r.render().asPng()); console.log(out);
};
// place a 96-unit mark of `size` px centred on a square canvas
const canvas = (n, markSvg, size, bg) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${n} ${n}">
${bg ? `<rect width="${n}" height="${n}" fill="${bg}"/>` : ''}
<g transform="translate(${(n - size) / 2} ${(n - size) / 2}) scale(${size / 96})">${inner(markSvg)}</g></svg>`;
const NAVY = '#0B1220', A = path.join(repo, 'mobile/assets'), P = path.join(repo, 'server/public/brand');
const dark = B('mark-dark.svg');
png(canvas(1024, dark, 640, NAVY), 1024, `${A}/icon.png`);
png(canvas(1024, dark, 600), 1024, `${A}/android-icon-foreground.png`);
png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${NAVY}"/></svg>`, 1024, `${A}/android-icon-background.png`);
// monochrome: white shield with the S knocked out
const mono = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><defs><mask id="m">${inner(dark).replace(/#3EE6B5/g, '#fff').replace(/#0B1220/g, '#000')}</mask></defs><rect width="96" height="96" fill="#fff" mask="url(#m)"/></svg>`;
png(canvas(1024, mono, 600), 1024, `${A}/android-icon-monochrome.png`);
png(canvas(1024, dark, 1024), 1024, `${A}/splash-icon.png`);
png(canvas(96, B('mark-small.svg'), 96), 48, `${A}/favicon.png`);
png(canvas(96, dark, 80), 96, `${A}/mark.png`); // in-app header
png(canvas(96, dark, 96), 360, `${A}/mark-large.png`); // landing page animation
// white "safeng" wordmark for the landing page
png(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120" viewBox="0 0 400 120"><text x="200" y="88" text-anchor="middle" font-family="Space Grotesk" font-weight="700" font-size="104" letter-spacing="-3" fill="#FFFFFF">safeng</text></svg>`, 800, `${A}/wordmark.png`);
png(B('logo.svg'), 560, `${P}/logo.png`);       // email header (shown at 280px)
png(B('logo-dark.svg'), 560, `${P}/logo-dark.png`);
png(canvas(96, B('mark-small.svg'), 96), 64, `${P}/favicon.png`);
png(canvas(1024, dark, 640, NAVY), 180, `${P}/apple-touch-icon.png`);
// web app: iPhone home-screen icon and install icons (opaque navy, so iOS never fills black)
const W = path.join(repo, 'mobile/public');
png(canvas(1024, dark, 640, NAVY), 180, `${W}/apple-touch-icon.png`);
png(canvas(1024, dark, 640, NAVY), 192, `${W}/icon-192.png`);
png(canvas(1024, dark, 640, NAVY), 512, `${W}/icon-512.png`);
png(canvas(1024, dark, 560, NAVY), 512, `${W}/icon-maskable-512.png`);
