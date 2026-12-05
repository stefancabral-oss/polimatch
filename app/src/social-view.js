// Telas sociais (ICM 81, #360, e ICM 79, #359; decisão 0010, escolhas 8 a 10).
// Regras puras e marcação: o que cada tela mostra, em que ordem, e com que
// texto. Nada aqui fala com a rede nem lê o armazenamento; a página
// (social-page.js) busca os dados e chama estas funções.
//
// Fotos das pesquisas criadas saem como `<img data-photo="<id>">` sem `src`:
// a rota da foto pede a sessão no cabeçalho, e a página põe o endereço do
// Blob (`URL.createObjectURL`) depois de buscar.

import { PIN_LIMIT, INSIGHTS_PEOPLE_BLOCK, MILESTONES } from "../../shared/social.js";
import { socialHref } from "./social-routes.js";

export const escapeText = (value = "") => String(value).replace(
  /[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
);

const NUMBER = new Intl.NumberFormat("pt-BR");
export const formatCount = (value) => (Number.isInteger(value) && value >= 0 ? NUMBER.format(value) : "–");

/** Os pontos de uma foto no ranking: "1 ponto", "0 pontos", "2 pontos". */
export const pointsText = (value) => `${formatCount(value)} ${value === 1 ? "ponto" : "pontos"}`;

/** Os superlikes de uma foto no ranking (ICM 90, #382): "1 superlike", "3 superlikes". */
export const superLikesText = (value) => `${formatCount(value)} ${value === 1 ? "superlike" : "superlikes"}`;

/** Há quanto tempo, curto, como no Instagram: "agora", "5 min", "3 h", "2 d", "4 sem". */
export function relativeTime(iso, now = new Date()) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const minutes = Math.max(0, Math.floor((now.getTime() - then) / 60000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d`;
  return `${Math.floor(days / 7)} sem`;
}

const handleText = (handle) => (typeof handle === "string" && handle ? `@${handle}` : "");

/**
 * A foto de perfil: a do Google quando o servidor mandou (só https), ou a
 * inicial do nome num círculo. Sem o endereço de origem (`no-referrer`): o
 * Google não precisa saber de que página veio o pedido.
 */
export function avatarMarkup({ handle, avatarUrl } = {}, size = 32) {
  const initial = escapeText((typeof handle === "string" && handle ? handle[0] : "?").toUpperCase());
  const url = typeof avatarUrl === "string" && /^https:\/\//.test(avatarUrl) ? avatarUrl : "";
  return `<span class="sp-avatar" style="--sp-avatar:${Number(size) || 32}px" aria-hidden="true">${url
    ? `<img src="${escapeText(url)}" alt="" referrerpolicy="no-referrer" decoding="async" loading="lazy">`
    : `<span>${initial}</span>`}</span>`;
}

const photoImg = (photoId, extra = "") => `<img data-photo="${escapeText(photoId)}" alt=""${extra} decoding="async" draggable="false">`;

// --- Seguir (escolha 1) ---

/**
 * O botão de seguir no perfil de outra pessoa: "Seguir" quando não segue,
 * "Solicitado" quando o pedido espera aceite (perfil privado), "Seguindo"
 * quando segue. Tocar em "Solicitado" ou "Seguindo" desfaz. Quem segue a
 * pessoa e ainda não é seguido de volta vê "Seguir de volta".
 */
export function followButton({ relation, followsYou = false } = {}) {
  if (relation === "following") return { label: "Seguindo", action: "unfollow", ghost: true };
  if (relation === "requested") return { label: "Solicitado", action: "unfollow", ghost: true };
  if (relation === "none") return { label: followsYou ? "Seguir de volta" : "Seguir", action: "follow", ghost: false };
  return null;
}

// --- Perfil (desenho 8) ---

/**
 * As peças da grade do perfil. Aba "pesquisas": as criadas (mais novas
 * primeiro) e as do site que a pessoa marcou e respondeu; aba "criadas": só
 * as criadas. As fixadas sobem para o topo, na ordem em que foram fixadas,
 * nas duas abas. Cada peça: `{ id, kind, title, href, pinned, cardId?,
 * coverPhotoId?, removed }`.
 */
export function profileTiles(profile, tab = "pesquisas") {
  const created = (Array.isArray(profile?.created) ? profile.created : [])
    .filter((entry) => entry && typeof entry.id === "string")
    .map((entry) => ({
      id: entry.id,
      kind: "created",
      title: String(entry.title || ""),
      href: socialHref.created(entry.id),
      coverPhotoId: typeof entry.coverPhotoId === "string" ? entry.coverPhotoId : "",
      pinned: entry.pinned === true,
      removed: entry.status === "removed",
    }));
  const answered = tab === "criadas" ? [] : (Array.isArray(profile?.answered) ? profile.answered : [])
    .filter((entry) => entry && typeof entry.surveyId === "string")
    .map((entry) => ({
      id: entry.surveyId,
      kind: "site",
      title: String(entry.question || ""),
      subject: String(entry.subject || ""),
      // Encerrada (ICM 82, #362): a peça leva ao resultado final, com o geral.
      href: entry.status === "closed" ? `${socialHref.survey(entry.surveyId)}&ver=resultado` : socialHref.survey(entry.surveyId),
      cardId: typeof entry.cardId === "string" ? entry.cardId : "",
      pinned: entry.pinned === true,
      removed: false,
      closed: entry.status === "closed",
    }));
  const all = [...created, ...answered];
  const order = Array.isArray(profile?.pinned) ? profile.pinned : [];
  const pinned = order.map((id) => all.find((tile) => tile.id === id)).filter(Boolean).map((tile) => ({ ...tile, pinned: true }));
  const rest = all.filter((tile) => !order.includes(tile.id)).map((tile) => ({ ...tile, pinned: false }));
  return [...pinned, ...rest];
}

/** Dá para fixar mais uma? Até 3 (desenho 8). */
export const canPinMore = (profile) => (Array.isArray(profile?.pinned) ? profile.pinned.length : 0) < PIN_LIMIT;

const PIN_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z"/></svg>';
const LOCK_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/**
 * Uma peça da grade. `art(cardId)` devolve a arte da carta do site
 * (`{ src, srcset, width, height }`) ou nada. No modo de fixar, a peça vira
 * botão que fixa ou desafixa.
 */
export function tileMarkup(tile, { art = () => null, pinMode = false } = {}) {
  const card = tile.kind === "site" ? art(tile.cardId) : null;
  const media = tile.kind === "created"
    ? (tile.coverPhotoId ? photoImg(tile.coverPhotoId) : "")
    : card ? `<img src="${escapeText(card.src)}" srcset="${escapeText(card.srcset || "")}" sizes="33vw" alt="" decoding="async" draggable="false">` : "";
  const badge = tile.pinned ? `<span class="sp-pin" title="Fixada">${PIN_ICON}<span class="sp-sr">Fixada.</span></span>` : "";
  const removed = tile.removed ? '<span class="sp-tile-flag">Fora do ar</span>' : tile.closed ? '<span class="sp-tile-flag">Encerrada</span>' : "";
  const label = `${tile.title}${tile.kind === "site" && tile.subject ? ` (${tile.subject})` : ""}${tile.closed ? ", encerrada" : ""}`;
  // Como no Instagram, a peça é só a imagem; o título fica no rótulo do link.
  // Sem imagem, o título aparece no lugar dela.
  const inner = media ? `${media}${badge}${removed}` : `${badge}${removed}<span class="sp-tile-title">${escapeText(tile.title)}</span>`;
  if (pinMode) {
    return `<button class="sp-tile" type="button" data-social="pin-toggle" data-id="${escapeText(tile.id)}" aria-pressed="${tile.pinned}" aria-label="${escapeText(`${tile.pinned ? "Desafixar" : "Fixar"}: ${label}`)}">${inner}</button>`;
  }
  return `<a class="sp-tile" href="${escapeText(tile.href)}" aria-label="${escapeText(`${label}${tile.pinned ? ", fixada" : ""}`)}">${inner}</a>`;
}

/**
 * O número "respostas" do perfil (ICM 90, #382, decisão 0019): as pessoas
 * que responderam as pesquisas criadas por quem é dono do perfil. Só aparece
 * para quem tem ao menos uma pesquisa criada no ar, e só quando o servidor
 * manda o número (o servidor de antes não manda; o perfil fechado manda
 * nulo). Devolve o número, ou null quando o perfil fica com os três de sempre.
 */
export function profileResponses(profile) {
  const value = profile?.counts?.responses;
  if (!Number.isInteger(value) || value < 0) return null;
  const onAir = (Array.isArray(profile?.created) ? profile.created : []).some((entry) => entry && entry.status === "active");
  return onAir ? value : null;
}

/**
 * O cabeçalho do perfil: foto, nome e os números. Três para quem não criou
 * pesquisa (pesquisas, seguidores, seguindo); quatro, com "respostas", para
 * quem tem pesquisa criada no ar. Com quatro, a foto fica menor e os números
 * dividem a largura em partes iguais, para caber em 360 px.
 */
export function profileHeaderMarkup(profile) {
  const counts = profile?.counts || {};
  const responses = profileResponses(profile);
  const four = responses !== null;
  const stat = (value, label) => `<span class="sp-stat"><b>${formatCount(value)}</b><small>${label}</small></span>`;
  return `<div class="sp-profile-head${four ? " sp-profile-head--four" : ""}">${avatarMarkup(profile, four ? 64 : 76)}<div class="sp-stats${four ? " sp-stats--four" : ""}">${stat(counts.surveys, "pesquisas")}${four ? stat(responses, "respostas") : ""}${stat(counts.followers, "seguidores")}${stat(counts.following, "seguindo")}</div></div>`;
}

export const lockedProfileMarkup = () => `<div class="sp-locked">${LOCK_ICON}<p><b>Esta conta é privada</b><br>Siga para ver as pesquisas.</p></div>`;

export const privateIcon = LOCK_ICON;

// --- Feed (escolha 7) ---

/**
 * Divide o feed do servidor em três partes, para a tela pôr as pesquisas do
 * site no meio: `head` (de quem a pessoa segue, com as indicações e
 * patrocinados entre eles), `caughtUp` (mostrar "Você está em dia") e `tail`
 * (as indicações que sobraram). "Você está em dia" só aparece depois de ao
 * menos uma pesquisa de quem a pessoa segue: num feed sem nenhuma, a frase
 * não diz nada.
 */
export function feedLayout(items) {
  const list = Array.isArray(items) ? items.filter((item) => item && typeof item.kind === "string") : [];
  const marker = list.findIndex((item) => item.kind === "caughtUp");
  const head = marker === -1 ? list : list.slice(0, marker);
  const tail = marker === -1 ? [] : list.slice(marker + 1);
  return {
    head,
    caughtUp: marker !== -1 && head.some((item) => item.kind === "following"),
    tail: tail.filter((item) => item.kind !== "caughtUp"),
  };
}

const FEED_LABEL = { following: "", suggested: "Sugerido para você", sponsored: "Patrocinado" };

/**
 * Um cartão do feed social. Pesquisa criada: quem criou, a foto de capa, a
 * pergunta e "Responder". Patrocinado: uma pesquisa do PoliMatch (escolha 6),
 * com `fan` (a marcação das cartas que a ilustram).
 */
export function feedPostMarkup(item, { now = new Date(), fan = "" } = {}) {
  const label = FEED_LABEL[item.kind] ?? "";
  if (item.kind === "sponsored") {
    const survey = item.survey || {};
    const href = socialHref.survey(survey.surveyId);
    return `<article class="sp-post sp-post--sponsored" data-kind="sponsored" data-survey="${escapeText(survey.surveyId)}">
      <header class="sp-post-head"><span class="sp-avatar sp-avatar--brand" style="--sp-avatar:32px" aria-hidden="true"><span>P</span></span><span class="sp-post-who"><b>PoliMatch</b><small>${label}</small></span></header>
      <a class="sp-post-media sp-post-media--fan" href="${escapeText(href)}" tabindex="-1" aria-hidden="true">${fan}</a>
      <div class="sp-post-body"><small>${escapeText(survey.subject || "")}</small><b>${escapeText(survey.question || "")}</b></div>
      <a class="sp-post-go" href="${escapeText(href)}">Responder <i aria-hidden="true">›</i><span class="sp-sr"> ${escapeText(survey.question || "")}</span></a>
    </article>`;
  }
  const survey = item.survey || {};
  const owner = survey.owner || {};
  const href = socialHref.created(survey.id);
  const when = relativeTime(survey.createdAt, now);
  return `<article class="sp-post" data-kind="${escapeText(item.kind)}" data-created="${escapeText(survey.id)}">
    <header class="sp-post-head"><a class="sp-post-owner" href="${escapeText(socialHref.user(owner.handle || ""))}">${avatarMarkup(owner, 32)}<span class="sp-post-who"><b>${escapeText(handleText(owner.handle))}</b><small>${label ? `${label}` : escapeText(when)}</small></span></a></header>
    <a class="sp-post-media" href="${escapeText(href)}" tabindex="-1" aria-hidden="true">${survey.coverPhotoId ? photoImg(survey.coverPhotoId) : ""}<span class="sp-post-count">${formatCount(survey.photoCount)} fotos</span></a>
    <div class="sp-post-body"><b>${escapeText(survey.title || "")}</b></div>
    <a class="sp-post-go" href="${escapeText(href)}">Responder <i aria-hidden="true">›</i><span class="sp-sr"> ${escapeText(survey.title || "")}</span></a>
  </article>`;
}

export const caughtUpMarkup = () => `<div class="sp-caughtup" role="note"><span class="sp-check" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><b>Você está em dia</b><small>Você viu as pesquisas novas de quem você segue.</small></div>`;

// --- Atividade (desenho 10) ---

// O sinal do marco na atividade (ICM 90, #382): uma linha que sobe, no lugar
// da foto de quem fez a ação.
const MILESTONE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 17l5-5 4 4 7-8"/><path d="M15 8h5v5"/></svg>';

/**
 * O que fica à esquerda de uma linha da atividade: a foto de quem fez a ação;
 * no marco, o sinal dele; sem ninguém para mostrar, um círculo vazio.
 */
export function activityAvatar(item) {
  if (item?.kind === "milestone") return `<span class="sp-avatar sp-avatar--mark" style="--sp-avatar:40px" aria-hidden="true">${MILESTONE_ICON}</span>`;
  if (item?.actor) return avatarMarkup(item.actor, 40);
  return '<span class="sp-avatar sp-avatar--empty" style="--sp-avatar:40px" aria-hidden="true"><span>·</span></span>';
}

/**
 * Uma linha da atividade: o texto (já escapado, com o nome em negrito) e
 * para onde o toque leva. Quem respondeu sem perfil ligado aparece sem nome.
 */
export function activityLine(item) {
  const who = item?.actor?.handle ? `<b>${escapeText(handleText(item.actor.handle))}</b>` : "";
  const title = item?.survey?.title ? `“${escapeText(item.survey.title)}”` : "a sua pesquisa";
  const surveyHref = item?.survey?.id ? socialHref.created(item.survey.id) : "";
  const userHref = item?.actor?.handle ? socialHref.user(item.actor.handle) : "";
  switch (item?.kind) {
    case "follow":
      return { html: `${who || "Alguém"} começou a seguir você.`, href: userHref };
    case "follow_request":
      return { html: `${who || "Alguém"} pediu para seguir você.`, href: userHref };
    case "follow_accepted":
      return { html: `${who || "Alguém"} aceitou o seu pedido para seguir.`, href: userHref };
    case "answer":
      return { html: `${who || "Uma pessoa"} respondeu ${item?.survey?.title ? `a ${title}` : title}.`, href: surveyHref };
    case "new_survey":
      return { html: `${who || "Alguém"} criou ${item?.survey?.title ? title : "uma pesquisa"}.`, href: surveyHref };
    case "milestone":
      // Marco (ICM 90, #382): a pesquisa da pessoa chegou a um dos números da
      // lista. Um número fora da lista não vira linha.
      if (!MILESTONES.includes(item?.count)) return null;
      return { html: `Sua pesquisa${item?.survey?.title ? ` ${title}` : ""} chegou a ${formatCount(item.count)} respostas.`, href: surveyHref };
    default:
      return null;
  }
}

// --- Insights (escolha 4) ---

/**
 * O que os insights dizem. Com menos de 5 pessoas não há ranking, e o aviso
 * diz quantas faltam. Com mais, o ranking diz de quantas pessoas é (o
 * servidor conta em blocos de 5).
 *
 * Com o reconhecimento (ICM 90, #382), `facts` traz as linhas novas, cada uma
 * só quando há o que dizer (`{ id, text }`, com o `id` do campo que a gerou):
 * "+N nas últimas 24 horas", "N vieram pela faixa A seguir" e "Faltam N para
 * M respostas."; e cada foto do ranking leva `superLikes`. Tudo isso só com o
 * servidor novo, que manda `last24h`: com o de antes, `facts` vem vazio e
 * `superLikes` vem 0, e a tela fica como era. "Faltam N para M" só aparece a
 * partir da primeira pessoa: com zero, o aviso do ranking já diz que são 5.
 */
export function insightsCopy(insights) {
  const whole = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);
  const people = whole(insights?.people);
  const rounds = whole(insights?.rounds);
  const ranked = whole(insights?.rankedPeople);
  const recognition = Number.isInteger(insights?.last24h);
  const ranking = (Array.isArray(insights?.ranking) ? insights.ranking.filter((row) => typeof row?.cardId === "string") : [])
    .map((row) => ({ ...row, superLikes: recognition ? whole(row.superLikes) : 0 }));
  const missing = Math.max(0, INSIGHTS_PEOPLE_BLOCK - people);
  const last24h = recognition ? whole(insights.last24h) : 0;
  const fromSuggestions = recognition ? whole(insights.fromSuggestions) : 0;
  const next = recognition && people > 0 && MILESTONES.includes(insights.nextMilestone) && insights.nextMilestone > people ? insights.nextMilestone : 0;
  const toNext = next - people;
  return {
    people,
    rounds,
    facts: [
      { id: "last24h", text: last24h ? `+${formatCount(last24h)} nas últimas 24 horas` : "" },
      { id: "fromSuggestions", text: fromSuggestions ? `${formatCount(fromSuggestions)} ${fromSuggestions === 1 ? "veio" : "vieram"} pela faixa A seguir` : "" },
      { id: "nextMilestone", text: next ? `${toNext === 1 ? "Falta" : "Faltam"} ${formatCount(toNext)} para ${formatCount(next)} respostas.` : "" },
    ].filter((fact) => fact.text),
    ranking: ranked ? ranking : [],
    notice: ranked
      ? ""
      // Com 5 ou mais respostas e nenhum bloco: parte delas só pulou.
      : people >= INSIGHTS_PEOPLE_BLOCK
        ? `O ranking aparece quando ${INSIGHTS_PEOPLE_BLOCK} pessoas escolherem ao menos uma foto. Até lá, só os números, para ninguém saber a escolha de uma pessoa.`
        : `O ranking aparece quando ${INSIGHTS_PEOPLE_BLOCK} pessoas responderem${missing && people ? ` (faltam ${missing})` : ""}. Até lá, só os números, para ninguém saber a escolha de uma pessoa.`,
    rankedNote: ranked && ranked < people ? `Ranking das primeiras ${ranked} pessoas. Ele muda a cada ${INSIGHTS_PEOPLE_BLOCK} pessoas novas.` : ranked ? `Ranking de ${ranked} pessoas. Ele muda a cada ${INSIGHTS_PEOPLE_BLOCK} pessoas novas.` : "",
  };
}

/**
 * O convite para compartilhar na página de quem criou (ICM 90, #382, decisão
 * 0019): "Mande para quem você quer que responda.", com o "Compartilhar" como
 * botão principal. Aparece logo depois de publicar e em toda visita enquanto
 * ninguém respondeu. Só com a pesquisa no ar e o perfil ligado: fora disso
 * ninguém abre o link.
 *
 * `answered` é quantas pessoas responderam (quem criou não conta), ou null
 * enquanto o número não chegou ou não deu para ler: sem saber, o convite só
 * aparece logo depois de publicar.
 */
export function showShareInvite({ justCreated = false, removed = false, profileOff = false, answered = null } = {}) {
  if (removed || profileOff) return false;
  return Boolean(justCreated) || answered === 0;
}

// --- Denúncia (escolha 5) ---

export const REPORT_REASON_LABELS = Object.freeze({
  spam: "Spam",
  ofensiva: "Ofensiva",
  nudez: "Nudez",
  falsa: "Falsa ou enganosa",
  outro: "Outro motivo",
});

/** A recusa do servidor em texto para a pessoa. */
export function socialRefusal(error, fallback = "Não deu agora. Tente de novo em instantes.") {
  if (!error) return fallback;
  if (error.status === 0) return navigator?.onLine === false ? "Sem conexão. Confira a internet e tente de novo." : "Não conseguimos falar com o servidor. Tente de novo.";
  switch (error.code) {
    case "CPF_REGISTRATION_REQUIRED":
      return "Falta o cadastro com CPF. Ele é feito na primeira vez que você responde uma pesquisa do site.";
    case "SOCIAL_PROFILE_REQUIRED":
      return "Ligue o seu perfil em Editar perfil para seguir pessoas e fixar pesquisas.";
    case "GOOGLE_ACCOUNT_REQUIRED":
      return "Entre com Google pelo menu para usar esta parte.";
    case "SOCIAL_UPLOAD_LIMIT":
      return "Há fotos demais esperando pesquisa. Publique uma pesquisa ou espere um dia.";
    case "SOCIAL_UPLOAD_DAILY_LIMIT":
      return "Você chegou ao limite de fotos de hoje. Tente amanhã.";
    case "SOCIAL_CREATE_LIMIT":
      return "Você chegou ao limite de pesquisas de hoje. Tente amanhã.";
    case "SOCIAL_PHOTO_TOO_LARGE":
      return "Uma foto passou de 2 MB.";
    case "SOCIAL_PHOTO_TYPE_INVALID":
    case "SOCIAL_PHOTO_EMPTY":
      return "Uma das fotos não é JPEG, PNG ou WebP.";
    case "SOCIAL_PIN_LIMIT":
      return `Dá para fixar até ${PIN_LIMIT}. Desafixe uma antes.`;
    case "SOCIAL_PROFILE_PRIVATE":
      return "Esta conta é privada. Siga para ver as pesquisas.";
    default:
      break;
  }
  if (error.status === 401) return "Sua sessão venceu. Abra o menu, saia e entre de novo.";
  if (error.status === 404) return "Não encontramos. Pode ter sido apagada ou tirada do ar.";
  if (error.status === 429) return "Muitas tentativas agora. Espere um pouco e tente de novo.";
  return fallback;
}
