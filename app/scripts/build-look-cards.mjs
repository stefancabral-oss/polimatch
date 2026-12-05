// Cartas da pesquisa de looks (ICM 91, #378).
//
// Cada carta é uma das 12 fotos que o responsável pelo projeto enviou em
// 05/12/2026, inteira: sem moldura, sem placa de nome, sem texto e sem marca
// por cima. A foto não é editada: perde uma faixa de cada lado, ao centro,
// para ficar na proporção das outras cartas (5 por 7), e é redimensionada com
// a carta. O nome da carta é o da roupa e só existe em texto (catálogo e
// tela); não está desenhado na imagem.
//
// As fotos são feitas com IA, e isso é dito: 11 dos 12 arquivos trazem
// embutido um bloco de credenciais de conteúdo (C2PA) que declara a imagem
// como gerada por IA; o 12º não traz o bloco e é da mesma série. A assinatura
// do bloco não foi validada. Por isso o catálogo e o manifesto marcam as 12
// cartas com `aiAssisted`, o desenho de origem diz "foto feita com IA" e a
// pesquisa leva a observação "Fotos feitas com IA." (shared/photo-survey.js).
// Este roteiro confere, arquivo por arquivo, se o bloco existe e o que ele
// declara, contra o que sources.json registra. O roteiro foi escrito por um
// agente de IA (CREDITS.md, "Cartas de looks — estágio 91").
//
// Entradas, as duas no repositório, na pasta do estágio:
//   stages/91_pesquisa_de_looks/output/sources.json   código, nome, arquivo,
//                                                     hash e tamanho de cada
//                                                     foto, e se ela traz as
//                                                     credenciais de conteúdo
//   stages/91_pesquisa_de_looks/output/sources/       as fotos como chegaram,
//                                                     sem alteração
//
// Saídas: o desenho de origem de cada carta (SVG, que aponta para a foto), os
// dois tamanhos publicados (WebP), as entradas da edição "looks-v1" no
// catálogo do app, o manifesto do estágio com o hash de cada arquivo e a
// folha de conferência.
//
// Uso, a partir de app/:  node scripts/build-look-cards.mjs
// O catálogo (app/src/clothes-cards.json) também guarda as 16 cartas de
// roupas do estágio 73: este roteiro só troca as entradas da edição dele e
// deixa as outras como estão, na ordem em que estão.
// Precisa do Chromium do Playwright e do `cwebp` no PATH. Os arquivos gravados
// saíram do Chromium headless shell 1187 e do cwebp 1.6.0. Em outra máquina, ou
// com outra versão, os WebP podem sair diferentes: o resultado é conferido
// pelos hashes gravados, não refeito no CI.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { LOOKS_CARD_IDS } from "../../shared/photo-survey.js";

const WIDTH = 1060;
const HEIGHT = 1484;
const EDITION = "looks-v1";
const VERSION = "v01";
// Qualidade do WebP: 90, a mesma das cartas de roupas do estágio 73. A carta
// é fotografia de ponta a ponta e o que se compara é o tecido: com 90 a renda
// e a franja ficam nítidas em 1060 de largura, e o maior arquivo fica perto de
// 150.000 bytes, bem abaixo do teto de 600.000 que o teste cobra.
const WEBP_QUALITY = "90";

const STAGE = "stages/91_pesquisa_de_looks";
const repo = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const SOURCES_JSON = repo(`${STAGE}/output/sources.json`);
const SOURCES_DIR = repo(`${STAGE}/output/sources`);
const MASTERS_DIR = repo(`${STAGE}/output/masters`);
const PUBLIC_DIR = repo("app/public/chromas/looks");
const CATALOG = repo("app/src/clothes-cards.json");
const MANIFEST = repo(`${STAGE}/output/manifest.json`);
const SHEET = repo(`${STAGE}/references/cartas-looks.jpg`);

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const WHAT = "carta da pesquisa de looks do PoliMatch";
const CHANGES = "corte nas laterais, ao centro, e redimensionamento; a foto não foi editada";
const ASSEMBLY = "recebida como está, só cortada nas laterais e redimensionada; carta montada por código (app/scripts/build-look-cards.mjs), escrito por agente de IA";
// Como a imagem foi feita, pelo que o próprio arquivo diz. A foto sem o bloco
// de credenciais não declara nada: entra como as outras por ser da mesma série.
const toolLine = (card, declaring) => (card.contentCredentials
  ? `imagem gerada por IA (é o que declaram as credenciais de conteúdo embutidas no arquivo; a assinatura não foi validada), ${ASSEMBLY}`
  : `imagem tratada como gerada por IA: este arquivo não traz credenciais de conteúdo, e é da mesma série das outras ${declaring}, que trazem e declaram geração por IA (assinatura não validada); ${ASSEMBLY}`);

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const escapeXml = (value) => String(value).replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
const round2 = (value) => Math.round(value * 100) / 100;

/**
 * O bloco de credenciais de conteúdo (C2PA) de um PNG: o trecho `caBX`. Sem
 * o trecho, ou quando o arquivo não é PNG, devolve null.
 */
