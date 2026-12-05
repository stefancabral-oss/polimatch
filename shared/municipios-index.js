// Monta as duas perguntas sobre municípios a partir do arquivo de dados
// (ICM 88, #377): as cidades de um estado e se um código é de um município
// daquele estado. Função pura, sem importar os dados: o servidor passa o
// arquivo que importou; o aplicativo, o que baixou com `fetch`.

const EMPTY = Object.freeze([]);
const validEntry = (entry) => Array.isArray(entry) && entry.length === 2
  && Number.isInteger(entry[0]) && typeof entry[1] === "string" && entry[1] !== "";

/**
 * Recebe o conteúdo de shared/municipios-data.json e devolve
 * `{ citiesOfState, isCityOfState }`. Um conteúdo em outro formato, ou com o
 * total diferente do que o arquivo declara, para aqui com erro: lista pela
 * metade não vira lista.
 */
export function municipiosIndex(data) {
  const states = data?.states;
  if (!states || typeof states !== "object" || Array.isArray(states)) throw new Error("lista de municípios em outro formato");
  const ufs = Object.keys(states);
  if (!ufs.length) throw new Error("lista de municípios vazia");
  let total = 0;
  for (const uf of ufs) {
    const list = states[uf];
    if (!Array.isArray(list) || !list.length || !list.every(validEntry)) throw new Error(`lista de municípios em outro formato: ${uf}`);
    total += list.length;
  }
  if (data.total !== total) throw new Error("lista de municípios incompleta");

  const known = (state) => typeof state === "string" && Object.hasOwn(states, state);
  // Montados no primeiro uso de cada estado e guardados: a lista não muda.
  const lists = new Map();
  const codes = new Map();

  /** As cidades do estado, `{ code, name }`, em ordem alfabética. Estado desconhecido: lista vazia. */
  function citiesOfState(state) {
    if (!known(state)) return EMPTY;
    if (!lists.has(state)) {
      lists.set(state, Object.freeze(states[state].map(([code, name]) => Object.freeze({ code, name }))));
    }
    return lists.get(state);
  }

  /** O código é de um município desse estado. Só vale número inteiro: texto com os mesmos dígitos, não. */
  function isCityOfState(state, code) {
    if (!known(state) || !Number.isInteger(code)) return false;
    if (!codes.has(state)) codes.set(state, new Set(states[state].map(([value]) => value)));
    return codes.get(state).has(code);
  }

  return Object.freeze({ citiesOfState, isCityOfState });
}
