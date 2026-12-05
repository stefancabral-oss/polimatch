// Gera shared/municipios-data.json a partir da lista de municípios do IBGE
// (ICM 88, #377). O arquivo gerado fica no repositório; o que foi baixado, não.
// Ele é JSON porque o aplicativo o baixa à parte, com `fetch`, só quando o
// formulário precisa da lista; o servidor o importa direto.
//
// Como rodar, da raiz do repositório:
//
//   curl -sS --compressed -o /tmp/municipios.json \
//     https://servicodados.ibge.gov.br/api/v1/localidades/municipios
//   node shared/scripts/build-municipios.mjs /tmp/municipios.json 2026-12-05
//
// O primeiro argumento é o arquivo baixado; o segundo, o dia da leitura
// (AAAA-MM-DD). Sem o arquivo, o roteiro baixa da fonte na hora; sem o dia,
// vale o de hoje. Nada aqui inventa município: lista com estado faltando, com
// código repetido ou fora do formato para o roteiro sem gravar nada.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STATES } from "../registration.js";
import { cityKey } from "../city-search.js";

export const SOURCE = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios";
const TARGET = fileURLToPath(new URL("../municipios-data.json", import.meta.url));

/** A sigla do estado de um município: o caminho antigo da resposta ou o novo. */
const stateOf = (item) => item?.microrregiao?.mesorregiao?.UF?.sigla
  || item?.["regiao-imediata"]?.["regiao-intermediaria"]?.UF?.sigla
  || "";

/** A lista crua do IBGE vira `{ UF: [[código, nome], …] }`, por nome, em cada estado. */
export function groupMunicipios(raw) {
  if (!Array.isArray(raw) || !raw.length) throw new Error("a lista do IBGE veio vazia ou em outro formato");
  const byState = new Map(STATES.map((uf) => [uf, []]));
  const codes = new Set();
  for (const item of raw) {
    const code = Number(item?.id);
    const name = typeof item?.nome === "string" ? item.nome.trim() : "";
    const state = stateOf(item);
    if (!Number.isInteger(code) || !/^[1-5]\d{6}$/.test(String(code))) throw new Error(`código fora do formato: ${item?.id}`);
    if (!name) throw new Error(`município sem nome: ${code}`);
    if (!byState.has(state)) throw new Error(`estado desconhecido em ${code}: ${state || "(vazio)"}`);
    if (codes.has(code)) throw new Error(`código repetido: ${code}`);
    codes.add(code);
    byState.get(state).push([code, name]);
  }
  const grouped = {};
  for (const uf of [...STATES].sort()) {
    const list = byState.get(uf);
    if (!list.length) throw new Error(`estado sem município: ${uf}`);
    // A ordem não depende do idioma da máquina: nome sem acento e em
    // minúsculas, e o código para desempatar.
    list.sort((left, right) => {
      const a = cityKey(left[1]);
      const b = cityKey(right[1]);
      return a < b ? -1 : a > b ? 1 : left[0] - right[0];
    });
    const names = new Set(list.map(([, name]) => cityKey(name)));
    if (names.size !== list.length) throw new Error(`dois municípios com o mesmo nome em ${uf}`);
    grouped[uf] = list;
  }
  return grouped;
}

/**
 * O texto do arquivo de dados: a fonte, o dia da leitura, o total e, por
 * estado, uma linha com os municípios (uma troca na lista muda uma linha só).
 */
export function dataText(grouped, readAt) {
  const total = Object.values(grouped).reduce((sum, list) => sum + list.length, 0);
  const lines = Object.entries(grouped).map(([uf, list]) => `    ${JSON.stringify(uf)}: ${JSON.stringify(list)}`);
  const about = "Municípios do IBGE por estado (ICM 88, #377): o código de 7 dígitos e o nome, por ordem de nome. Arquivo gerado por shared/scripts/build-municipios.mjs; não editar à mão.";
  return `{
  "about": ${JSON.stringify(about)},
  "source": ${JSON.stringify(SOURCE)},
  "readAt": ${JSON.stringify(readAt)},
  "total": ${total},
  "states": {
${lines.join(",\n")}
  }
}
`;
}

async function main() {
  const [file, day] = process.argv.slice(2);
  const readAt = day || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(readAt)) throw new Error("o dia da leitura deve vir como AAAA-MM-DD");
  let raw;
  if (file) raw = JSON.parse(readFileSync(file, "utf8"));
  else {
    const response = await fetch(SOURCE);
    if (!response.ok) throw new Error(`o IBGE respondeu ${response.status}`);
    raw = await response.json();
  }
  const grouped = groupMunicipios(raw);
  writeFileSync(TARGET, dataText(grouped, readAt));
  const total = Object.values(grouped).reduce((sum, list) => sum + list.length, 0);
  console.log(`${total} municípios em ${Object.keys(grouped).length} estados, lidos em ${readAt}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
