import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import CATALOG from "./celebrity-cards.json" with { type: "json" };
import CLOTHES from "./clothes-cards.json" with { type: "json" };
import ARTS from "./political-chromas.json" with { type: "json" };
import { PHOTO_SURVEYS, photoSurveyById } from "../../shared/photo-survey.js";
import { PALETTE, PHOTO_STAGES, assignThemes, cardSvg, creditLine, creditSections, licenseAddress, placement, themesFor } from "../scripts/celebrity-cards-lib.mjs";

// As cartas de foto das duas pesquisas novas do ICM 78 (#357): Política 2026
// (politica-2026-03) e Famosos 2026 (famosos-02). Elas seguem o padrão do
// estágio 74 (src/celebrity-cards.test.js): a mesma moldura, o mesmo roteiro
// e o mesmo catálogo. Este teste prende, uns aos outros, as duas pesquisas,
// o catálogo, o manifesto do estágio 78, a lista de origem, as fotos como
// foram baixadas, os desenhos de origem e os arquivos publicados.
//
// Pedido do Stefan em 02/12/2026: borda e fundo coloridos, diferentes de
// carta para carta. As 40 cartas daqui usam a moldura colorida, inclusive as
// cinco de Famosos 2026 feitas com as fotos do estágio 74; as cartas do
// estágio 74 ficam como estão.
//
// Modo protótipo (decisão do Stefan, 02/12/2026): a licença não foi
// conferida na origem, nem a idade das pessoas na Wikidata. O que a lista de
// origem diz da Wikimedia Commons é o que foi anotado no download, em
// 01/12/2026 e 02/12/2026; o teste não fala com a rede.

const CONFIG = PHOTO_STAGES[78];
const STAGE = CONFIG.stage;
const at = (path) => new URL(`../../${path}`, import.meta.url);
const evidence = JSON.parse(readFileSync(at(`${STAGE}/output/manifest.json`), "utf8"));
const sources = JSON.parse(readFileSync(at(`${STAGE}/output/sources.json`), "utf8"));
const CARDS = CATALOG.filter((card) => card.edition === CONFIG.edition);
const OLDER = CATALOG.filter((card) => card.edition === PHOTO_STAGES[74].edition);
const POLITICS = photoSurveyById("politica-2026-03");
const CELEBRITIES = photoSurveyById("famosos-02");
// As cinco de Famosos 2026 com a mesma foto de uma carta do estágio 74.
const REUSED = ["alok", "anitta", "gusttavo-lima", "ivete-sangalo", "luisa-sonza"];
const older74 = JSON.parse(readFileSync(at(`${PHOTO_STAGES[74].stage}/output/sources.json`), "utf8"));
const SIZES = [[530, 742], [1060, 1484]];
const hash = (bytes, kind = "sha256") => createHash(kind).update(bytes).digest("hex");
const filesIn = (url) => readdirSync(url).filter((name) => name !== ".DS_Store").sort();
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const LICENSE_NAMES = { Attribution: "Atribuição", "Public domain": "Domínio público" };

function photoSize(bytes) {
  if (bytes.subarray(1, 4).toString() === "PNG") return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("foto de tipo desconhecido");
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("JPEG inesperado");
    const marker = bytes[offset + 1];
    if (marker === 0xff) { offset += 1; continue; }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)];
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  throw new Error("JPEG sem quadro");
}

test("as duas pesquisas novas têm 20 cartas de foto cada, 16 por sorteio, em duelos de 2", () => {
  for (const survey of [POLITICS, CELEBRITIES]) {
    assert.ok(survey, "a pesquisa existe");
    assert.equal(survey.cardIds.length, 20, survey.id);
    assert.equal(survey.drawSize, 16, survey.id);
    // Desde o ICM 83 (#367): duas fotos por tela.
    assert.equal(survey.groupSize, 2, survey.id);
    assert.equal(survey.people, true, `${survey.id}: as cartas são pessoas`);
    assert.equal(survey.note, "Fotos de licença livre.", survey.id);
  }
  assert.deepEqual([POLITICS.subject, CELEBRITIES.subject], ["Política 2026", "Famosos 2026"]);
  // O assunto não é "Política": a entrada mostra as cartas de foto da própria pesquisa.
  assert.notEqual(POLITICS.subject, "Política");
  // As de antes continuam, na mesma ordem, e as novas vêm no fim. Depois delas, a de looks do ICM 91 (#378).
  assert.deepEqual(PHOTO_SURVEYS.map((survey) => survey.id), ["politica-2026-01", "politica-2026-02", "famosos-01", "roupas-demo-01", "politica-2026-03", "famosos-02", "looks-01"]);
});

