// As telas sociais dentro da página da capa (ICM 81, #360, e ICM 79, #359;
// decisão 0010): Perfil (o próprio e o de outra pessoa), Buscar, Criar,
// Atividade, os insights da pesquisa criada (para quem criou), a denúncia e
// os cartões sociais do feed. A página da pesquisa (photo-survey-page.js)
// cuida do endereço, do rodapé e do voto; aqui ficam os dados e as telas.
//
// Abrir uma tela só lê. Gravam só os toques: seguir e deixar de seguir,
// aceitar e recusar pedido, fixar e desafixar, enviar foto e publicar,
// apagar e denunciar.

import { CREATED_SURVEY_MAX_PHOTOS, CREATED_SURVEY_MIN_PHOTOS, CREATED_SURVEY_TITLE_MAX, REPORT_REASONS, normalizeSearch, normalizeTitle } from "../../shared/social.js";
import { loadMyProfile } from "./api.js";
import { profileLink } from "./profile-view.js";
import {
  answerRequest,
  createSurvey,
  deleteCreatedSurvey,
  fetchPhoto,
  follow,
  loadActivity,
  loadCreatedSurvey,
  loadFeed,
  loadInsights,
  loadRequests,
  loadSocialMe,
  loadSocialProfile,
  loadSuggestions,
  pinSurvey,
  reportCreatedSurvey,
  searchProfiles,
  unfollow,
  unpinSurvey,
  uploadPhoto,
} from "./social-api.js";
import { createPhotoCache } from "./social-photo-cache.js";
import { createProblem, drawNote, reducePhoto, roomForPhotos } from "./social-photo.js";
import { socialHref } from "./social-routes.js";
import {
  REPORT_REASON_LABELS,
  activityAvatar,
  activityLine,
  avatarMarkup,
  canPinMore,
  caughtUpMarkup,
  escapeText,
  feedLayout,
  feedPostMarkup,
  followButton,
  formatCount,
  insightsCopy,
  pointsText,
  lockedProfileMarkup,
  privateIcon,
  profileHeaderMarkup,
  profileTiles,
  relativeTime,
  showShareInvite,
  socialRefusal,
  superLikesText,
  tileMarkup,
} from "./social-view.js";

const SEARCH_DELAY_MS = 250;

/**
 * `host` é a página: `root`, `readKey()`, `renderShell({ step, body,
 * mainClass, focus })` (monta o topo com o menu e o rodapé), `art(cardId)`
 * (a arte de uma carta do site), `fan(surveyId)` (a marcação das cartas que
 * ilustram uma pesquisa do site), `navigate(search)` (troca de visão sem
 * recarregar) e `rerenderFeed()`.
 */
