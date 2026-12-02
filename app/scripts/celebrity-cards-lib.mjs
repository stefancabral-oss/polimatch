// Cartas de foto: as da pesquisa de famosos e influenciadores (ICM 74, #348)
// e as das pesquisas novas de Política e Famosos (ICM 78, #357). Esta é a
// parte que não depende de navegador. O roteiro que monta as cartas
// (build-celebrity-cards.mjs) e os testes (src/celebrity-cards.test.js e
// src/photo-cards-78.test.js) usam as mesmas contas e o mesmo texto, para o
// teste conferir o que foi gravado.

import { createHash } from "node:crypto";
import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";

export const WIDTH = 1060;
export const HEIGHT = 1484;
export const STAGE = "stages/74_celebrity_survey";

// Cada estágio que fez cartas de foto: a pasta do estágio, a edição gravada no
// catálogo, a pasta publicada em app/public/chromas/, a folha de conferência e
// o título do desenho de origem. As cartas de todos vão para o mesmo catálogo
// (app/src/celebrity-cards.json), que as páginas já leem; o roteiro monta um
// estágio por vez e não mexe nas cartas dos outros.
export const PHOTO_STAGES = Object.freeze({
  74: Object.freeze({ stage: STAGE, edition: "famosos-v1", dir: "famosos", sheet: "references/cartas-famosos.jpg", what: "carta da pesquisa de famosos do PoliMatch" }),
  78: Object.freeze({ stage: "stages/78_novas_listas", edition: "listas-78-v1", dir: "listas-78", sheet: "references/cartas-78.jpg", what: "carta das pesquisas de foto do PoliMatch", themed: true }),
});

// A janela da foto: igual em todas as cartas.
export const WINDOW = Object.freeze({ x: 70, y: 150, width: 920, height: 1000, radius: 28 });
// Onde, dentro da janela, fica o ponto de foco da foto (o rosto).
export const FOCUS_AT = Object.freeze({ x: 0.5, y: 0.42 });

// A placa do nome e as medidas do texto: iguais em todas as cartas.
const PLATE = Object.freeze({ x: 70, y: 1170, width: 920, height: 244, radius: 28 });
export const TEXT_WIDTH = 840;
export const NAME = Object.freeze({ size: 112, weight: 800, spacing: -2.5, baseline: 1300 });
export const CREDIT = Object.freeze({ size: 26, weight: 700, spacing: 3, baseline: 1372, minimum: 17 });
const PAPER = "#FBFAF7";
const GREEN = "#08805A";
const PANEL = "#D6DADC";
export const INK = "#111418";
export const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

// Cores da moldura (ICM 78, pedido do Stefan em 02/12/2026: molduras iguais
// cansam; borda e fundo coloridos, com mescla, diferentes de carta para
// carta). Dez combinações de duas cores. A borda é a mescla viva; o fundo é
// a mesma mescla clareada pela metade, ao contrário. Ficam de fora o vermelho puro, o azul
// puro e o verde com amarelo, para nenhuma cor lembrar partido ou bandeira de
// campanha. A cor de cada carta vem do código dela (assignThemes), nunca de
// quem é a pessoa. A placa do nome é sempre clara: o nome tem o mesmo
// contraste em todas as cartas.
export const PALETTE = Object.freeze([
  Object.freeze({ name: "coral-magenta", border: ["#FF7A59", "#C2257A"], panel: ["#FFBCAC", "#E092BC"] }),
  Object.freeze({ name: "teal-violeta", border: ["#0FA597", "#6D3AD6"], panel: ["#87D2CB", "#B69CEA"] }),
  Object.freeze({ name: "ambar-rosa", border: ["#F2A20C", "#E0457F"], panel: ["#F8D086", "#F0A2BF"] }),
  Object.freeze({ name: "anil-ciano", border: ["#5458E8", "#05A6C2"], panel: ["#AAACF4", "#82D2E0"] }),
  Object.freeze({ name: "laranja-ameixa", border: ["#F5822A", "#8E1D5C"], panel: ["#FAC094", "#C68EAE"] }),
  Object.freeze({ name: "menta-ceu", border: ["#22C08A", "#3A7BE0"], panel: ["#90E0C4", "#9CBDF0"] }),
  Object.freeze({ name: "lilas-pessego", border: ["#A96BF0", "#F59A5B"], panel: ["#D4B5F8", "#FACCAD"] }),
  Object.freeze({ name: "menta-coral", border: ["#22B996", "#FF7F5C"], panel: ["#90DCCA", "#FFBFAE"] }),
  Object.freeze({ name: "fucsia-laranja", border: ["#D646E8", "#F26B1D"], panel: ["#EAA2F4", "#F8B58E"] }),
  Object.freeze({ name: "rosa-ceu", border: ["#EE64A4", "#3E9BEA"], panel: ["#F6B2D2", "#9ECDF4"] }),
]);