test("toda carta das pesquisas novas tem arte no catálogo, e nenhum código se repete entre catálogos", () => {
  const artIds = [...ARTS, ...CATALOG, ...CLOTHES].map((art) => art.id);
  assert.equal(new Set(artIds).size, artIds.length, "a página junta os catálogos num só: um código repetido trocaria uma carta pela outra");
  assert.ok(POLITICS.cardIds.every((id) => id.startsWith("p26-")));
  assert.ok(CELEBRITIES.cardIds.every((id) => id.startsWith("f26-")));
  // O catálogo do estágio 78 tem exatamente as 40 cartas das duas pesquisas, na ordem: política, depois famosos.
  assert.deepEqual(CARDS.map((card) => card.id).sort(), [...POLITICS.cardIds, ...CELEBRITIES.cardIds].sort());
  // As do estágio 74 continuam as 20 de antes, primeiro no catálogo.
  assert.equal(OLDER.length, 20);
  assert.deepEqual(CATALOG.map((card) => card.edition), [...OLDER.map(() => PHOTO_STAGES[74].edition), ...CARDS.map(() => CONFIG.edition)]);
  // As cinco refeitas usam a mesma foto e o mesmo enquadramento da carta do estágio 74.
  for (const slug of REUSED) {
    const mine = sources.find((item) => item.id === `f26-${slug}`);
    const theirs = older74.find((item) => item.id === slug);
    assert.equal(mine.reusedFrom, `${PHOTO_STAGES[74].stage}/output/sources.json`, slug);
    assert.deepEqual([mine.name, mine.file, mine.commons.page, mine.authorShown, mine.license, mine.crop], [theirs.name, theirs.file, theirs.commons.page, theirs.authorShown, theirs.license, theirs.crop], slug);
    assert.equal(hash(readFileSync(at(`${STAGE}/output/sources/${mine.file}`))), hash(readFileSync(at(`${PHOTO_STAGES[74].stage}/output/sources/${theirs.file}`))), slug);
  }
});

