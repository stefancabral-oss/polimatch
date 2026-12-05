import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import CATALOG from "./clothes-cards.json" with { type: "json" };
import CELEBRITIES from "./celebrity-cards.json" with { type: "json" };
import ARTS from "./political-chromas.json" with { type: "json" };
import { LOOKS_CARD_IDS, PHOTO_SURVEYS } from "../../shared/photo-survey.js";

// As 12 cartas da pesquisa de looks (ICM 91, #378) são o que a pesquisa
// "looks-01" publica. Cada carta é uma foto inteira, sem moldura e sem nome
// desenhado: o nome da carta só existe em texto. Este teste prende, uns aos
// outros, a pesquisa, as entradas da edição "looks-v1" no catálogo do app, o
// manifesto do estágio 91, a lista de origem, as fotos como chegaram, os
// desenhos de origem e os arquivos publicados: código, nome, caminho, hash,
// tamanho, proporção e os dois tamanhos de cada carta. Carta que some, que
// troca de foto com outra, que perde um tamanho ou que sobra numa das pastas
// faz o teste falhar.
//
// As fotos são feitas com IA, e isso é dito (CREDITS.md, "Chromas e artes
// editadas"): a pesquisa leva a observação "Fotos feitas com IA.", e o
// catálogo e o manifesto marcam as 12 cartas com `aiAssisted`. O teste confere
// de onde isso vem: 11 dos 12 arquivos de origem trazem embutido um bloco de
// credenciais de conteúdo (C2PA, o trecho `caBX` do PNG) que declara a imagem
// como gerada por IA; o 12º não traz o bloco, e é da mesma série. As cartas
// não levam `drawnByCode` (a carta é a foto, não um desenho feito por código)
// nem crédito de foto (não são fotografias licenciadas).
//
// O que ele não prova: que cada WebP é a foto do seu desenho de origem. Isso
// só se confere gerando de novo (app/scripts/build-look-cards.mjs) ou olhando
// a folha de conferência do estágio. Também não valida a assinatura do bloco
// de credenciais: confere só que o bloco está no arquivo e o que ele declara.

const STAGE = "stages/91_pesquisa_de_looks";
const EDITION = "looks-v1";
const WIDTH = 1060;
const HEIGHT = 1484;
const at = (path) => new URL(`../../${path}`, import.meta.url);
const evidence = JSON.parse(readFileSync(at(`${STAGE}/output/manifest.json`), "utf8"));
const sources = JSON.parse(readFileSync(at(`${STAGE}/output/sources.json`), "utf8"));
const CARDS = CATALOG.filter((card) => card.edition === EDITION);
const survey = PHOTO_SURVEYS.find((item) => item.id === "looks-01");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
// Os dois tamanhos publicados de toda carta, do menor para o maior.
const SIZES = [[530, 742], [1060, 1484]];
// O .DS_Store é do Finder do macOS e o Git ignora: não é arquivo do estágio.
const filesIn = (url) => readdirSync(url).filter((name) => name !== ".DS_Store").sort();
const round2 = (value) => Math.round(value * 100) / 100;
// O tipo de origem que as credenciais de conteúdo declaram: imagem gerada por IA.
const DECLARED = "trainedAlgorithmicMedia";
// O fim comum da linha `tool` do manifesto: o que foi feito com a foto aqui.
const ASSEMBLY = "recebida como está, só cortada nas laterais e redimensionada; carta montada por código (app/scripts/build-look-cards.mjs), escrito por agente de IA";

// O contrato do estágio (CONTEXT.md, "Cartas"): código, nome e arquivo de
// origem, na ordem em que as fotos chegaram. Os nomes são das roupas.
const CONTRACT = [
  ["look-noiva", "Vestido de noiva", "look-noiva.png"],
  ["look-longo-preto", "Longo preto", "look-longo-preto.png"],
  ["look-couro-preto", "Couro preto", "look-couro-preto.png"],
  ["look-conjunto-vinho", "Conjunto vinho", "look-conjunto-vinho.png"],
  ["look-jaqueta-marrom", "Jaqueta marrom", "look-jaqueta-marrom.png"],
  ["look-cargo", "Cargo", "look-cargo.png"],
  ["look-couro-e-bege", "Couro e bege", "look-couro-e-bege.png"],
  ["look-treino", "Treino", "look-treino.png"],
  ["look-longo-verde", "Longo verde", "look-longo-verde.png"],
  ["look-casaco-e-botas", "Casaco e botas", "look-casaco-e-botas.png"],
  ["look-casaco-e-calca", "Casaco e calça", "look-casaco-e-calca.png"],
  ["look-franjas", "Jaqueta de franjas", "look-franjas.png"],
];

