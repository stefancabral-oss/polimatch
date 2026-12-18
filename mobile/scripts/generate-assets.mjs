// Gera o ícone e a abertura dos apps nativos a partir das imagens de origem
// em mobile/assets/ (ICM 92, #386). Rodar com `npm run assets` em mobile/;
// o resultado vai para dentro de mobile/ios e mobile/android e entra no git.
//
// - assets/icon-1024.png: cópia de app/public/brand/app-icon-1024.png, o
//   ícone do site.
// - assets/symbol.svg: cópia de app/public/brand/symbol-flat.svg, o símbolo.
//
// iPhone: o ícone é a própria imagem de 1024 (o sistema arredonda os cantos);
// a abertura é branca com o símbolo no centro.
// Android: os ícones antigos (até o Android 7.1) são a imagem reduzida, em
// quadrado e em círculo. O ícone adaptável (Android 8 em diante) tem duas
// camadas: o fundo é um degradê com as cores do fundo do ícone, e a frente são
// as duas cartas recortadas da imagem, na mesma proporção do ícone do site, o
// que as deixa dentro do círculo de 66 dp que nenhuma máscara corta. A
// abertura é branca com o símbolo no centro, também no Android 12 em diante.
import { copyFile, mkdir, rm, rmdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const mobileDir = fileURLToPath(new URL("../", import.meta.url));
const at = (...parts) => path.join(mobileDir, ...parts);

export const SOURCE_ICON = at("assets", "icon-1024.png");
export const SOURCE_SYMBOL = at("assets", "symbol.svg");

const IOS_ASSETS = at("ios", "App", "App", "Assets.xcassets");
const ANDROID_RES = at("android", "app", "src", "main", "res");

export const DENSITIES = Object.freeze({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 });
export const LEGACY_ICON_DP = 48;
export const ADAPTIVE_ICON_DP = 108;
// A parte visível do ícone adaptável é o quadrado central de 72 dp; o
// círculo de 66 dp no centro nunca é cortado.
export const ADAPTIVE_VIEWPORT_DP = 72;
export const ADAPTIVE_SAFE_DIAMETER_DP = 66;
// Ícone da abertura do Android 12 em diante: 288 dp, com o desenho dentro do
// círculo central de 192 dp. O mesmo arquivo vai no centro da abertura das
// versões anteriores.
export const SPLASH_ICON_DP = 288;
export const SPLASH_SYMBOL_DIAMETER_DP = 160;
// Abertura do iPhone (ICM 97): o símbolo pequeno no centro do fundo branco,
// sem esticar, como o Android. Antes era um quadrado de 2732 px que cobria a
// tela inteira; em 18/12/2026 o iPhone (simulador) tinha marcado essa
// abertura como ruim e o app abria numa tela preta. O quadrado tem 160 pontos
// e o símbolo, dentro de um círculo de 150 pontos, fica com cerca de um terço
// da largura de um iPhone, como antes.
export const IOS_SPLASH_POINTS = 160;
export const IOS_SPLASH_SYMBOL_POINTS = 150;
export const IOS_SPLASH_SCALES = Object.freeze({ "splash.png": 1, "splash@2x.png": 2, "splash@3x.png": 3 });
export const IOS_SPLASH_FILES = Object.freeze(Object.keys(IOS_SPLASH_SCALES));
// As imagens de 2732 px do modelo do Capacitor, que saem.
const IOS_OLD_SPLASH_FILES = Object.freeze(["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]);

const GOLD = [214, 181, 102];
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const PNG = { compressionLevel: 9, adaptiveFiltering: true };

/** Cores dos cantos da imagem, para o degradê do fundo do ícone adaptável. */
async function cornerColors(iconPath) {
  const { data, info } = await sharp(iconPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixel = (x, y) => {
    const index = (y * info.width + x) * info.channels;
    return [data[index], data[index + 1], data[index + 2]];
  };
  return { topLeft: pixel(0, 0), bottomRight: pixel(info.width - 1, info.height - 1) };
}

const hex = (rgb) => `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`;

/**
 * Recorta as duas cartas da imagem do ícone: tudo o que o fundo alcança sem
 * atravessar a borda dourada fica transparente. A máscara cresce 2 px para
 * levar junto a borda suavizada do dourado.
 */
export async function cardsCutout(iconPath) {
  const { data, info } = await sharp(iconPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const gold = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    gold[i] = Math.hypot(r - GOLD[0], g - GOLD[1], b - GOLD[2]) < 90 ? 1 : 0;
  }
  const outside = new Uint8Array(width * height);
  const stack = [];
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || gold[i]) continue;
    outside[i] = 1;
    const x = i % width;
    if (x > 0) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }
  let inside = Uint8Array.from(outside, (value) => (value ? 0 : 1));
  for (let pass = 0; pass < 2; pass++) {
    const grown = Uint8Array.from(inside);
    for (let i = 0; i < width * height; i++) {
      if (inside[i]) continue;
      const x = i % width;
      if ((x > 0 && inside[i - 1]) || (x < width - 1 && inside[i + 1]) || (i >= width && inside[i - width]) || (i < width * (height - 1) && inside[i + width])) grown[i] = 1;
    }
    inside = grown;
  }
  const rgba = Buffer.alloc(width * height * 4);
  let radius = 0;
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = data[i * 3];
    rgba[i * 4 + 1] = data[i * 3 + 1];
    rgba[i * 4 + 2] = data[i * 3 + 2];
    rgba[i * 4 + 3] = inside[i] ? 255 : 0;
    if (inside[i]) radius = Math.max(radius, Math.hypot((i % width) + 0.5 - width / 2, Math.floor(i / width) + 0.5 - height / 2));
  }
  const image = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return { image, width, radius };
}

/** O símbolo recortado no próprio desenho, num quadrado transparente. */
export async function symbolSquare(svgPath, size) {
  const rendered = await sharp(svgPath, { density: 72 * Math.ceil(size / 200) }).trim({ threshold: 0 }).png().toBuffer();
  const meta = await sharp(rendered).metadata();
  const side = Math.max(meta.width, meta.height);
  const square = await sharp(rendered)
    .extend({
      top: Math.floor((side - meta.height) / 2),
      bottom: Math.ceil((side - meta.height) / 2),
      left: Math.floor((side - meta.width) / 2),
      right: Math.ceil((side - meta.width) / 2),
      background: CLEAR,
    })
    .png()
    .toBuffer();
  const { data, info } = await sharp(square).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let radius = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 0) radius = Math.max(radius, Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2));
    }
  }
  return { image: square, side, radius };
}