const slugHash = (id) => createHash("sha256").update(String(id)).digest("hex");

/** As cores de todas as cartas de uma lista de origem: cada pesquisa (`survey`) à parte, na ordem da lista. */
export function themesFor(sources) {
  const themes = new Map();
  for (const survey of [...new Set(sources.map((card) => card.survey))]) {
    for (const [id, theme] of assignThemes(sources.filter((card) => card.survey === survey).map((card) => card.id))) themes.set(id, theme);
  }
  return themes;
}

/**
 * A cor de cada carta de uma pesquisa, pelo código da carta. As cartas são
 * ordenadas pelo hash do código, e a posição nessa ordem dá a combinação:
 * numa pesquisa de 20, cada uma das 10 sai duas vezes. Depois, na ordem
 * recebida (a do catálogo), nenhuma carta repete a cor da anterior: quando
 * repete, troca de cor com a primeira carta adiante que não cria outra
 * repetição. O sentido da mescla (↘ ou ↗) também vem do hash. Devolve um
 * Map do código para { palette, tilt }.
 */
export function assignThemes(ids) {
  const ranked = [...ids].sort((left, right) => slugHash(left).localeCompare(slugHash(right)));
  const palette = new Map(ranked.map((id, index) => [id, index % PALETTE.length]));
  const order = [...ids];
  const at = (index) => palette.get(order[index]);
  const clashes = (index) => (index > 0 && at(index) === at(index - 1)) || (index + 1 < order.length && at(index) === at(index + 1));
  for (let index = 1; index < order.length; index += 1) {
    if (at(index) !== at(index - 1)) continue;
    for (let other = index + 1; other < order.length; other += 1) {
      const [mine, theirs] = [at(index), at(other)];
      if (mine === theirs) continue;
      palette.set(order[index], theirs);
      palette.set(order[other], mine);
      if (!clashes(index) && !clashes(other)) break;
      palette.set(order[index], mine);
      palette.set(order[other], theirs);
    }
    if (at(index) === at(index - 1)) throw new Error(`não há como separar a cor de ${order[index]} da anterior`);
  }
  return new Map(ids.map((id) => [id, { palette: PALETTE[palette.get(id)].name, tilt: parseInt(slugHash(id).slice(-1), 16) % 2 ? "up" : "down" }]));
}

const themeColors = (theme) => {
  const found = PALETTE.find((item) => item.name === theme.palette);
  if (!found) throw new Error(`combinação de cores desconhecida: ${theme.palette}`);
  return found;
};

export const escapeXml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const round = (value) => Math.round(value * 100) / 100;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** A linha de crédito da carta: quem fez a foto e a licença. */
export const creditLine = (card) => `Foto: ${card.authorShown} · ${card.license}`;

/** O título da obra, como a licença pede: o nome do arquivo na Wikimedia Commons, sem "File:" e sem a extensão. */
export const workTitle = (card) => card.commons.title.replace(/^File:/, "").replace(/\.[A-Za-z0-9]+$/, "");

// Licenças da Commons sem endereço próprio (ICM 78): "Atribuição" é a
// marcação {{Attribution}}, que só pede o crédito, e "Domínio público" não
// pede nada. A página de créditos mostra o nome delas sem link.
const LICENSES_WITHOUT_ADDRESS = Object.freeze(["Atribuição", "Domínio público"]);

/** O endereço de cada licença aceita; `null` para as que não têm endereço. */
export function licenseAddress(license) {
  if (LICENSES_WITHOUT_ADDRESS.includes(license)) return null;
  if (license === "CC0") return "https://creativecommons.org/publicdomain/zero/1.0";
  const match = /^CC (BY|BY-SA) ([1-4]\.\d)$/.exec(license);
  if (!match) throw new Error(`licença não aceita: ${license}`);
  return `https://creativecommons.org/licenses/${match[1].toLowerCase()}/${match[2]}`;
}

/** Onde a foto inteira fica para o ponto de foco cair na janela, sem deixar a janela vazia. */
export function placement(card, width, height) {
  const zoom = card.crop?.zoom ?? 1;
  if (!(zoom >= 1)) throw new Error(`${card.id}: o zoom precisa ser 1 ou mais`);
  const scale = Math.max(WINDOW.width / width, WINDOW.height / height) * zoom;
  const shownWidth = width * scale;
  const shownHeight = height * scale;
  const x = clamp(WINDOW.x + WINDOW.width * FOCUS_AT.x - (card.crop?.x ?? 0.5) * shownWidth, WINDOW.x + WINDOW.width - shownWidth, WINDOW.x);
  const y = clamp(WINDOW.y + WINDOW.height * FOCUS_AT.y - (card.crop?.y ?? 0.35) * shownHeight, WINDOW.y + WINDOW.height - shownHeight, WINDOW.y);
  return { x: round(x), y: round(y), width: round(shownWidth), height: round(shownHeight), scale: round(scale) };
}

