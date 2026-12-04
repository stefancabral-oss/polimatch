// Endereços das telas sociais (ICM 81, #360, e ICM 79, #359; decisão 0010).
// Tudo vive na página da capa (`index.html`) e troca sem recarregar para quem
// entrou com Google, como o feed e as pesquisas desde a ICM 77:
//
// - `./`                 Início (o feed)
// - `./?p=<código>`      uma pesquisa do site
// - `./?c=<uuid>`        uma pesquisa criada por alguém (quem criou vê os insights)
// - `./?c=<uuid>&ver=responder`  quem criou responde a própria (ICM 84, #369)
// - `./?v=buscar`        Buscar
// - `./?v=criar`         Criar
// - `./?v=atividade`     Atividade
// - `./?v=perfil`        o próprio perfil
// - `./?u=<nome>`        o perfil de outra pessoa
//
// Só regras puras: nada aqui lê o armazenamento nem fala com a rede.

import { PHOTO_SURVEYS } from "../../shared/photo-survey.js";
import { isValidHandle, normalizeHandle } from "../../shared/profile.js";
import { isUuid } from "../../shared/social.js";
import { resultRequested, surveyIdFromSearch } from "./photo-survey-flow.js";

export const SOCIAL_VIEWS = Object.freeze(["buscar", "criar", "atividade", "perfil"]);

/** O id de pesquisa criada pedido no endereço (`?c=`), em minúsculas, ou "". */
export function createdIdFromSearch(search) {
  const value = String(new URLSearchParams(typeof search === "string" ? search : "").get("c") || "").toLowerCase();
  return isUuid(value) ? value : "";
}

/** `&ver=responder`: quem criou pede o duelo da própria pesquisa, e não os insights. */
export function answerRequested(search) {
  return new URLSearchParams(typeof search === "string" ? search : "").get("ver") === "responder";
}

/**
 * O que o endereço pede. `kind` é "home", "survey" (`id`, `result`),
 * "created" (`id`, e `answer` com `&ver=responder`), "view" (`view`: buscar,
 * criar, atividade, perfil) ou "user" (`handle`). Um pedido que não vale cai
 * na capa.
 */
export function routeFromSearch(search, surveys = PHOTO_SURVEYS) {
  const text = typeof search === "string" ? search : "";
  const params = new URLSearchParams(text);
  const survey = surveyIdFromSearch(text, surveys);
  if (survey) return { kind: "survey", id: survey, result: resultRequested(text) };
  const created = createdIdFromSearch(text);
  if (created) return { kind: "created", id: created, ...(answerRequested(text) ? { answer: true } : {}) };
  const view = params.get("v") || "";
  if (SOCIAL_VIEWS.includes(view)) return { kind: "view", view };
  const handle = normalizeHandle(params.get("u") || "");
  if (params.has("u") && isValidHandle(handle)) return { kind: "user", handle };
  return { kind: "home" };
}

/** O endereço (só a parte depois de `./`) de uma rota. A capa é "". */
export function searchFor(route) {
  if (!route || route.kind === "home") return "";
  if (route.kind === "survey") return `?p=${encodeURIComponent(route.id)}${route.result ? "&ver=resultado" : ""}`;
  if (route.kind === "created") return `?c=${encodeURIComponent(route.id)}${route.answer ? "&ver=responder" : ""}`;
  if (route.kind === "view") return `?v=${encodeURIComponent(route.view)}`;
  if (route.kind === "user") return `?u=${encodeURIComponent(route.handle)}`;
  return "";
}

/**
 * O destino de um link dentro da página (substitui o `inPageSearch` da ICM
 * 77): a parte de busca normalizada, `""` para a capa, ou `null` para o que
 * não é esta página (outra página do site, outro endereço).
 */
export function pageSearch(href, base, surveys = PHOTO_SURVEYS) {
  let url;
  let here;
  try {
    here = new URL(base);
    url = new URL(href, here);
  } catch {
    return null;
  }
  const page = (path) => path.replace(/index\.html$/, "");
  if (url.origin !== here.origin || page(url.pathname) !== page(here.pathname)) return null;
  return searchFor(routeFromSearch(url.search, surveys));
}

/** Os links das telas sociais, para a marcação. */
export const socialHref = Object.freeze({
  home: "./",
  search: "./?v=buscar",
  create: "./?v=criar",
  activity: "./?v=atividade",
  me: "./?v=perfil",
  user: (handle) => `./?u=${encodeURIComponent(normalizeHandle(handle))}`,
  created: (id) => `./?c=${encodeURIComponent(id)}`,
  answerCreated: (id) => `./?c=${encodeURIComponent(id)}&ver=responder`,
  survey: (id) => `./?p=${encodeURIComponent(id)}`,
});

/**
 * O botão do rodapé que a rota acende: "home", "search", "create",
 * "activity", "profile" ou "" (uma pesquisa, o perfil de outra pessoa).
 */
export function tabForRoute(route) {
  if (!route || route.kind === "home") return "home";
  if (route.kind !== "view") return "";
  return { buscar: "search", criar: "create", atividade: "activity", perfil: "profile" }[route.view] || "";
}