/** Símbolo centrado num quadrado `canvas`, com o desenho dentro de um círculo de `diameter`. */
async function symbolOn(symbol, canvas, diameter, background) {
  const side = Math.max(1, Math.round((symbol.side * diameter) / (2 * symbol.radius)));
  const scaled = await sharp(symbol.image).resize(side, side, { kernel: "lanczos3" }).png().toBuffer();
  const offset = Math.round((canvas - side) / 2);
  return sharp({ create: { width: canvas, height: canvas, channels: 4, background } })
    .composite([{ input: scaled, left: offset, top: offset }])
    .png(PNG)
    .toBuffer();
}

async function write(file, buffer) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buffer);
}

const SPLASH_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Abertura até o Android 11: fundo branco com o símbolo no centro, sem esticar. -->
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@android:color/white" />
    <item>
        <bitmap android:gravity="center" android:src="@drawable/splash_icon" />
    </item>
</layer-list>
`;

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;

export async function generate() {
  const iconMeta = await sharp(SOURCE_ICON).metadata();
  if (iconMeta.width !== 1024 || iconMeta.height !== 1024 || iconMeta.hasAlpha) {
    throw new Error("assets/icon-1024.png precisa ter 1024 x 1024 e nenhuma transparência");
  }
  const written = [];
  const out = async (file, buffer) => {
    await write(file, buffer);
    written.push(path.relative(mobileDir, file));
  };

  // iPhone: o ícone é a imagem de origem, byte a byte.
  const iosIcon = path.join(IOS_ASSETS, "AppIcon.appiconset", "AppIcon-512@2x.png");
  await copyFile(SOURCE_ICON, iosIcon);
  written.push(path.relative(mobileDir, iosIcon));

  const symbol = await symbolSquare(SOURCE_SYMBOL, 2400);
  const splashSet = path.join(IOS_ASSETS, "Splash.imageset");
  for (const [name, scale] of Object.entries(IOS_SPLASH_SCALES)) {
    const iosSplash = await symbolOn(symbol, IOS_SPLASH_POINTS * scale, IOS_SPLASH_SYMBOL_POINTS * scale, WHITE);
    await out(path.join(splashSet, name), await sharp(iosSplash).flatten({ background: "#ffffff" }).png(PNG).toBuffer());
  }
  const splashImages = Object.entries(IOS_SPLASH_SCALES).map(([filename, scale]) => ({ idiom: "universal", filename, scale: `${scale}x` }));
  await out(path.join(splashSet, "Contents.json"), Buffer.from(`${JSON.stringify({ images: splashImages, info: { version: 1, author: "xcode" } }, null, 2)}\n`));
  for (const name of IOS_OLD_SPLASH_FILES) await rm(path.join(splashSet, name), { force: true });

  // Android: ícones antigos, quadrado e redondo.
  for (const [density, scale] of Object.entries(DENSITIES)) {
    const size = Math.round(LEGACY_ICON_DP * scale);
    const square = await sharp(SOURCE_ICON).resize(size, size, { kernel: "lanczos3" }).ensureAlpha().png(PNG).toBuffer();
    await out(path.join(ANDROID_RES, `mipmap-${density}`, "ic_launcher.png"), square);
    const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
    const round = await sharp(square).composite([{ input: circle, blend: "dest-in" }]).png(PNG).toBuffer();
    await out(path.join(ANDROID_RES, `mipmap-${density}`, "ic_launcher_round.png"), round);
  }

  // Android: ícone adaptável. A imagem inteira ocupa a parte visível (72 dp),
  // como no ícone do site; as cartas ficam dentro do círculo de 66 dp.
  const cutout = await cardsCutout(SOURCE_ICON);
  const cardsDiameterDp = (2 * cutout.radius * ADAPTIVE_VIEWPORT_DP) / cutout.width;
  if (cardsDiameterDp > ADAPTIVE_SAFE_DIAMETER_DP) {
    throw new Error(`as cartas ocupam ${cardsDiameterDp.toFixed(1)} dp e passam do círculo seguro de ${ADAPTIVE_SAFE_DIAMETER_DP} dp`);
  }
  const { topLeft, bottomRight } = await cornerColors(SOURCE_ICON);
  for (const [density, scale] of Object.entries(DENSITIES)) {
    const canvas = Math.round(ADAPTIVE_ICON_DP * scale);
    const art = Math.round(ADAPTIVE_VIEWPORT_DP * scale);
    const inset = Math.round((canvas - art) / 2);
    const cards = await sharp(cutout.image).resize(art, art, { kernel: "lanczos3" }).png().toBuffer();
    const foreground = await sharp({ create: { width: canvas, height: canvas, channels: 4, background: CLEAR } })
      .composite([{ input: cards, left: inset, top: inset }])
      .png(PNG)
      .toBuffer();
    await out(path.join(ANDROID_RES, `mipmap-${density}`, "ic_launcher_foreground.png"), foreground);
    const gradient = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}">
  <defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${inset}" y1="${inset}" x2="${inset + art}" y2="${inset + art}">
    <stop offset="0" stop-color="${hex(topLeft)}"/><stop offset="1" stop-color="${hex(bottomRight)}"/>
  </linearGradient></defs>
  <rect width="${canvas}" height="${canvas}" fill="url(#g)"/>
</svg>`);
    const background = await sharp(gradient).removeAlpha().png(PNG).toBuffer();
    await out(path.join(ANDROID_RES, `mipmap-${density}`, "ic_launcher_background.png"), background);
  }
  for (const name of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
    await out(path.join(ANDROID_RES, "mipmap-anydpi-v26", name), Buffer.from(adaptiveXml));
  }
  const middle = topLeft.map((value, index) => Math.round((value + bottomRight[index]) / 2));
  await out(
    path.join(ANDROID_RES, "values", "ic_launcher_background.xml"),
    Buffer.from(`<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${hex(middle).toUpperCase()}</color>\n</resources>\n`),
  );

  // Android: abertura. O mesmo símbolo serve ao Android 12 em diante (ícone
  // da abertura do sistema) e às versões anteriores (no centro do fundo branco).
  for (const [density, scale] of Object.entries(DENSITIES)) {
    const canvas = Math.round(SPLASH_ICON_DP * scale);
    const icon = await symbolOn(symbol, canvas, SPLASH_SYMBOL_DIAMETER_DP * scale, CLEAR);
    await out(path.join(ANDROID_RES, `drawable-${density}`, "splash_icon.png"), icon);
  }
  // As imagens de abertura do modelo do Capacitor (esticadas na tela) saem.
  await rm(path.join(ANDROID_RES, "drawable", "splash.png"), { force: true });
  for (const folder of ["land", "port"].flatMap((side) => Object.keys(DENSITIES).map((density) => `drawable-${side}-${density}`))) {
    await rm(path.join(ANDROID_RES, folder, "splash.png"), { force: true });
    await rmdir(path.join(ANDROID_RES, folder)).catch(() => {});
  }
  await out(path.join(ANDROID_RES, "drawable", "splash.xml"), Buffer.from(SPLASH_XML));
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const written = await generate();
  console.log(`${written.length} arquivos gerados:\n${written.join("\n")}`);
}
