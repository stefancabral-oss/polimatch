import { photoSurveyStatus } from "../../shared/photo-survey.js";

// Votação misturada (pedido do Stefan em 02/12/2026, decisão 0009, nota de
// 02/12): depois de cada rodada registrada, a próxima pode vir de outra
// pesquisa aberta. Desde o ICM 83 (#367, decisão 0012) ela vem desligada: no
// teste de 04/12/2026 a pessoa quis seguir no mesmo tema, e trocar de
// pesquisa passou a ser um botão na tela do duelo. A pessoa liga em "Meu
// perfil". A escolha fica neste aparelho.
export const MIX_KEY = "polimatch:votacao-misturada";

/** Desligada, a menos que a pessoa tenha ligado ("1"). */
// O acesso a `localStorage` fica dentro do try: com o armazenamento
// bloqueado, só ler a propriedade já lança erro.
const deviceStorage = () => globalThis.localStorage;

export function mixEnabled(storage) {
  try {
    return (storage ?? deviceStorage())?.getItem(MIX_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMixEnabled(on, storage) {
  try {
    (storage ?? deviceStorage())?.setItem(MIX_KEY, on ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}

/**
 * A fila de pesquisas para a próxima rodada: as outras abertas, na ordem do
 * catálogo a partir da que vem depois da atual, e a atual por último. Assim a
 * próxima rodada é de outra pesquisa sempre que alguma tiver rodada, e a
 * atual fica como reserva. Pesquisa fora da janela não entra.
 */
export function mixQueue(currentId, surveys, now = new Date()) {
  const open = surveys.filter((survey) => survey.id !== currentId && photoSurveyStatus(survey, now) === "open");
  const at = surveys.findIndex((survey) => survey.id === currentId);
  const after = open.filter((survey) => surveys.indexOf(survey) > at);
  const before = open.filter((survey) => surveys.indexOf(survey) < at);
  return [...after, ...before].map((survey) => survey.id).concat(currentId);
}
