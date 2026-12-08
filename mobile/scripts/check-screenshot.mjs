// Confere que a captura do simulador mostra uma tela desenhada, não uma tela
// lisa (branca, preta ou de uma cor só). Uso: node check-screenshot.mjs <png>
import { fileURLToPath } from "node:url";
import sharp from "sharp";

export const MIN_DRAWN_SHARE = 0.01;

/** Parte dos pixels que foge da cor mais comum da imagem. */
export async function drawnShare(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = info.width * info.height;
  const counts = new Map();
  for (let i = 0; i < pixels; i++) {
    const key = ((data[i * 3] >> 3) << 10) | ((data[i * 3 + 1] >> 3) << 5) | (data[i * 3 + 2] >> 3);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [dominant] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const base = [(dominant >> 10) << 3, ((dominant >> 5) & 31) << 3, (dominant & 31) << 3];
  let drawn = 0;
  for (let i = 0; i < pixels; i++) {
    const distance = Math.abs(data[i * 3] - base[0]) + Math.abs(data[i * 3 + 1] - base[1]) + Math.abs(data[i * 3 + 2] - base[2]);
    if (distance > 36) drawn++;
  }
  return { width: info.width, height: info.height, share: drawn / pixels };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error("uso: node check-screenshot.mjs <captura.png>");
    process.exit(2);
  }
  const result = await drawnShare(file);
  console.log(`${file}: ${result.width} x ${result.height}, ${(result.share * 100).toFixed(1)}% da tela desenhada`);
  if (result.share < MIN_DRAWN_SHARE) {
    console.error("A captura é uma tela lisa: o app não desenhou a página.");
    process.exit(1);
  }
}
