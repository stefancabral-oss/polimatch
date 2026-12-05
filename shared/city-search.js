// Busca de cidade pelo nome (ICM 88, #377). Funções puras, sem a lista de
// municípios: quem chama entrega a lista do estado. Servem ao campo de cidade
// do cadastro e ao roteiro que gera shared/municipios-data.json.

/** Quantas sugestões o campo de cidade mostra de cada vez. */
export const CITY_SUGGESTIONS_MAX = 8;

/**
 * O nome como a busca o compara: sem acento, em minúsculas, sem apóstrofo, com
 * hífen valendo espaço e um espaço só entre as palavras. "São João d'Aliança"
 * vira "sao joao dalianca"; "Ji-Paraná" vira "ji parana".
 */
export function cityKey(text) {
  if (typeof text !== "string") return "";
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // Apóstrofo reto, curvo, crase e acento solto: saem.
    .replace(/['’`´]/g, "")
    // Hífen e travessões: valem espaço.
    .replace(/[-‐-―]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * O que a pessoa digitou, como a busca o compara. É a chave de sempre, com um
 * acerto: um "d" sozinho antes de outra palavra junta-se a ela. Assim
 * "olho d agua" acha "Olho d'Água", como "olho dagua" e "olho d'agua" já
 * achavam. Nenhum nome de município tem a palavra "d" sozinha: só muda o
 * resultado de um texto que antes não achava nada.
 */
function typedKey(text) {
  return cityKey(text).replace(/(^| )d (?=\S)/g, "$1d");
}

/** Onde o trecho digitado começa uma palavra do nome: 0 no começo do nome, -1 se não começa nenhuma. */
function wordStart(key, typed) {
  for (let at = key.indexOf(typed); at !== -1; at = key.indexOf(typed, at + 1)) {
    if (at === 0 || key[at - 1] === " ") return at;
  }
  return -1;
}

/**
 * As cidades da lista cujo nome tem uma palavra que começa com o que foi
 * digitado, sem olhar acento nem maiúscula. Primeiro as que começam pelo
 * trecho, depois as que o têm no começo de outra palavra; em cada grupo, na
 * ordem da lista. No máximo `limit`. Sem nada digitado, a lista inteira só
 * volta se couber no limite (é o caso de um estado com uma cidade só).
 */
export function searchCities(cities, typed, limit = CITY_SUGGESTIONS_MAX) {
  if (!Array.isArray(cities) || !Number.isInteger(limit) || limit < 1) return [];
  const wanted = typedKey(typed);
  if (!wanted) return cities.length <= limit ? [...cities] : [];
  const first = [];
  const later = [];
  for (const city of cities) {
    const at = wordStart(cityKey(city?.name), wanted);
    if (at === 0) first.push(city);
    else if (at > 0 && later.length < limit) later.push(city);
    if (first.length >= limit) break;
  }
  return [...first, ...later].slice(0, limit);
}

/** A cidade da lista com exatamente esse nome, sem olhar acento nem maiúscula; `null` se não há. */
export function cityByName(cities, typed) {
  const wanted = typedKey(typed);
  if (!wanted || !Array.isArray(cities)) return null;
  return cities.find((city) => cityKey(city?.name) === wanted) || null;
}