/**
 * O desenho da carta inteira: a moldura, a marca, a janela com a foto, a placa
 * com o nome e a linha do crédito. `place` é o lugar da foto (`placement`),
 * `what` o título do desenho, que diz de que estágio é a carta,
 * `sizes` o tamanho de letra do nome e do crédito, medidos no navegador para
 * caberem na placa, e `href` o endereço da foto. O que muda de uma carta para
 * outra é só o que vem de `card`, `place` e `sizes`: a moldura é a mesma.
 */
export function cardSvg(card, place, sizes, href, what = PHOTO_STAGES[74].what, theme = null) {
  // Sem `theme`, a moldura do estágio 74, cinza e igual em todas. Com ele, a
  // borda e o fundo coloridos do estágio 78.
  const colors = theme && themeColors(theme);
  const [y1, y2] = theme?.tilt === "up" ? ["1", "0"] : ["0", "1"];
  const gradients = colors
    ? `<linearGradient id="border" x1="0" y1="${y1}" x2="1" y2="${y2}">
      <stop offset="0" stop-color="${colors.border[0]}"/><stop offset="1" stop-color="${colors.border[1]}"/>
    </linearGradient>
    <linearGradient id="panel" x1="1" y1="${y1}" x2="0" y2="${y2}">
      <stop offset="0" stop-color="${colors.panel[0]}"/><stop offset="1" stop-color="${colors.panel[1]}"/>
    </linearGradient>`
    : `<linearGradient id="panel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#E6E9EA"/><stop offset="1" stop-color="${PANEL}"/>
    </linearGradient>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" font-family="${FONT}">
  <title>${escapeXml(card.name)} — ${escapeXml(what)}</title>
  <defs>
    <clipPath id="window"><rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.width}" height="${WINDOW.height}" rx="${WINDOW.radius}"/></clipPath>
    ${gradients}
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${colors ? "url(#border)" : INK}"/>
  <rect x="26" y="26" width="1008" height="1432" rx="34" fill="url(#panel)"/>
  <rect x="78" y="62" width="50" height="50" rx="12" fill="${GREEN}"/>
  <text x="103" y="100" font-size="36" font-weight="800" fill="#fff" text-anchor="middle">M</text>
  <text x="144" y="100" font-size="38" font-weight="700" fill="${INK}" letter-spacing="-0.5">PoliMatch</text>
  <rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.width}" height="${WINDOW.height}" rx="${WINDOW.radius}" fill="#B9C0C4"/>
  <image href="${escapeXml(href)}" x="${place.x}" y="${place.y}" width="${place.width}" height="${place.height}" preserveAspectRatio="none" clip-path="url(#window)"/>
  <rect x="${WINDOW.x}" y="${WINDOW.y}" width="${WINDOW.width}" height="${WINDOW.height}" rx="${WINDOW.radius}" fill="none" stroke="rgba(17,20,24,0.16)" stroke-width="2"/>
  <rect x="${PLATE.x}" y="${PLATE.y}" width="${PLATE.width}" height="${PLATE.height}" rx="${PLATE.radius}" fill="${PAPER}" stroke="rgba(17,20,24,0.10)" stroke-width="2"/>
  <text x="530" y="${NAME.baseline}" font-size="${sizes.name}" font-weight="${NAME.weight}" fill="${INK}" text-anchor="middle" letter-spacing="${NAME.spacing}">${escapeXml(card.name)}</text>
  <text x="530" y="${CREDIT.baseline}" font-size="${sizes.credit}" font-weight="${CREDIT.weight}" fill="#5B6470" text-anchor="middle" letter-spacing="${CREDIT.spacing}">${escapeXml(creditLine(card).toUpperCase())}</text>
</svg>
`;
}

/**
 * As seções da página de créditos, uma por pesquisa com fotos, na ordem da
 * capa. Cada foto aparece uma vez, na primeira pesquisa que a usa; a seção
 * de uma pesquisa que reaproveita cartas de outra diz quais são (`reused`).
 * `sources` são as listas de origem de todos os estágios, juntas.
 */
export function creditSections(sources, surveys = PHOTO_SURVEYS) {
  const byId = new Map(sources.map((card) => [card.id, card]));
  const done = new Set();
  const sections = [];
  for (const survey of surveys) {
    const ids = new Set(survey.cardIds);
    const cards = sources.filter((card) => ids.has(card.id) && !done.has(card.id));
    const reused = survey.cardIds.filter((id) => byId.has(id) && done.has(id)).map((id) => byId.get(id));
    if (!cards.length && !reused.length) continue;
    for (const card of cards) done.add(card.id);
    sections.push({ subject: survey.subject, cards, reused });
  }
  const left = sources.filter((card) => !done.has(card.id)).map((card) => card.id);
  if (left.length) throw new Error(`fotos fora de qualquer pesquisa: ${left.join(", ")}`);
  return sections;
}