/** Largura e altura gravadas no próprio arquivo WebP. */
function webpSize(bytes) {
  const chunk = bytes.subarray(12, 16).toString();
  if (chunk === "VP8 ") return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  if (chunk === "VP8X") return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
  throw new Error(`WebP de formato desconhecido: ${chunk}`);
}

/** Largura e altura gravadas no próprio arquivo PNG. */
function pngSize(bytes) {
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "a foto de origem é PNG");
  assert.equal(bytes.subarray(12, 16).toString(), "IHDR");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

/** Os trechos (chunks) de um PNG com o nome pedido. */
function pngChunks(bytes, type) {
  const found = [];
  for (let at = 8; at + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(at);
    if (bytes.subarray(at + 4, at + 8).toString("latin1") === type) found.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return found;
}

// O desenho de origem inteiro: a foto cobrindo a carta, centrada, e mais nada.
// Sem moldura, sem placa, sem texto e sem marca (o título e a descrição do
// SVG não são desenhados).
const expectedMaster = (card, source) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
  <title>${card.name} — carta da pesquisa de looks do PoliMatch</title>
  <desc>Foto feita com IA, inteira, sem moldura e sem texto: ${source.file} (sha256 ${source.sha256}), cortada só nas laterais, ao centro.</desc>
  <image href="../sources/${source.file}" x="0" y="0" width="${WIDTH}" height="${HEIGHT}" preserveAspectRatio="xMidYMid slice"/>
</svg>
`;

test("a pesquisa de looks é a sétima: 12 cartas, sorteio de 12, duelo de duas fotos, com a observação das fotos feitas com IA", () => {
  assert.ok(survey, "a pesquisa existe");
  assert.equal(PHOTO_SURVEYS.length, 7);
  assert.equal(PHOTO_SURVEYS.at(-1), survey, "entra no fim da ordem da capa");
  assert.deepEqual([survey.subject, survey.question, survey.note], ["Looks", "Qual look você prefere?", "Fotos feitas com IA."]);
  assert.equal(survey.people, false, "a carta é a roupa, não a pessoa");
  assert.deepEqual([survey.cardIds.length, survey.drawSize, survey.groupSize], [12, 12, 2]);
  assert.deepEqual([survey.opensAt, survey.closesAt], [null, null]);
  assert.deepEqual([...LOOKS_CARD_IDS], CONTRACT.map(([id]) => id), "a lista de cartas, na ordem em que as fotos chegaram");
  assert.deepEqual(survey.cardIds, [...LOOKS_CARD_IDS].sort());
});

test("as doze cartas de looks batem com a pesquisa, com a lista de origem, com as fotos, com os desenhos de origem e com os arquivos publicados", () => {
  assert.equal(CARDS.length, 12);
  assert.deepEqual(CARDS.map((card) => [card.id, card.name]), CONTRACT.map(([id, name]) => [id, name]), "código e nome de cada carta, na ordem do contrato");
  assert.deepEqual(sources.map((item) => [item.id, item.name, item.file]), CONTRACT, "a lista de origem é a do contrato");
  assert.deepEqual(CARDS.map((card) => card.id).sort(), [...survey.cardIds].sort(), "o catálogo tem exatamente as cartas da pesquisa");
  assert.deepEqual(evidence.map((item) => item.id), CARDS.map((card) => card.id), "catálogo e manifesto listam as mesmas cartas, na mesma ordem");
  assert.deepEqual(CATALOG.slice(-12), CARDS, "as de looks vêm depois das cartas de roupas, no fim do catálogo");
  assert.equal(new Set(CARDS.map((card) => card.name)).size, 12, "nenhum nome se repete");
  assert.equal(new Set(sources.map((item) => item.sha256)).size, 12, "nenhuma foto se repete");
  // Onze fotos trazem as credenciais de conteúdo; a de franjas não traz.
  assert.deepEqual(sources.filter((item) => item.contentCredentials !== true).map((item) => item.id), ["look-franjas"]);
  assert.deepEqual(Object.keys(sources[0]), ["id", "name", "file", "sha256", "width", "height", "bytes", "receivedOn", "contentCredentials", "declaredSourceType"]);
  assert.deepEqual(Object.keys(sources.at(-1)), ["id", "name", "file", "sha256", "width", "height", "bytes", "receivedOn", "contentCredentials"]);

  for (const card of CARDS) {
    const proof = evidence.find((item) => item.id === card.id);
    const source = sources.find((item) => item.id === card.id);
    assert.equal(card.name, proof.name, card.id);
    assert.equal(card.name, source.name, card.id);
    assert.equal(card.edition, EDITION, card.id);
    // A carta diz o que a página usa e que a foto é feita com IA. Não é desenho
    // feito por código, e não leva crédito de foto (com ele a tela mostraria
    // "Ver os créditos", que é das fotografias licenciadas).
    assert.deepEqual(Object.keys(card), ["id", "name", "src", "srcset", "width", "height", "aiAssisted", "edition", "masterSha256"], card.id);
    for (const record of [card, proof]) {
      assert.equal(record.aiAssisted, true, `${card.id}: marcada como feita com IA`);
      assert.equal(record.drawnByCode, undefined, `${card.id}: sem "desenhada por código"`);
      assert.equal(record.photo, undefined, `${card.id}: sem crédito de foto`);
    }

    // A foto como chegou: o arquivo, o hash e o tamanho que a lista de origem e o manifesto registram.
    assert.equal(proof.source.file, `${STAGE}/output/sources/${source.file}`, card.id);
    const photo = readFileSync(at(proof.source.file));
    assert.equal(hash(photo), source.sha256, `${card.id}: a foto é a da lista de origem`);
    assert.equal(proof.source.sha256, source.sha256, card.id);
    assert.deepEqual([photo.length, proof.source.bytes], [source.bytes, source.bytes], card.id);
    assert.deepEqual(pngSize(photo), [source.width, source.height], `${card.id}: o tamanho da foto é o declarado`);
    assert.deepEqual([proof.source.width, proof.source.height], [source.width, source.height], card.id);
    assert.deepEqual([source.receivedOn, proof.source.receivedOn], ["2026-12-05", "2026-12-05"], card.id);

    // As credenciais de conteúdo: o que a lista de origem diz é o que está no
    // arquivo. Com o bloco, ele declara a imagem como gerada por IA; sem o
    // bloco, o arquivo não tem marca nenhuma de C2PA nem declaração de origem.
    assert.equal(typeof source.contentCredentials, "boolean", card.id);
    const blocks = pngChunks(photo, "caBX");
    assert.equal(blocks.length, source.contentCredentials ? 1 : 0, `${card.id}: o bloco de credenciais de conteúdo no arquivo`);
    if (source.contentCredentials) {
      assert.equal(source.declaredSourceType, DECLARED, card.id);
      assert.ok(blocks[0].includes("c2pa") && blocks[0].includes(DECLARED), `${card.id}: o bloco declara a imagem como gerada por IA`);
    } else {
      assert.equal(Object.hasOwn(source, "declaredSourceType"), false, `${card.id}: sem bloco, sem declaração`);
      assert.ok(!photo.includes("c2pa") && !photo.includes(DECLARED), `${card.id}: nenhuma marca de C2PA no arquivo`);
    }
    assert.equal(proof.source.contentCredentials, source.contentCredentials, card.id);
    assert.equal(proof.source.declaredSourceType, source.declaredSourceType, card.id);

    // Só o corte nas laterais, ao centro: a foto é mais larga que 5 por 7, e a
    // faixa que sai de cada lado é pequena (cerca de 26 px em 1086).
    const side = round2((source.width - (source.height * WIDTH) / HEIGHT) / 2);
    assert.ok(side > 0 && side < source.width * 0.03, `${card.id}: o corte é uma faixa estreita de cada lado (${side} px)`);
    assert.deepEqual(proof.crop, { left: side, right: side, top: 0, bottom: 0, unit: "px da foto de origem" }, card.id);
    assert.equal(proof.changes, "corte nas laterais, ao centro, e redimensionamento; a foto não foi editada", card.id);
    // O manifesto diz como a imagem foi feita, pelo que o próprio arquivo
    // declara, e o que foi feito com ela aqui. A foto sem o bloco não declara
    // nada: entra como as outras por ser da mesma série, e a linha diz isso.
    assert.equal(proof.tool, source.contentCredentials
      ? `imagem gerada por IA (é o que declaram as credenciais de conteúdo embutidas no arquivo; a assinatura não foi validada), ${ASSEMBLY}`
      : `imagem tratada como gerada por IA: este arquivo não traz credenciais de conteúdo, e é da mesma série das outras 11, que trazem e declaram geração por IA (assinatura não validada); ${ASSEMBLY}`, card.id);

    // O desenho de origem é o arquivo com o código da carta: a foto inteira e mais nada.
    assert.equal(proof.master, `${STAGE}/output/masters/${card.id}.svg`, card.id);
    const master = readFileSync(at(proof.master));
    assert.equal(hash(master), card.masterSha256, card.id);
    assert.equal(card.masterSha256, proof.masterSha256, card.id);
    assert.equal(master.toString("utf8"), expectedMaster(card, source), `${card.id}: o desenho de origem é só a foto desta carta`);

    // Dois tamanhos, com o código da carta e o começo do hash do desenho no nome.
    assert.deepEqual(proof.variants.map((variant) => [variant.width, variant.height]), SIZES, card.id);
    for (const variant of proof.variants) {
      assert.equal(variant.src, `/chromas/looks/${card.id}-v01-${card.masterSha256.slice(0, 8)}-${variant.width}.webp`, card.id);
      const bytes = readFileSync(new URL(`../public${variant.src}`, import.meta.url));
      assert.equal(hash(bytes), variant.sha256, variant.src);
      assert.equal(bytes.length, variant.bytes, variant.src);
      assert.equal(bytes.subarray(0, 4).toString(), "RIFF", variant.src);
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP", variant.src);
      assert.ok(bytes.length < 600000, variant.src);
      assert.deepEqual(webpSize(bytes), [variant.width, variant.height], `${variant.src}: o tamanho do arquivo é o declarado`);
      assert.equal(variant.width / variant.height, 5 / 7, variant.src);
    }

    // O que a página pede (`src` e `srcset`) é o que o manifesto conferiu, com a largura certa em cada um.
    assert.equal(card.srcset, proof.variants.map((variant) => `${variant.src} ${variant.width}w`).join(", "), card.id);
    assert.equal(card.src, proof.variants[0].src, card.id);
    assert.deepEqual([card.width, card.height], SIZES[1], card.id);
  }
});

test("as pastas das cartas de looks só têm os arquivos do manifesto e da lista de origem", () => {
  const listed = evidence.flatMap((item) => item.variants.map((variant) => variant.src)).sort();
  assert.equal(listed.length, 24);
  assert.equal(new Set(listed).size, listed.length, "nenhum arquivo aparece duas vezes no manifesto");
  assert.deepEqual(filesIn(new URL("../public/chromas/looks/", import.meta.url)).map((name) => `/chromas/looks/${name}`), listed);
  assert.deepEqual(filesIn(at(`${STAGE}/output/masters/`)), evidence.map((item) => `${item.id}.svg`).sort());
  assert.deepEqual(filesIn(at(`${STAGE}/output/sources/`)), sources.map((item) => item.file).sort());
});

test("as cartas de looks não repetem código de nenhum outro catálogo", () => {
  // A página junta os catálogos num só: um código repetido trocaria uma carta pela outra.
  const taken = new Set([...ARTS, ...CELEBRITIES, ...CATALOG.filter((card) => card.edition !== EDITION)].map((art) => art.id));
  assert.deepEqual(CARDS.map((card) => card.id).filter((id) => taken.has(id)), []);
  assert.ok(CARDS.every((card) => card.id.startsWith("look-")), "o código leva o prefixo da pesquisa");
  for (const other of PHOTO_SURVEYS.filter((item) => item !== survey)) {
    assert.ok(survey.cardIds.every((id) => !other.cardIds.includes(id)), `nenhuma carta em comum com ${other.id}`);
  }
});
