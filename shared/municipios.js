import DATA from "./municipios-data.json" with { type: "json" };
import { municipiosIndex } from "./municipios-index.js";

// Municípios por estado (ICM 88, #377), sobre a lista do IBGE que está em
// shared/municipios-data.json. O servidor e os testes importam este módulo.
// O aplicativo não: ele baixa o arquivo de dados à parte, só quando o
// formulário precisa da lista, e monta as mesmas duas perguntas com
// shared/municipios-index.js. Assim a lista não entra no pacote principal.

export const MUNICIPIOS_SOURCE = DATA.source;
export const MUNICIPIOS_READ_AT = DATA.readAt;

/**
 * `citiesOfState(state)`: as cidades do estado, `{ code, name }`, em ordem
 * alfabética; estado desconhecido, lista vazia.
 * `isCityOfState(state, code)`: o código é de um município desse estado; só
 * vale número inteiro.
 */
export const { citiesOfState, isCityOfState } = municipiosIndex(DATA);