const listOf = (list) => escapeXml(new Intl.ListFormat("pt-BR").format(list.map((card) => card.name)));

/** A licença na página de créditos: com link quando ela tem endereço. */
const licenseMarkup = (card) => (card.licenseUrl
  ? `licença <a href="${escapeXml(card.licenseUrl)}" rel="noopener license">${escapeXml(card.license)}</a>`
  : `licença ${escapeXml(card.license)}`);

/**
 * A página de créditos: para cada foto, o autor, a licença com o endereço, o
 * título e o endereço de origem, e o que foi mudado. Texto fixo, sem depender
 * de script. O estilo da página conta com `rel="noopener license"` no link da
 * licença (app/src/photo-survey.css). `sections` vem de `creditSections`.
 */
export function creditsPage(sections) {
  const cards = sections.flatMap((section) => section.cards);
  const shareAlike = cards.filter((card) => /\bBY-SA\b/.test(card.license));
  const item = (card) => `          <li><b>${escapeXml(card.name)}</b><span>Foto de <a href="${escapeXml(card.commons.page)}" rel="noopener">${escapeXml(card.authorShown)}</a>, ${licenseMarkup(card)}. Título na Wikimedia Commons: “${escapeXml(workTitle(card))}”.</span></li>`;
  const section = ({ subject, cards: own, reused }) => `        <h2 class="ps-credits-head">${escapeXml(subject)}</h2>
${reused.length ? `        <p class="pm-note">${reused.length === 1 ? "A carta" : "As cartas"} de ${listOf(reused)} ${reused.length === 1 ? "é a mesma" : "são as mesmas"} de uma pesquisa acima, com o crédito lá.</p>\n` : ""}${own.length ? `        <ul class="ps-credits">
${own.map(item).join("\n")}
        </ul>\n` : ""}`;
  const description = "De quem é cada foto das cartas do PoliMatch, com a licença de cada uma.";
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#ffffff" />
    <meta name="description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="pt_BR" />
    <meta property="og:site_name" content="PoliMatch" />
    <meta property="og:title" content="Créditos das fotos — PoliMatch" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="https://polimatch.com.br/creditos.html" />
    <meta property="og:image" content="https://polimatch.com.br/brand/logo-volumetric.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1600" />
    <meta property="og:image:height" content="1000" />
    <meta property="og:image:alt" content="PoliMatch" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Créditos das fotos — PoliMatch" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="https://polimatch.com.br/brand/logo-volumetric.png" />
    <link rel="icon" href="./icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />
    <title>Créditos das fotos — PoliMatch</title>
  </head>
  <body>
    <!-- Página gerada por app/scripts/build-celebrity-cards.mjs a partir das listas de origem (output/sources.json) dos estágios ${Object.keys(PHOTO_STAGES).join(" e ")}. Não editar à mão. -->
    <div class="ps-shell" data-view="credits">
      <header class="ps-top">
        <a class="ps-brand" href="./" aria-label="PoliMatch, início">Poli<b>Match</b></a>
        <button class="pm-menu-btn" type="button" data-action="menu" aria-haspopup="dialog" aria-label="Abrir menu"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" /></svg></button>
      </header>
      <main class="ps-main ps-main--entry" aria-labelledby="credits-title">
        <p class="ps-kicker">PoliMatch</p>
        <h1 class="ps-title" id="credits-title">Créditos das fotos</h1>
        <p class="ps-hint">As fotos das cartas vêm da Wikimedia Commons, com licença livre. O nome de quem fez a foto leva à página dela.</p>
${sections.map(section).join("")}        <p class="pm-note">Cada foto foi recortada e redimensionada para caber na carta, que leva o nome da pessoa e o crédito. Nenhuma foto foi editada por IA. A moldura é desenhada por código, escrito com IA.</p>
${shareAlike.length ? `        <p class="pm-note">${shareAlike.length === 1 ? "A carta" : "As cartas"} de ${listOf(shareAlike)} ${shareAlike.length === 1 ? "pode ser reutilizada" : "podem ser reutilizadas"} nos termos da mesma licença da foto.</p>\n` : ""}        <p class="pm-note">A licença trata do direito de quem fez a foto. O PoliMatch não tem vínculo com as pessoas retratadas, e a presença de alguém aqui não indica apoio dela ao PoliMatch.</p>
        <div class="ps-stack"><a class="ps-btn" href="./">Voltar para as pesquisas</a></div>
      </main>
    </div>
    <script type="module" src="/src/credits-page.js"></script>
  </body>
</html>
`;
}