test("borda e fundo: cada carta com a cor que o código dela dá, variada e sem repetir a da carta anterior", () => {
  const themes = themesFor(sources);
  assert.ok(PALETTE.length >= 8 && PALETTE.length <= 10);
  for (const survey of [POLITICS, CELEBRITIES]) {
    const ids = sources.filter((item) => item.survey === survey.id).map((item) => item.id);
    assert.equal(ids.length, 20, survey.id);
    // Todas as combinações aparecem, cada uma no máximo duas vezes.
    const counts = new Map();
    for (const id of ids) counts.set(themes.get(id).palette, (counts.get(themes.get(id).palette) ?? 0) + 1);
    assert.equal(counts.size, PALETTE.length, survey.id);
    assert.ok([...counts.values()].every((count) => count <= 2), survey.id);
    // Na ordem do catálogo, nenhuma carta repete a cor da anterior.
    for (let index = 1; index < ids.length; index += 1) assert.notEqual(themes.get(ids[index]).palette, themes.get(ids[index - 1]).palette, ids[index]);
    // A conta não depende de nada além dos códigos: refeita, dá o mesmo.
    assert.deepEqual([...assignThemes(ids)], ids.map((id) => [id, themes.get(id)]));
  }
  // Nenhuma combinação é vermelho puro, azul puro ou verde com amarelo.
  for (const item of PALETTE) {
    for (const color of [...item.border, ...item.panel]) assert.match(color, /^#[0-9A-F]{6}$/, item.name);
    assert.ok(!/vermelh|azul|verde|amarel/.test(item.name), item.name);
  }
  assert.equal(new Set(PALETTE.map((item) => item.name)).size, PALETTE.length);
  assert.throws(() => assignThemes(["a", "a"]), /separar/);
});

test("as cartas do estágio 78 batem com as fotos de origem, os desenhos e os arquivos publicados", () => {
  assert.equal(CARDS.length, 40);
  assert.deepEqual(evidence.map((item) => item.id), CARDS.map((card) => card.id), "catálogo e manifesto na mesma ordem");
  assert.deepEqual(sources.map((item) => item.id), CARDS.map((card) => card.id), "lista de origem na mesma ordem");
  assert.equal(new Set(CARDS.map((card) => card.name)).size, CARDS.length, "nenhum nome se repete nas cartas do estágio");
  const themes = themesFor(sources);

  for (const card of CARDS) {
    const proof = evidence.find((item) => item.id === card.id);
    const origin = sources.find((item) => item.id === card.id);
    assert.equal(card.name, origin.name, card.id);
    assert.equal(card.name, proof.name, card.id);
    assert.ok(photoSurveyById(origin.survey).cardIds.includes(card.id), `${card.id}: a pesquisa anotada tem a carta`);
    for (const key of ["commons", "download", "authorShown", "license", "licenseUrl"]) {
      assert.deepEqual(proof.source[key], origin[key], `${card.id}: ${key} igual na lista de origem e no manifesto`);
    }

    // A foto é a que foi baixada: o hash anotado no download, o tamanho e, se for o original, o SHA-1 da Commons.
    const photo = readFileSync(at(`${STAGE}/output/sources/${origin.file}`));
    assert.equal(proof.source.file, `${STAGE}/output/sources/${origin.file}`, card.id);
    assert.equal(hash(photo), origin.download.sha256, `${card.id}: hash da foto`);
    assert.equal(hash(photo), proof.source.sha256, card.id);
    assert.equal(photo.length, origin.download.bytes, card.id);
    assert.deepEqual(photoSize(photo), [proof.source.width, proof.source.height], `${card.id}: tamanho da foto`);
    if (origin.download.kind === "arquivo original") {
      assert.equal(hash(photo, "sha1"), origin.commons.originalSha1, `${card.id}: o arquivo é o original da Commons`);
      assert.equal(origin.download.url, origin.commons.originalUrl, card.id);
    } else {
      assert.equal(origin.download.kind, "miniatura de 1280 px gerada pela Wikimedia", card.id);
      assert.equal(proof.source.width, 1280, card.id);
      assert.ok(origin.commons.originalWidth > 1280, card.id);
      assert.ok(origin.download.url.includes(`/${origin.commons.originalUrl.split("/").at(-1)}/1280px-`), `${card.id}: a miniatura é do mesmo arquivo`);
    }
    assert.ok(!origin.commons.originalUrl.includes("?") && !origin.download.url.includes("?"), `${card.id}: endereço sem parâmetros de rastreio`);
    assert.equal(decodeURIComponent(origin.commons.page.split("/wiki/")[1]).replaceAll("_", " "), origin.commons.title, `${card.id}: a página é a do arquivo`);

    // Crédito e licença: o que a Commons diz, ou uma nota explicando o crédito diferente.
    if (origin.authorNote === undefined) assert.equal(origin.authorShown, origin.commons.attribution || origin.commons.author, `${card.id}: crédito da Commons`);
    else assert.ok(origin.authorNote.length > 20, `${card.id}: a nota explica o crédito`);
    assert.equal(origin.license, LICENSE_NAMES[origin.commons.license] ?? origin.commons.license, `${card.id}: a licença é a da Commons`);
    assert.equal(origin.licenseUrl, licenseAddress(origin.license), card.id);
    assert.equal(proof.credit, creditLine(origin), card.id);
    assert.deepEqual(card.photo, { author: origin.authorShown, license: origin.license, licenseUrl: origin.licenseUrl, page: origin.commons.page }, card.id);

    // O desenho é a moldura comum com a foto, o nome e o crédito desta carta.
    assert.equal(proof.master, `${STAGE}/output/masters/${card.id}.svg`, card.id);
    const master = readFileSync(at(proof.master));
    assert.equal(hash(master), proof.masterSha256, card.id);
    const place = placement(origin, proof.source.width, proof.source.height);
    assert.deepEqual(proof.placement, place, card.id);
    assert.deepEqual(proof.crop, origin.crop, card.id);
    assert.deepEqual(proof.theme, themes.get(card.id), `${card.id}: a cor gravada é a que o código dá`);
    assert.equal(master.toString("utf8"), cardSvg(origin, place, proof.textSizes, `../sources/${origin.file}`, CONFIG.what, themes.get(card.id)), `${card.id}: desenho de origem, com a borda e o fundo da carta`);
    assert.ok(master.toString("utf8").includes('fill="url(#border)"'), `${card.id}: moldura colorida`);
    assert.ok(place.x <= 70 && place.y <= 150 && place.x + place.width >= 990 && place.y + place.height >= 1150, `${card.id}: a foto cobre a janela`);
    assert.ok(proof.textSizes.credit >= 17 && proof.textSizes.credit <= 26, `${card.id}: tamanho do crédito`);
    assert.equal(proof.aiEdited, false, card.id);

    assert.equal(proof.stamp, hash(Buffer.concat([master, photo])).slice(0, 8), card.id);
    assert.equal(card.stamp, proof.stamp, card.id);
    assert.deepEqual(proof.variants.map((variant) => [variant.width, variant.height]), SIZES, card.id);
    for (const variant of proof.variants) {
      assert.equal(variant.src, `/chromas/${CONFIG.dir}/${card.id}-v01-${proof.stamp}-${variant.width}.webp`, card.id);
      const bytes = readFileSync(new URL(`../public${variant.src}`, import.meta.url));
      assert.equal(hash(bytes), variant.sha256, variant.src);
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP", variant.src);
    }
    assert.equal(card.src, proof.variants[0].src, card.id);
    assert.equal(card.srcset, proof.variants.map((variant) => `${variant.src} ${variant.width}w`).join(", "), card.id);
  }
});

test("as pastas do estágio 78 só têm os arquivos do manifesto", () => {
  const listed = evidence.flatMap((item) => item.variants.map((variant) => variant.src)).sort();
  assert.deepEqual(filesIn(new URL(`../public/chromas/${CONFIG.dir}/`, import.meta.url)).map((name) => `/chromas/${CONFIG.dir}/${name}`), listed);
  assert.deepEqual(filesIn(at(`${STAGE}/output/masters/`)), evidence.map((item) => `${item.id}.svg`).sort());
  assert.deepEqual(filesIn(at(`${STAGE}/output/sources/`)), sources.map((item) => item.file).sort());
});

test("a página de créditos tem uma seção por pesquisa com foto", () => {
  const html = readFileSync(new URL("../creditos.html", import.meta.url), "utf8");
  const all = Object.values(PHOTO_STAGES).flatMap((item) => JSON.parse(readFileSync(at(`${item.stage}/output/sources.json`), "utf8")));
  const sections = creditSections(all);
  assert.deepEqual(sections.map((section) => section.subject), ["Famosos", "Política 2026", "Famosos 2026"]);
  assert.deepEqual(sections.map((section) => section.cards.length), [20, 20, 20]);
  assert.ok(sections.every((section) => section.reused.length === 0));
  for (const subject of ["Famosos", "Política 2026", "Famosos 2026"]) assert.ok(html.includes(`<h2 class="ps-credits-head">${subject}</h2>`), subject);
  // Licença sem endereço aparece sem link.
  for (const origin of sources.filter((item) => item.licenseUrl === null)) {
    assert.ok(html.includes(`${escapeHtml(origin.authorShown)}</a>, licença ${escapeHtml(origin.license)}.`), origin.id);
  }
  // Foto fora de qualquer pesquisa não passa.
  assert.throws(() => creditSections([...all, { ...all[0], id: "ninguem" }]), /fora de qualquer pesquisa/);
});