function contentCredentialsBlock(bytes) {
  if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  for (let at = 8; at + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(at);
    if (bytes.subarray(at + 4, at + 8).toString("latin1") === "caBX") return bytes.subarray(at + 8, at + 8 + length);
    at += 12 + length;
  }
  return null;
}

/**
 * O desenho de origem: a foto cobre a carta inteira, centrada. Com
 * `xMidYMid slice` a foto é ampliada até cobrir a carta e o que passa da
 * borda fica de fora, por igual dos dois lados. Não há mais nada no desenho.
 * A descrição leva o hash da foto: trocar a foto muda o desenho e, com ele,
 * o nome dos arquivos publicados.
 */
function cardSvg(card, href, sourceSha256) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
  <title>${escapeXml(card.name)} — ${WHAT}</title>
  <desc>Foto feita com IA, inteira, sem moldura e sem texto: ${escapeXml(card.file)} (sha256 ${sourceSha256}), cortada só nas laterais, ao centro.</desc>
  <image href="${escapeXml(href)}" x="0" y="0" width="${WIDTH}" height="${HEIGHT}" preserveAspectRatio="xMidYMid slice"/>
</svg>
`;
}

/**
 * O que o corte tira da foto, em px da própria foto. A carta é 5 por 7; a
 * foto precisa ser mais larga que isso, para o corte ser só nas laterais.
 */
function sideCrop(card, width, height) {
  const kept = (height * WIDTH) / HEIGHT;
  if (kept > width) throw new Error(`${card.id}: a foto (${width}×${height}) é mais estreita que a carta; o corte teria de ser em cima e embaixo`);
  const side = round2((width - kept) / 2);
  return { left: side, right: side, top: 0, bottom: 0, unit: "px da foto de origem" };
}

// ---------------------------------------------------------------------------
// Geração

const cards = JSON.parse(readFileSync(SOURCES_JSON, "utf8"));
if (JSON.stringify(cards.map((card) => card.id)) !== JSON.stringify(LOOKS_CARD_IDS)) {
  throw new Error("sources.json e LOOKS_CARD_IDS (shared/photo-survey.js) não listam as mesmas cartas na mesma ordem");
}

mkdirSync(MASTERS_DIR, { recursive: true });
mkdirSync(PUBLIC_DIR, { recursive: true });
for (const name of readdirSync(MASTERS_DIR)) rmSync(join(MASTERS_DIR, name));
for (const name of readdirSync(PUBLIC_DIR)) rmSync(join(PUBLIC_DIR, name));

const work = mkdtempSync(join(tmpdir(), "looks-"));
// LOOK_CARDS_CHROMIUM aponta para outro Chromium quando o do Playwright
// instalado não está na máquina.
const browser = await chromium.launch(process.env.LOOK_CARDS_CHROMIUM ? { executablePath: process.env.LOOK_CARDS_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent("<!doctype html><html><body></body></html>");

// O tamanho da foto, como o navegador a desenha.
const imageSize = (dataUrl) => page.evaluate(async (url) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return [image.naturalWidth, image.naturalHeight];
}, dataUrl);

const catalog = [];
const manifest = [];
const sheetTiles = [];
// Quantas fotos trazem as credenciais de conteúdo, pela lista de origem.
const declaring = cards.filter((card) => card.contentCredentials === true).length;

for (const card of cards) {
  const sourceBytes = readFileSync(join(SOURCES_DIR, card.file));
  const sourceSha256 = sha256(sourceBytes);
  if (sourceSha256 !== card.sha256) throw new Error(`${card.id}: a foto em sources/ não é a que sources.json registra`);
  const mime = MIME[extname(card.file).toLowerCase()];
  if (!mime) throw new Error(`${card.id}: tipo de arquivo não aceito (${card.file})`);
  const dataUrl = `data:${mime};base64,${sourceBytes.toString("base64")}`;
  const [width, height] = await imageSize(dataUrl);
  if (width !== card.width || height !== card.height) throw new Error(`${card.id}: a foto tem ${width}×${height}, e sources.json diz ${card.width}×${card.height}`);
  const crop = sideCrop(card, width, height);
  // As credenciais de conteúdo: o arquivo traz o bloco, ou não traz, como a
  // lista de origem diz; e o bloco declara o tipo de origem que ela registra.
  const block = contentCredentialsBlock(sourceBytes);
  if (typeof card.contentCredentials !== "boolean" || Boolean(block) !== card.contentCredentials) throw new Error(`${card.id}: sources.json não diz certo se a foto traz credenciais de conteúdo`);
  if (block && !(typeof card.declaredSourceType === "string" && card.declaredSourceType && block.includes("c2pa") && block.includes(card.declaredSourceType))) throw new Error(`${card.id}: as credenciais de conteúdo não declaram o que sources.json registra`);
  if (!block && (card.declaredSourceType !== undefined || sourceBytes.includes("c2pa"))) throw new Error(`${card.id}: foto sem credenciais de conteúdo, mas com declaração de origem`);

  // O desenho de origem aponta para a foto pelo caminho; para desenhar, a foto entra embutida.
  const masterPath = join(MASTERS_DIR, `${card.id}.svg`);
  writeFileSync(masterPath, cardSvg(card, `../sources/${card.file}`, sourceSha256));
  const masterSha256 = sha256(readFileSync(masterPath));

  await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">${cardSvg(card, dataUrl, sourceSha256)}</body></html>`);
  await page.waitForFunction(() => document.querySelector("image").getBBox().width > 0);
  await page.evaluate(async () => { const probe = new Image(); probe.src = document.querySelector("image").getAttribute("href"); await probe.decode(); });
  const png = join(work, `${card.id}.png`);
  await page.screenshot({ path: png, type: "png", clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });

  // O nome do arquivo publicado leva o começo do hash do desenho de origem.
  const base = `${card.id}-${VERSION}-${masterSha256.slice(0, 8)}`;
  const variants = [[WIDTH, HEIGHT], [WIDTH / 2, HEIGHT / 2]].map(([variantWidth, variantHeight]) => {
    const file = `${base}-${variantWidth}.webp`;
    execFileSync("cwebp", ["-quiet", "-q", WEBP_QUALITY, "-m", "6", "-sharp_yuv", "-resize", String(variantWidth), String(variantHeight), png, "-o", join(PUBLIC_DIR, file)]);
    const bytes = readFileSync(join(PUBLIC_DIR, file));
    return { src: `/chromas/looks/${file}`, width: variantWidth, height: variantHeight, sha256: sha256(bytes), bytes: bytes.length };
  }).sort((left, right) => left.width - right.width);

  // Com `aiAssisted` (a foto é feita com IA) e sem `drawnByCode` (a carta é a
  // foto, não um desenho feito por código).
  catalog.push({
    id: card.id,
    name: card.name,
    src: variants[0].src,
    srcset: variants.map((variant) => `${variant.src} ${variant.width}w`).join(", "),
    width: WIDTH,
    height: HEIGHT,
    aiAssisted: true,
    edition: EDITION,
    masterSha256,
  });
  manifest.push({
    id: card.id,
    name: card.name,
    master: `${STAGE}/output/masters/${card.id}.svg`,
    masterSha256,
    aiAssisted: true,
    source: {
      file: `${STAGE}/output/sources/${card.file}`,
      sha256: sourceSha256,
      bytes: sourceBytes.length,
      width,
      height,
      receivedOn: card.receivedOn,
      contentCredentials: card.contentCredentials,
      ...(card.contentCredentials ? { declaredSourceType: card.declaredSourceType } : {}),
    },
    crop,
    changes: CHANGES,
    tool: toolLine(card, declaring),
    variants,
  });
  const small = readFileSync(join(PUBLIC_DIR, `${base}-${WIDTH / 2}.webp`));
  sheetTiles.push({ name: card.name, id: card.id, url: `data:image/webp;base64,${small.toString("base64")}` });
}

