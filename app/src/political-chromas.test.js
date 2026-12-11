import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ARTS from "./political-chromas.json" with { type: "json" };
import ROSTER from "../../shared/presidential-roster.json" with { type: "json" };
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";

// As 20 cartas "Políticos 2026" são o que a capa publica. Este teste prende o
// catálogo delas ao elenco, cada arquivo ao manifesto do estágio 96 (uma pedra
// por pessoa, #389) e cada arte de origem ao manifesto do estágio 29: carta
// que some, que é trocada ou que perde um tamanho faz o teste falhar. Os
// roteiros de navegador só carregam as cartas sorteadas em cada execução.

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url));
const evidence = JSON.parse(read("stages/96_cores_das_cartas/output/manifest.json"));
const sources = JSON.parse(read("stages/29_political_chromas/output/manifest.json"));
const GEMS = JSON.parse(read("stages/96_cores_das_cartas/references/gems.json"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("as vinte cartas de política batem com o elenco, com as artes de origem e com os arquivos publicados", () => {
  const ids = ROSTER.categories.find((category) => category.id === "politicos").members.map((member) => member.id);
  assert.equal(ARTS.length, 20);
  assert.deepEqual(ARTS.map((art) => art.id), ids);
  assert.equal(new Set(ARTS.map((art) => art.id)).size, 20);
  for (const art of ARTS) {
    const person = ROSTER.people.find((item) => item.id === art.id);
    const proof = evidence.find((item) => item.id === art.id);
    const source = sources.find((item) => item.id === art.id);
    assert.equal(art.name, person.name);
    assert.equal(art.edition, GEMS.edition, art.id);
    assert.equal(art.gem, proof.gem, art.id);
    // A arte de origem é a do estágio 29, sem mudança; a máscara da pessoa é a guardada.
    assert.equal(art.masterSha256, source.masterSha256, art.id);
    assert.equal(proof.master, source.master, art.id);
    assert.equal(hash(read(proof.master)), art.masterSha256, art.id);
    assert.equal(hash(read(proof.mask)), proof.maskSha256, art.id);
    // Rosto, cabelo e roupa saem iguais aos da arte de origem.
    assert.ok(proof.personPixels > 100000, art.id);
    assert.equal(proof.personPixelsChanged, 0, art.id);
    assert.equal(hash(readFileSync(new URL(`../public${person.photo.path}`, import.meta.url))), person.photo.sha256);
    for (const variant of proof.variants) {
      const bytes = readFileSync(new URL(`../public${variant.src}`, import.meta.url));
      assert.equal(hash(bytes), variant.sha256);
      assert.match(variant.src, new RegExp(`^/chromas/politicos/${art.id}-v03-${variant.sha256.slice(0, 8)}-${variant.width}\\.webp$`));
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
      assert.ok(bytes.length < 600000);
      assert.equal(variant.width / variant.height, 5 / 7);
    }
    // O que a página pede (`src` e `srcset`) é o que o manifesto conferiu.
    const published = proof.variants.map((variant) => variant.src).sort();
    const requested = art.srcset.split(",").map((candidate) => candidate.trim().split(/\s+/)[0]).sort();
    assert.deepEqual(requested, published, art.id);
    assert.ok(requested.includes(art.src), art.id);
  }
});

// sRGB -> OKLab (Ottosson), para conferir as cores das pedras.
function oklab(hex) {
  const lin = [1, 3, 5].map((index) => {
    const c = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [l, m, s] = [
    [0.4122214708, 0.5363325363, 0.0514459929],
    [0.2119034982, 0.6806995451, 0.1073969566],
    [0.0883024619, 0.2817188376, 0.6299787005],
  ].map((row) => Math.cbrt(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]));
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

test("cada pessoa tem uma pedra própria, tirada da foto, sem cor de partido ou de campanha", () => {
  assert.deepEqual(GEMS.cards.map((card) => card.id), ARTS.map((art) => art.id));
  assert.equal(new Set(GEMS.cards.map((card) => card.gem)).size, 20);
  assert.equal(new Set(GEMS.cards.map((card) => card.hex.toLowerCase())).size, 20);
  const labs = GEMS.cards.map((card) => oklab(card.hex));
  for (const [index, card] of GEMS.cards.entries()) {
    assert.ok(card.source.length > 5, card.id);
    const [, a, b] = labs[index];
    const chroma = Math.hypot(a, b);
    const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
    // Verde (a malaquita de antes e a cor de campanha com o amarelo) fica de fora.
    assert.ok(!(hue >= 115 && hue <= 175), `${card.id}: verde`);
    // Vermelho, laranja e amarelo vivos ficam de fora; os tons suaves desse lado podem.
    assert.ok(!(hue >= 15 && hue < 115 && chroma > 0.12), `${card.id}: cor viva de partido`);
    for (let other = index + 1; other < labs.length; other += 1) {
      const distance = Math.hypot(...labs[index].map((value, axis) => value - labs[other][axis]));
      assert.ok(distance > 0.03, `${card.id} e ${GEMS.cards[other].id} parecidas demais`);
    }
  }
});

test("a pesquisa de política usa exatamente as cartas do catálogo", () => {
  const survey = PHOTO_SURVEYS.find((item) => item.id === "politica-2026-01");
  assert.deepEqual([...survey.cardIds].sort(), ARTS.map((art) => art.id).sort());
});