export function createSocialPages(host) {
  const { root } = host;
  const photos = createPhotoCache({ fetchBlob: (id) => fetchPhoto(host.readKey(), id) });
  // Cresce a cada tela nova: o que chega de uma tela anterior é ignorado.
  let run = 0;
  let screen = "";
  let owner = "";
  let notice = "";
  let busy = false;

  // Perfil
  let profile = null;
  let profileHandle = "";
  let profileTab = "pesquisas";
  let pinMode = false;
  let unmarkedAnswered = 0;
  // Buscar
  let query = "";
  let searchTimer = 0;
  let suggestions = null;
  let results = null;
  // Criar
  let title = "";
  let picks = [];
  let pickSeq = 0;
  let progressText = "";
  let myProfile = null;
  // Atividade
  let activity = null;
  let activityNext = null;
  let requests = [];
  // Pesquisa criada própria (insights)
  let mine = null;
  let insights = null;
  // Se a contagem dos insights veio do servidor (numa falha, a tela mostra zeros).
  let insightsRead = false;
  let pinnedIds = [];
  let confirmDelete = false;
  let justCreated = "";
  // Feed
  let feed = { items: [], nextCursor: null, loaded: false, key: "" };
  let feedBusy = false;

  const key = () => host.readKey();
  const fresh = () => {
    run += 1;
    return run;
  };
  const noticeMarkup = () => `<p class="ps-notice" id="sp-notice" role="alert"${notice ? "" : " hidden"}>${escapeText(notice)}</p>`;

  function paint({ step, body, mainClass = "", focus = false }) {
    host.renderShell({ step, body, mainClass: `sp-main ${mainClass}`, focus });
    photos.hydrate(root);
  }

  function setNotice(text) {
    notice = text;
    const target = root.querySelector("#sp-notice");
    if (!target) return;
    target.textContent = text;
    target.hidden = !text;
  }

  // --- Abrir e sair ---------------------------------------------------------

  /** Abre uma rota social: `{ kind: "view", view }` ou `{ kind: "user", handle }`. */
  function open(route) {
    leave();
    owner = key();
    if (route.kind === "user") return openProfile(route.handle);
    if (route.view === "perfil") return openProfile("");
    if (route.view === "buscar") return openSearch();
    if (route.view === "criar") return openCreate();
    if (route.view === "atividade") return openActivity();
    return undefined;
  }

  /** Sai da tela social: revoga as fotos e solta o que a tela de criar guardava. */
  function leave() {
    fresh();
    // Sem dono até a próxima tela abrir: a tela de entrar, sem conta, não fica
    // presa quando a mesma conta volta noutra aba.
    owner = "";
    window.clearTimeout(searchTimer);
    photos.releaseAll();
    for (const pick of picks) if (pick.url) URL.revokeObjectURL(pick.url);
    picks = [];
    title = "";
    progressText = "";
    screen = "";
    notice = "";
    busy = false;
    pinMode = false;
    confirmDelete = false;
    closeReport();
  }

  const ownerKey = () => owner;

  // --- Perfil (desenho 8) ---------------------------------------------------

  async function openProfile(handle) {
    screen = "profile";
    profileHandle = handle;
    profile = null;
    profileTab = "pesquisas";
    unmarkedAnswered = 0;
    const mineRun = fresh();
    paint({ step: "Perfil", body: `<p class="ps-kicker">Perfil</p><h1 class="ps-title" id="ps-title" tabindex="-1">${handle ? escapeText(`@${handle}`) : "Meu perfil"}</h1><p class="ps-hint">Carregando…</p>` });
    try {
      profile = handle ? await loadSocialProfile(key(), handle) : await loadSocialMe(key());
    } catch (error) {
      if (mineRun !== run) return;
      notice = error.status === 404 ? "" : socialRefusal(error);
      paint({
        step: "Perfil",
        focus: true,
        body: `<p class="ps-kicker">Perfil</p><h1 class="ps-title" id="ps-title" tabindex="-1">${error.status === 404 ? "Perfil não encontrado." : "Não deu para abrir este perfil."}</h1>${noticeMarkup()}<div class="sp-actions"><button class="ps-btn ps-btn--ghost" type="button" data-social="reload">Tentar de novo</button></div>`,
      });
      return;
    }
    if (mineRun !== run) return;
    // O próprio perfil ganha o aviso das pesquisas respondidas fora do perfil.
    if (profile.relation === "self") {
      profileHandle = profile.handle || "";
      unmarkedAnswered = await countUnmarked(mineRun);
      if (mineRun !== run) return;
    }
    renderProfile({ focus: true });
  }

  async function countUnmarked(mineRun) {
    try {
      const raw = await loadMyProfile(key());
      if (mineRun !== run) return 0;
      const shown = new Set((profile.answered || []).map((entry) => entry.surveyId));
      return (Array.isArray(raw?.firstPlaces) ? raw.firstPlaces : []).filter((entry) => entry && !shown.has(entry.surveyId)).length;
    } catch {
      return 0;
    }
  }

  function renderProfile({ focus = false } = {}) {
    const self = profile.relation === "self";
    const name = profile.handle ? `@${profile.handle}` : "Meu perfil";
    const button = followButton(profile);
    const tiles = profileTiles(profile, profileTab);
    const disabled = self && !profile.enabled;
    const actions = self
      ? `<div class="sp-actions"><a class="sp-btn" href="./meu-perfil.html">Editar perfil</a>${profile.enabled && profile.handle ? '<button class="sp-btn" type="button" data-social="share-profile">Compartilhar</button>' : ""}</div>`
      : `<div class="sp-actions">${button ? `<button class="sp-btn${button.ghost ? "" : " sp-btn--primary"}" type="button" data-social="${button.action}" data-handle="${escapeText(profile.handle)}"${busy ? " disabled" : ""}>${escapeText(button.label)}</button>` : ""}<button class="sp-btn" type="button" data-social="share-profile">Compartilhar</button></div>`;
    const off = disabled
      ? `<div class="sp-callout"><b>Seu perfil está desligado.</b> Ninguém vê o seu perfil nem as pesquisas que você criar, e você não segue ninguém. <a href="./meu-perfil.html">Ligar o perfil</a></div>`
      : "";
    const tabs = `<div class="sp-tabs" role="tablist" aria-label="Pesquisas do perfil">${[["pesquisas", "Pesquisas"], ["criadas", "Criadas"]].map(([id, label]) => `<button class="sp-tab" type="button" role="tab" data-social="tab" data-tab="${id}" aria-selected="${profileTab === id}">${label}</button>`).join("")}</div>`;
    const pinTools = self && profile.enabled && tiles.length
      ? `<div class="sp-pinbar">${pinMode ? `<span>Toque para fixar até 3 no topo.</span><button class="ps-link" type="button" data-social="pin-mode">Concluir</button>` : '<button class="ps-link" type="button" data-social="pin-mode">Fixar pesquisas</button>'}</div>`
      : "";
    const empty = profileTab === "criadas"
      ? (self ? `Você ainda não criou pesquisa. <a href="${socialHref.create}">Criar a primeira</a>` : "Nenhuma pesquisa criada ainda.")
      : (self ? "Nenhuma pesquisa no perfil ainda. Responda uma pesquisa e marque em Editar perfil, ou crie a sua." : "Nenhuma pesquisa ainda.");
    const grid = !profile.visible
      ? lockedProfileMarkup()
      : tiles.length
        ? `<div class="sp-grid${pinMode ? " is-pinning" : ""}">${tiles.map((tile) => tileMarkup(tile, { art: host.art, pinMode })).join("")}</div>`
        : `<p class="sp-empty">${empty}</p>`;
    const unmarked = self && profileTab === "pesquisas" && unmarkedAnswered
      ? `<p class="sp-note">${unmarkedAnswered === 1 ? "1 pesquisa que você respondeu não está" : `${unmarkedAnswered} pesquisas que você respondeu não estão`} no perfil. <a href="./meu-perfil.html">Marcar em Editar perfil</a></p>`
      : "";
    paint({
      step: "Perfil",
      mainClass: "sp-main--profile",
      focus,
      body: `<h1 class="sp-handle" id="ps-title" tabindex="-1">${escapeText(name)}${profile.private ? `<span class="sp-lock" title="Conta privada">${privateIcon}<span class="sp-sr"> (conta privada)</span></span>` : ""}</h1>
        ${profileHeaderMarkup(profile)}
        ${!self && profile.followsYou ? '<p class="sp-follows-you">Segue você</p>' : ""}
        ${off}${actions}${noticeMarkup()}
        ${profile.visible ? tabs : ""}${profile.visible ? pinTools : ""}${grid}${unmarked}`,
    });
  }

  async function toggleFollow(handle, action) {
    if (busy || !handle) return;
    busy = true;
    notice = "";
    const mineRun = run;
    const target = root.querySelector(`[data-social="${action}"][data-handle="${CSS.escape(handle)}"]`);
    if (target) target.disabled = true;
    let result;
    try {
      result = action === "follow" ? await follow(key(), handle) : await unfollow(key(), handle);
    } catch (error) {
      if (mineRun !== run) return;
      busy = false;
      if (target) target.disabled = false;
      setNotice(socialRefusal(error));
      return;
    }
    if (mineRun !== run) return;
    busy = false;
    const relation = result?.status === "following" ? "following" : result?.status === "requested" ? "requested" : "none";
    if (screen === "profile" && profile && profile.handle === handle) {
      // Seguir um perfil privado aceito, ou deixar de seguir, muda o que se vê: lê de novo.
      if (relation === "following" && !profile.visible) {
        openProfile(handle);
        return;
      }
      const followers = profile.counts?.followers ?? 0;
      const delta = (relation === "following" ? 1 : 0) - (profile.relation === "following" ? 1 : 0);
      profile = { ...profile, relation, counts: { ...profile.counts, followers: Math.max(0, followers + delta) } };
      if (relation !== "following" && profile.private) profile = { ...profile, visible: false, answered: [], created: [], pinned: [], counts: { ...profile.counts, surveys: null } };
      renderProfile();
      root.querySelector('.sp-actions [data-social]')?.focus({ preventScroll: true });
      return;
    }
    // Buscar e sugestões: só o botão daquela linha muda.
    if (screen === "search") {
      const markRelation = (list) => list?.map((row) => (row.handle === handle ? { ...row, relation } : row));
      suggestions = markRelation(suggestions);
      results = markRelation(results);
      renderSearchResults();
      root.querySelector(`[data-handle="${CSS.escape(handle)}"]`)?.focus({ preventScroll: true });
    }
  }

  async function shareProfile() {
    const handle = profile?.handle;
    if (!handle) return;
    const link = profileLink(handle);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "PoliMatch", text: `@${handle} no PoliMatch`, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setNotice("Link do perfil copiado.");
    } catch (error) {
      if (error?.name === "AbortError") return;
      setNotice(`O endereço do perfil é ${link}`);
    }
  }

  async function togglePin(id) {
    if (busy || !profile) return;
    const pinned = profile.pinned.includes(id);
    if (!pinned && !canPinMore(profile)) {
      setNotice(socialRefusal({ code: "SOCIAL_PIN_LIMIT" }));
      return;
    }
    busy = true;
    const mineRun = run;
    try {
      const result = pinned ? await unpinSurvey(key(), id) : await pinSurvey(key(), id);
      if (mineRun !== run) return;
      profile = { ...profile, pinned: Array.isArray(result?.pinned) ? result.pinned : profile.pinned };
      notice = "";
    } catch (error) {
      if (mineRun !== run) return;
      notice = socialRefusal(error);
    }
    busy = false;
    renderProfile();
    root.querySelector(`[data-social="pin-toggle"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  // --- Buscar ---------------------------------------------------------------

  async function openSearch() {
    screen = "search";
    query = "";
    results = null;
    suggestions = null;
    const mineRun = fresh();
    paint({
      step: "Buscar",
      mainClass: "sp-main--search",
      body: `<h1 class="sp-sr" id="ps-title" tabindex="-1">Buscar</h1>
        <form class="sp-search" role="search" id="sp-search-form"><label class="sp-sr" for="sp-search">Buscar perfis pelo nome</label>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
          <input type="search" id="sp-search" name="q" placeholder="Buscar perfis" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="21" enterkeyhint="search"></form>
        ${noticeMarkup()}
        <div id="sp-results" aria-live="polite"><p class="sp-label">Sugestões para seguir</p><p class="sp-empty">Carregando…</p></div>`,
    });
    root.querySelector("#ps-title")?.focus({ preventScroll: true });
    try {
      const data = await loadSuggestions(key());
      if (mineRun !== run) return;
      suggestions = (Array.isArray(data?.profiles) ? data.profiles : []).map((row) => ({ ...row, relation: "none" }));
    } catch (error) {
      if (mineRun !== run) return;
      suggestions = [];
      setNotice(socialRefusal(error, "Não deu para carregar as sugestões."));
    }
    renderSearchResults();
  }

  function personRow(row, { withButton }) {
    const detail = row.mutual
      ? `${formatCount(row.mutual)} em comum`
      : Number.isInteger(row.followers)
        ? `${formatCount(row.followers)} seguidores · ${formatCount(row.surveys)} pesquisas`
        : row.private ? "Conta privada" : "";
    const button = withButton ? followButton({ relation: row.relation || "none" }) : null;
    return `<li class="sp-person"><a href="${escapeText(socialHref.user(row.handle))}">${avatarMarkup(row, 44)}<span class="sp-person-text"><b>${escapeText(`@${row.handle}`)}${row.private ? `<span class="sp-lock">${privateIcon}<span class="sp-sr"> (conta privada)</span></span>` : ""}</b>${detail ? `<small>${escapeText(detail)}</small>` : ""}</span></a>${button ? `<button class="sp-btn sp-btn--small${button.ghost ? "" : " sp-btn--primary"}" type="button" data-social="${button.action}" data-handle="${escapeText(row.handle)}">${escapeText(button.label)}</button>` : ""}</li>`;
  }

  function renderSearchResults() {
    const target = root.querySelector("#sp-results");
    if (!target || screen !== "search") return;
    if (query) {
      if (!normalizeSearch(query)) {
        target.innerHTML = '<p class="sp-empty">Use letras sem acento, números ou _.</p>';
        return;
      }
      if (results === null) {
        target.innerHTML = '<p class="sp-empty">Buscando…</p>';
        return;
      }
      target.innerHTML = results.length
        ? `<ul class="sp-people">${results.map((row) => personRow(row, { withButton: false })).join("")}</ul>`
        : `<p class="sp-empty">Nenhum perfil começa com “${escapeText(query)}”.</p>`;
    } else {
      target.innerHTML = `<p class="sp-label">Sugestões para seguir</p>${suggestions === null
        ? '<p class="sp-empty">Carregando…</p>'
        : suggestions.length
          ? `<ul class="sp-people">${suggestions.map((row) => personRow(row, { withButton: true })).join("")}</ul>`
          : '<p class="sp-empty">Sem sugestões agora.</p>'}`;
    }
  }

  function searchInput(value) {
    query = value.trim();
    results = null;
    window.clearTimeout(searchTimer);
    renderSearchResults();
    const text = normalizeSearch(query);
    if (!query || !text) return;
    const mineRun = run;
    searchTimer = window.setTimeout(async () => {
      try {
        const data = await searchProfiles(key(), text);
        if (mineRun !== run || normalizeSearch(query) !== text) return;
        results = Array.isArray(data?.profiles) ? data.profiles : [];
        setNotice("");
      } catch (error) {
        if (mineRun !== run) return;
        results = [];
        setNotice(socialRefusal(error, "Não deu para buscar agora."));
      }
      renderSearchResults();
    }, SEARCH_DELAY_MS);
  }

  // --- Criar (escolha 2) ----------------------------------------------------

  async function openCreate() {
    screen = "create";
    title = "";
    picks = [];
    myProfile = null;
    const mineRun = fresh();
    renderCreate({ focus: true });
    try {
      myProfile = await loadSocialMe(key());
    } catch {
      myProfile = null;
    }
    if (mineRun !== run) return;
    const warning = root.querySelector("#sp-create-off");
    if (warning && myProfile && !myProfile.enabled) warning.hidden = false;
  }

  const readyCount = () => picks.filter((pick) => pick.status === "ready").length;

  function picksMarkup() {
    const tiles = picks.map((pick, index) => `<li class="sp-pick" data-status="${pick.status}">${pick.url ? `<img src="${escapeText(pick.url)}" alt="">` : ""}${pick.status === "reducing" ? '<span class="sp-pick-state">Preparando…</span>' : pick.status === "failed" ? `<span class="sp-pick-state">${escapeText(pick.error || "Não abriu")}</span>` : pick.photoId ? '<span class="sp-pick-ok" aria-hidden="true">✓</span>' : ""}<button class="sp-pick-remove" type="button" data-social="pick-remove" data-pick="${pick.key}" aria-label="Tirar a foto ${index + 1}"${busy ? " disabled" : ""}>×</button></li>`).join("");
    const add = picks.length < CREATED_SURVEY_MAX_PHOTOS
      ? `<li class="sp-pick sp-pick--add"><label for="sp-files"${busy ? ' aria-disabled="true"' : ""}><span aria-hidden="true">+</span><small>Fotos</small></label></li>`
      : "";
    return `${tiles}${add}`;
  }

  function createStatus() {
    const ready = readyCount();
    const note = drawNote(ready);
    return `${ready} de ${CREATED_SURVEY_MAX_PHOTOS} fotos${ready < CREATED_SURVEY_MIN_PHOTOS ? ` · mínimo ${CREATED_SURVEY_MIN_PHOTOS}` : ""}${note ? `. ${note}` : ""}`;
  }

  function renderCreate({ focus = false } = {}) {
    paint({
      step: "Criar",
      mainClass: "sp-main--create",
      focus,
      body: `<p class="ps-kicker">Criar</p><h1 class="ps-title" id="ps-title" tabindex="-1">Nova pesquisa</h1>
        <p class="ps-hint">Escolha de ${CREATED_SURVEY_MIN_PHOTOS} a ${CREATED_SURVEY_MAX_PHOTOS} fotos. Quem responder escolhe uma por tela, como nas pesquisas do PoliMatch, e você vê os insights.</p>
        <p class="sp-callout" id="sp-create-off"${myProfile && !myProfile.enabled ? "" : " hidden"}><b>Seu perfil está desligado.</b> A pesquisa fica guardada, mas ninguém a vê até você ligar o perfil. <a href="./meu-perfil.html">Ligar o perfil</a></p>
        <form class="sp-create" id="sp-create" novalidate>
          <div class="ps-field"><label for="sp-title">Pergunta</label>
            <input id="sp-title" name="title" maxlength="${CREATED_SURVEY_TITLE_MAX}" autocomplete="off" placeholder="Qual destas você prefere?" value="${escapeText(title)}"${busy ? " disabled" : ""}>
            <small id="sp-title-count">${[...title].length}/${CREATED_SURVEY_TITLE_MAX}</small></div>
          <p class="sp-label" id="sp-photos-label">Fotos</p>
          <ul class="sp-picks" id="sp-picks" aria-labelledby="sp-photos-label">${picksMarkup()}</ul>
          <input class="sp-file" type="file" id="sp-files" accept="image/*" multiple tabindex="-1"${busy ? " disabled" : ""}>
          <p class="sp-note" id="sp-create-status">${escapeText(createStatus())}</p>
          ${noticeMarkup()}
          <p class="sp-progress" id="sp-progress" role="status"${progressText ? "" : " hidden"}>${escapeText(progressText)}</p>
          <div class="sp-create-go"><button class="ps-btn" type="submit" id="sp-publish"${busy ? " disabled" : ""}>${busy ? "Publicando…" : "Publicar"}</button></div>
        </form>`,
    });
  }

  /** Atualiza só as fotos e o estado, sem tirar o foco do título. */
  function refreshPicks() {
    if (screen !== "create") return;
    const list = root.querySelector("#sp-picks");
    if (list) list.innerHTML = picksMarkup();
    const status = root.querySelector("#sp-create-status");
    if (status) status.textContent = createStatus();
  }

  async function addFiles(fileList) {
    const files = [...(fileList || [])];
    const room = roomForPhotos(picks.length, files.length);
    if (files.length > room) setNotice(`São até ${CREATED_SURVEY_MAX_PHOTOS} fotos: ${files.length - room === 1 ? "1 ficou de fora" : `${files.length - room} ficaram de fora`}.`);
    else setNotice("");
    const added = files.slice(0, room).map((file) => ({ key: String(++pickSeq), file, status: "reducing", blob: null, url: "", photoId: "", error: "" }));
    picks = [...picks, ...added];
    refreshPicks();
    const mineRun = run;
    // Uma por vez: reduzir várias fotos grandes juntas pesa na memória do celular.
    for (const pick of added) {
      try {
        const { blob } = await reducePhoto(pick.file);
        if (mineRun !== run || !picks.includes(pick)) continue;
        pick.blob = blob;
        pick.url = URL.createObjectURL(blob);
        pick.status = "ready";
      } catch (error) {
        if (mineRun !== run || !picks.includes(pick)) continue;
        pick.status = "failed";
        pick.error = error?.code === "too-large" ? "Grande demais" : "Não abriu";
      }
      pick.file = null;
      refreshPicks();
    }
  }

  function removePick(pickKey) {
    if (busy) return;
    const pick = picks.find((entry) => entry.key === pickKey);
    if (!pick) return;
    if (pick.url) URL.revokeObjectURL(pick.url);
    picks = picks.filter((entry) => entry !== pick);
    refreshPicks();
    (root.querySelector(".sp-pick-remove") || root.querySelector('label[for="sp-files"]'))?.focus?.({ preventScroll: true });
  }

  function setProgress(text) {
    progressText = text;
    const target = root.querySelector("#sp-progress");
    if (!target) return;
    target.textContent = text;
    target.hidden = !text;
  }

  async function publish() {
    if (busy || screen !== "create") return;
    if (picks.some((pick) => pick.status === "reducing")) {
      setNotice("Espere as fotos terminarem de preparar.");
      return;
    }
    const ready = picks.filter((pick) => pick.status === "ready");
    const problem = createProblem({ title, photos: ready.length });
    if (problem) {
      setNotice(problem.text);
      root.querySelector(problem.field === "title" ? "#sp-title" : 'label[for="sp-files"]')?.focus?.({ preventScroll: true });
      return;
    }
    busy = true;
    notice = "";
    progressText = "";
    const mineRun = run;
    const session = key();
    renderCreate();
    try {
      // As fotos que já subiram numa tentativa anterior não sobem de novo.
      for (const [index, pick] of ready.entries()) {
        if (pick.photoId) continue;
        setProgress(`Enviando foto ${index + 1} de ${ready.length}…`);
        const sent = await uploadPhoto(session, pick.blob);
        if (mineRun !== run) return;
        pick.photoId = sent.photoId;
      }
      setProgress("Publicando…");
      const survey = await createSurvey(session, { title: normalizeTitle(title), photoIds: ready.map((pick) => pick.photoId) });
      if (mineRun !== run) return;
      busy = false;
      justCreated = survey.id;
      host.navigate(`?c=${encodeURIComponent(survey.id)}`);
    } catch (error) {
      if (mineRun !== run) return;
      busy = false;
      progressText = "";
      notice = socialRefusal(error, "Não deu para publicar agora. As fotos continuam aqui: tente de novo.");
      renderCreate();
      root.querySelector("#sp-notice")?.focus?.({ preventScroll: true });
    }
  }

  // --- Atividade (desenho 10) -----------------------------------------------

  async function openActivity() {
    screen = "activity";
    activity = null;
    activityNext = null;
    requests = [];
    const mineRun = fresh();
    renderActivity({ focus: true });
    const [events, pending] = await Promise.all([
      loadActivity(key()).then((value) => ({ value }), (error) => ({ error })),
      loadRequests(key()).then((value) => value, () => null),
    ]);
    if (mineRun !== run) return;
    requests = Array.isArray(pending?.requests) ? pending.requests : [];
    if (events.error) {
      activity = [];
      notice = socialRefusal(events.error, "Não deu para carregar a atividade.");
    } else {
      activity = Array.isArray(events.value?.items) ? events.value.items : [];
      activityNext = events.value?.nextBefore || null;
    }
    renderActivity();
  }

  function renderActivity({ focus = false } = {}) {
    const now = new Date();
    const requestRows = requests.map((row) => `<li class="sp-person"><a href="${escapeText(socialHref.user(row.handle))}">${avatarMarkup(row, 44)}<span class="sp-person-text"><b>${escapeText(`@${row.handle}`)}</b><small>quer seguir você · ${escapeText(relativeTime(row.requestedAt, now))}</small></span></a><span class="sp-pair"><button class="sp-btn sp-btn--small sp-btn--primary" type="button" data-social="accept" data-handle="${escapeText(row.handle)}">Aceitar</button><button class="sp-btn sp-btn--small" type="button" data-social="decline" data-handle="${escapeText(row.handle)}">Recusar</button></span></li>`).join("");
    const rows = (activity || []).map((item) => {
      const line = activityLine(item);
      if (!line) return "";
      const text = `<span class="sp-activity-text">${line.html} <small>${escapeText(relativeTime(item.at, now))}</small></span>`;
      const who = activityAvatar(item);
      return `<li class="sp-activity"${item.kind === "milestone" ? ' data-kind="milestone"' : ""}>${line.href ? `<a href="${escapeText(line.href)}">${who}${text}</a>` : `<span class="sp-activity-row">${who}${text}</span>`}</li>`;
    }).join("");
    paint({
      step: "Atividade",
      mainClass: "sp-main--activity",
      focus,
      body: `<h1 class="ps-title" id="ps-title" tabindex="-1">Atividade</h1>${noticeMarkup()}
        ${requests.length ? `<section aria-labelledby="sp-requests"><p class="sp-label" id="sp-requests">Pedidos para seguir</p><ul class="sp-people">${requestRows}</ul></section>` : ""}
        ${activity === null ? '<p class="sp-empty">Carregando…</p>' : rows ? `<ul class="sp-activities">${rows}</ul>` : '<p class="sp-empty">Nada por aqui ainda. Quando alguém seguir você, responder às suas pesquisas ou quem você segue criar uma pesquisa, aparece aqui.</p>'}
        ${activityNext ? '<div class="sp-more"><button class="ps-link" type="button" data-social="activity-more">Ver mais</button></div>' : ""}`,
    });
  }

  async function moreActivity() {
    if (busy || !activityNext) return;
    busy = true;
    const mineRun = run;
    try {
      const data = await loadActivity(key(), activityNext);
      if (mineRun !== run) return;
      activity = [...activity, ...(Array.isArray(data?.items) ? data.items : [])];
      activityNext = data?.nextBefore || null;
    } catch (error) {
      if (mineRun !== run) return;
      notice = socialRefusal(error);
    }
    busy = false;
    renderActivity();
  }

  async function answer(handle, accept) {
    if (busy) return;
    busy = true;
    const mineRun = run;
    try {
      await answerRequest(key(), handle, accept);
      if (mineRun !== run) return;
      requests = requests.filter((row) => row.handle !== handle);
      notice = accept ? `@${handle} agora segue você.` : "";
    } catch (error) {
      if (mineRun !== run) return;
      notice = socialRefusal(error);
    }
    busy = false;
    renderActivity();
    root.querySelector("#sp-notice:not([hidden])")?.focus?.({ preventScroll: true });
  }

  // --- A pesquisa criada própria: insights (escolha 4) ----------------------

  /**
   * Lê a pesquisa criada. Devolve `{ view }` para quem vai responder (a
   * página joga com ela) ou mostra a tela de quem criou e devolve
   * `{ handled: true }`. Com `answer`, quem criou também joga (ICM 84, #369),
   * a não ser que a pesquisa tenha saído do ar. Uma recusa vai para quem
   * chamou.
   */
  async function openCreated(id, { answer = false } = {}) {
    leave();
    owner = key();
    const mineRun = fresh();
    const view = await loadCreatedSurvey(key(), id);
    if (mineRun !== run) return { stale: true };
    if (!view?.mine || (answer && view.status === "active")) return { view };
    screen = "insights";
    mine = view;
    insights = null;
    insightsRead = false;
    pinnedIds = [];
    confirmDelete = false;
    renderInsights({ focus: true });
    const [data, me] = await Promise.all([
      loadInsights(key(), id).then((value) => ({ value }), (error) => ({ error })),
      loadSocialMe(key()).then((value) => value, () => null),
    ]);
    if (mineRun !== run) return { handled: true };
    if (data.error) notice = socialRefusal(data.error, "Não deu para carregar os insights.");
    insights = data.value || { people: 0, rounds: 0, rankedPeople: 0, ranking: [] };
    insightsRead = Boolean(data.value);
    pinnedIds = Array.isArray(me?.pinned) ? me.pinned : [];
    myProfile = me;
    renderInsights();
    return { handled: true };
  }

  /** O endereço do Blob de uma foto já buscada para a pesquisa (a página usa para as cartas). */
  const photoUrl = (id) => photos.url(id);

  function renderInsights({ focus = false } = {}) {
    const view = mine;
    const copy = insightsCopy(insights);
    const removed = view.status === "removed";
    const pinned = pinnedIds.includes(view.id);
    const created = justCreated === view.id;
    // O convite (ICM 90, #382, decisão 0019): logo depois de publicar e em
    // toda visita enquanto ninguém respondeu, o "Compartilhar" sobe para o
    // alto da página, como a ação principal, com a frase do convite. Com
    // alguma resposta ele fica onde sempre esteve, no fim. Com o perfil
    // desligado ninguém abre o link, então o convite não aparece. Enquanto a
    // contagem não chega (ou se ela falhou), só vale o "logo depois de publicar".
    const invite = showShareInvite({
      justCreated: created,
      removed,
      profileOff: Boolean(myProfile && !myProfile.enabled),
      // Sem saber do perfil (a leitura falhou), também só vale o "logo depois".
      answered: insightsRead && myProfile ? copy.people : null,
    });
    // As linhas novas dos insights. "Faltam N para M" não faz sentido numa
    // pesquisa que saiu do ar: ninguém mais responde.
    const facts = copy.facts.filter((fact) => !(removed && fact.id === "nextMilestone"));
    const ranking = copy.ranking.map((row, index) => `<li><span class="sp-rank-photo"><img data-photo="${escapeText(row.cardId)}" alt=""></span><span class="sp-rank-text"><small>${index + 1}º lugar</small><span class="sp-rank-score"><b>${pointsText(row.points)}</b>${row.superLikes > 0 ? `<span class="sp-rank-super">${superLikesText(row.superLikes)}</span>` : ""}</span></span></li>`).join("");
    const pinButton = myProfile?.enabled ? `<button class="sp-btn" type="button" data-social="pin-created" aria-pressed="${pinned}">${pinned ? "Desafixar do perfil" : "Fixar no perfil"}</button>` : "";
    const endButtons = `${pinButton}${invite ? "" : '<button class="sp-btn" type="button" data-social="share-created">Compartilhar</button>'}`;
    const actions = removed
      ? ""
      : confirmDelete
        ? `<div class="sp-confirm" role="group" aria-label="Apagar pesquisa"><p>Apagar de vez? As fotos saem do servidor e a pesquisa some do feed e do perfil.</p><div class="sp-actions"><button class="sp-btn sp-btn--danger" type="button" data-social="delete-confirm">Apagar</button><button class="sp-btn" type="button" data-social="delete-cancel">Cancelar</button></div></div>`
        : `${endButtons ? `<div class="sp-actions">${endButtons}</div>` : ""}
          <div class="sp-actions sp-actions--end"><button class="ps-link sp-danger-link" type="button" data-social="delete">Apagar pesquisa</button></div>`;
    paint({
      step: "Insights",
      mainClass: "sp-main--insights",
      focus,
      body: `<p class="ps-kicker">Sua pesquisa · ${formatCount(view.photoCount)} fotos</p><h1 class="ps-title" id="ps-title" tabindex="-1">${escapeText(view.title)}</h1>
        ${created ? '<p class="ps-done-note" role="status">Pesquisa publicada. Ela aparece no seu perfil e no feed de quem segue você.</p>' : ""}
        ${invite ? '<div class="sp-invite"><p class="sp-invite-text" id="sp-invite-text">Mande para quem você quer que responda.</p><div class="sp-actions"><button class="sp-btn sp-btn--primary" type="button" data-social="share-created" aria-describedby="sp-invite-text">Compartilhar</button></div></div>' : ""}
        ${removed ? '<p class="sp-callout"><b>A equipe tirou esta pesquisa do ar.</b> Só você ainda a vê.</p>' : ""}
        ${myProfile && !myProfile.enabled && !removed ? '<p class="sp-callout"><b>Seu perfil está desligado.</b> Ninguém vê esta pesquisa até você ligar o perfil. <a href="./meu-perfil.html">Ligar o perfil</a></p>' : ""}
        ${noticeMarkup()}
        ${removed ? "" : `<div class="sp-actions"><a class="sp-btn${invite ? "" : " sp-btn--primary"}" id="sp-answer" href="${socialHref.answerCreated(view.id)}" aria-describedby="sp-answer-note">Responder</a></div><p class="sp-note" id="sp-answer-note">Você também pode responder. Sua resposta não entra nos insights.</p>`}
        <h2 class="sp-section">Insights</h2>
        ${insights === null ? '<p class="sp-empty">Carregando…</p>' : `<div class="sp-insights"><span class="sp-stat"><b>${formatCount(copy.people)}</b><small>${copy.people === 1 ? "pessoa respondeu" : "pessoas responderam"}</small></span><span class="sp-stat"><b>${formatCount(copy.rounds)}</b><small>${copy.rounds === 1 ? "rodada" : "rodadas"}</small></span></div>
          ${facts.length ? `<ul class="sp-facts">${facts.map((fact) => `<li data-fact="${escapeText(fact.id)}">${escapeText(fact.text)}</li>`).join("")}</ul>` : ""}
          ${copy.notice ? `<p class="sp-callout sp-callout--quiet" id="sp-insights-wait">${escapeText(copy.notice)}</p>` : `<p class="sp-note">${escapeText(copy.rankedNote)}</p><ol class="sp-rank">${ranking}</ol>`}`}
        <h2 class="sp-section">Fotos</h2>
        <div class="sp-grid sp-grid--photos">${view.photoIds.map((photoId) => `<span class="sp-tile"><img data-photo="${escapeText(photoId)}" alt=""></span>`).join("")}</div>
        ${actions}`,
    });
  }

  async function pinCreated() {
    if (busy || !mine) return;
    const pinned = pinnedIds.includes(mine.id);
    busy = true;
    const mineRun = run;
    try {
      const result = pinned ? await unpinSurvey(key(), mine.id) : await pinSurvey(key(), mine.id);
      if (mineRun !== run) return;
      pinnedIds = Array.isArray(result?.pinned) ? result.pinned : pinnedIds;
      notice = "";
    } catch (error) {
      if (mineRun !== run) return;
      notice = socialRefusal(error);
    }
    busy = false;
    renderInsights();
    root.querySelector('[data-social="pin-created"]')?.focus({ preventScroll: true });
  }

  async function deleteMine() {
    if (busy || !mine) return;
    busy = true;
    const mineRun = run;
    try {
      await deleteCreatedSurvey(key(), mine.id);
    } catch (error) {
      if (mineRun !== run) return;
      busy = false;
      confirmDelete = false;
      notice = socialRefusal(error);
      renderInsights();
      return;
    }
    if (mineRun !== run) return;
    busy = false;
    host.navigate("?v=perfil");
  }

  async function shareCreated(id, titleText) {
    const link = `https://polimatch.com.br/?c=${encodeURIComponent(id)}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "PoliMatch", text: titleText, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setNotice("Link da pesquisa copiado.");
    } catch (error) {
      if (error?.name === "AbortError") return;
      setNotice(`O endereço é ${link}`);
    }
  }

  // --- Denúncia (escolha 5) -------------------------------------------------

  let reportDialog = null;
  let reportId = "";

  function openReport(id) {
    reportId = id;
    if (!reportDialog) {
      reportDialog = document.createElement("dialog");
      reportDialog.className = "sp-sheet";
      reportDialog.setAttribute("aria-label", "Denunciar pesquisa");
      reportDialog.tabIndex = -1;
      document.body.append(reportDialog);
      reportDialog.addEventListener("click", (event) => {
        const button = event.target.closest("[data-report]");
        if (!button) {
          if (event.target === reportDialog) closeReport();
          return;
        }
        if (button.dataset.report === "close") closeReport();
        else sendReport(button.dataset.report);
      });
    }
    reportDialog.innerHTML = `<h2>Denunciar pesquisa</h2><p>Por que esta pesquisa não deveria estar aqui? A equipe olha e tira do ar se for o caso. Quem criou não sabe quem denunciou.</p><div class="sp-sheet-list">${REPORT_REASONS.map((reason) => `<button type="button" data-report="${reason}">${escapeText(REPORT_REASON_LABELS[reason])}</button>`).join("")}</div><p class="ps-notice" id="sp-report-notice" role="alert" hidden></p><button class="sp-btn" type="button" data-report="close">Cancelar</button>`;
    if (typeof reportDialog.showModal === "function") reportDialog.showModal();
    else reportDialog.setAttribute("open", "");
    reportDialog.focus({ preventScroll: true });
  }

  async function sendReport(reason) {
    if (!reportId || !REPORT_REASONS.includes(reason)) return;
    const buttons = [...reportDialog.querySelectorAll("[data-report]")];
    for (const button of buttons) button.disabled = true;
    try {
      await reportCreatedSurvey(key(), reportId, reason);
      reportDialog.innerHTML = '<h2>Denúncia enviada</h2><p role="status">Obrigado. A equipe vai olhar esta pesquisa.</p><button class="sp-btn" type="button" data-report="close">Fechar</button>';
      reportDialog.querySelector("button")?.focus({ preventScroll: true });
    } catch (error) {
      for (const button of buttons) button.disabled = false;
      const target = reportDialog.querySelector("#sp-report-notice");
      target.textContent = socialRefusal(error);
      target.hidden = false;
    }
  }

  function closeReport() {
    if (!reportDialog?.hasAttribute("open")) return;
    if (typeof reportDialog.close === "function") reportDialog.close();
    else reportDialog.removeAttribute("open");
    reportDialog.innerHTML = "";
  }

  // --- Feed (escolha 7) -----------------------------------------------------

  /** Lê a primeira página do feed social. Uma falha deixa o feed só com as pesquisas do site. */
  // Cada leitura do feed tem o seu número: "Ver mais" só junta a página 2 à
  // página 1 da mesma leitura.
  let feedLoad = 0;
  // A leitura que está a caminho, e de qual conta. Quem precisa do feed e
  // chega no meio dela (a faixa "A seguir" do duelo, ICM 87, #375) espera por
  // ela em vez de pedir outra, que descartaria a primeira.
  let feedReading = null;
  function loadHomeFeed(session) {
    const reading = { session, promise: readHomeFeed(session) };
    feedReading = reading;
    reading.promise.then(() => {
      if (feedReading === reading) feedReading = null;
    });
    return reading.promise;
  }

  /** A leitura em si. Nunca falha: a que foi passada por outra, mais nova, não muda o feed. */
  async function readHomeFeed(session) {
    const load = ++feedLoad;
    // Releitura da mesma conta: o que já estava fica na tela até a nova chegar,
    // e fica também se ela falhar.
    if (feed.key !== session) feed = { items: [], nextCursor: null, loaded: false, key: session, load };
    try {
      const data = await loadFeed(session);
      if (load !== feedLoad) return;
      feed = { items: Array.isArray(data?.items) ? data.items : [], nextCursor: data?.nextCursor || null, loaded: true, key: session, load };
    } catch {
      if (load !== feedLoad) return;
      if (!feed.loaded || feed.key !== session) feed = { items: [], nextCursor: null, loaded: false, key: session, load };
    }
  }

  function postsMarkup(items) {
    const now = new Date();
    return items.map((item) => {
      if (item.kind === "sponsored") return feedPostMarkup(item, { now, fan: host.fan(item.survey?.surveyId) });
      if (item.kind === "following" || item.kind === "suggested") return feedPostMarkup(item, { now });
      return "";
    }).join("");
  }

  /** As partes sociais do feed, para a página pôr as pesquisas do site no meio. */
  function feedParts() {
    const layout = feedLayout(feed.items);
    const more = feed.nextCursor ? `<div class="sp-more"><button class="ps-link" type="button" data-social="feed-more"${feedBusy ? " disabled" : ""}>${feedBusy ? "Carregando…" : "Ver mais"}</button></div>` : "";
    return {
      head: layout.head.length ? `<div class="sp-posts">${postsMarkup(layout.head)}</div>` : "",
      caughtUp: layout.caughtUp ? caughtUpMarkup() : "",
      tail: layout.tail.length || more ? `${layout.tail.length ? `<p class="sp-label sp-feed-label">Sugestões</p><div class="sp-posts">${postsMarkup(layout.tail)}</div>` : ""}${more}` : "",
      hasPosts: layout.head.length + layout.tail.length > 0,
    };
  }

  async function moreFeed() {
    if (feedBusy || !feed.nextCursor) return;
    feedBusy = true;
    const session = feed.key;
    const load = feed.load;
    host.rerenderFeed();
    try {
      const data = await loadFeed(session, feed.nextCursor);
      if (feed.key === session && feed.load === load) {
        feed = { ...feed, items: [...feed.items, ...(Array.isArray(data?.items) ? data.items : [])], nextCursor: data?.nextCursor || null };
      }
    } catch {
      // Fica o que já estava; o botão continua para tentar de novo.
    }
    feedBusy = false;
    host.rerenderFeed();
  }

  // --- Toques e campos ------------------------------------------------------

  /** Trata um toque com `data-social`. Devolve verdadeiro quando tratou. */
  function handleClick(event) {
    const element = event.target.closest("[data-social]");
    if (!element) return false;
    const action = element.dataset.social;
    const handle = element.dataset.handle || "";
    if (action === "follow" || action === "unfollow") toggleFollow(handle, action);
    else if (action === "tab") {
      profileTab = element.dataset.tab === "criadas" ? "criadas" : "pesquisas";
      renderProfile();
      root.querySelector(`[data-social="tab"][data-tab="${profileTab}"]`)?.focus({ preventScroll: true });
    } else if (action === "pin-mode") {
      pinMode = !pinMode;
      notice = "";
      renderProfile();
      root.querySelector('[data-social="pin-mode"]')?.focus({ preventScroll: true });
    } else if (action === "pin-toggle") togglePin(element.dataset.id);
    else if (action === "share-profile") shareProfile();
    else if (action === "reload") {
      if (screen === "profile" || !screen) openProfile(profileHandle);
    } else if (action === "pick-remove") removePick(element.dataset.pick);
    else if (action === "accept" || action === "decline") answer(handle, action === "accept");
    else if (action === "activity-more") moreActivity();
    else if (action === "feed-more") moreFeed();
    else if (action === "pin-created") pinCreated();
    else if (action === "share-created" && mine) shareCreated(mine.id, mine.title);
    else if (action === "share-survey") shareCreated(element.dataset.id, element.dataset.title || "");
    else if (action === "delete") {
      confirmDelete = true;
      renderInsights();
      root.querySelector('[data-social="delete-cancel"]')?.focus({ preventScroll: true });
    } else if (action === "delete-cancel") {
      confirmDelete = false;
      renderInsights();
      root.querySelector('[data-social="delete"]')?.focus({ preventScroll: true });
    } else if (action === "delete-confirm") deleteMine();
    else if (action === "report") openReport(element.dataset.id);
    else return false;
    return true;
  }

  root.addEventListener("input", (event) => {
    if (event.target.id === "sp-search" && screen === "search") searchInput(event.target.value);
    else if (event.target.id === "sp-title" && screen === "create") {
      title = event.target.value;
      const counter = root.querySelector("#sp-title-count");
      if (counter) counter.textContent = `${[...title].length}/${CREATED_SURVEY_TITLE_MAX}`;
      if (notice) setNotice("");
    }
  });

  root.addEventListener("change", (event) => {
    if (event.target.id !== "sp-files" || screen !== "create" || busy) return;
    addFiles(event.target.files);
    // Limpa o campo para a mesma foto poder entrar de novo depois de tirada.
    event.target.value = "";
  });

  root.addEventListener("submit", (event) => {
    if (event.target.id === "sp-search-form") {
      event.preventDefault();
      root.querySelector("#sp-search")?.blur();
    } else if (event.target.id === "sp-create") {
      event.preventDefault();
      publish();
    }
  });

  return {
    open,
    leave,
    ownerKey,
    openCreated,
    photoUrl,
    hydrate: (container) => photos.hydrate(container),
    releasePhotos: () => photos.releaseAll(),
    loadHomeFeed,
    feedParts,
    feedKey: () => feed.key,
    // O feed desta conta, se já foi lido nesta visita: a faixa "A seguir" do
    // duelo (ICM 87, #375) parte dele, sem pedir de novo ao servidor.
    homeFeed: (session) => (feed.loaded && feed.key === session ? { loaded: true, items: feed.items } : { loaded: false, items: [] }),
    // A leitura do feed desta conta que está a caminho (uma promessa que nunca
    // falha), ou null sem leitura nenhuma em andamento.
    homeFeedPending: (session) => (feedReading && feedReading.session === session ? feedReading.promise : null),
    handleClick,
    openReport,
    get screen() { return screen; },
  };
}