// Folha de conferência: as 12 cartas publicadas lado a lado, cada uma com o
// nome e o código embaixo (a carta não traz nome desenhado).
const columns = 4;
await page.setViewportSize({ width: 24 + columns * (265 + 24), height: 400 });
await page.setContent(`<!doctype html><html><body style="margin:0;padding:24px;background:#f3f4f6;display:grid;grid-template-columns:repeat(${columns},265px);gap:24px;justify-content:center;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#111418">
  ${sheetTiles.map((tile) => `<figure style="margin:0"><img src="${tile.url}" width="265" height="371" alt="" style="display:block;border-radius:10px;box-shadow:0 8px 20px rgba(16,24,40,.14)"><figcaption style="padding-top:8px;font-size:15px;font-weight:700;line-height:1.3">${escapeXml(tile.name)}<br><span style="font-size:12px;font-weight:400;color:#5b6470">${escapeXml(tile.id)}</span></figcaption></figure>`).join("\n  ")}
</body></html>`);
await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
mkdirSync(dirname(SHEET), { recursive: true });
await page.screenshot({ path: SHEET, type: "jpeg", quality: 86, fullPage: true });
await browser.close();
rmSync(work, { recursive: true, force: true });

// O catálogo é o mesmo das cartas de roupas do estágio 73. Só as entradas
// desta edição são trocadas; as outras ficam como estão, à frente.
const previous = JSON.parse(readFileSync(CATALOG, "utf8"));
const kept = previous.filter((entry) => entry.edition !== EDITION);
const repeated = catalog.filter((entry) => kept.some((other) => other.id === entry.id));
if (repeated.length) throw new Error(`código de carta já usado por outra edição do catálogo: ${repeated.map((entry) => entry.id).join(", ")}`);
writeFileSync(CATALOG, `${JSON.stringify([...kept, ...catalog], null, 2)}\n`);
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${catalog.length} cartas geradas em ${PUBLIC_DIR}`);
