// Fotos da pesquisa criada (ICM 81, #360; decisão 0010, escolha 2): cada foto
// é reduzida no aparelho antes de subir, até caber em 2 MB. A redução sempre
// devolve JPEG: o servidor confere o tipo pelos bytes e aceita JPEG, PNG ou
// WebP. Sem redução que caiba, a foto não sobe e a tela diz qual foi.

import {
  CREATED_SURVEY_MAX_PHOTOS,
  CREATED_SURVEY_MIN_PHOTOS,
  CREATED_SURVEY_TITLE_MAX,
  SOCIAL_PHOTO_MAX_BYTES,
  normalizeTitle,
} from "../../shared/social.js";

// Do maior para o menor: a primeira tentativa que couber vale. O lado maior
// de 1600 px já enche a tela de um celular com folga.
export const REDUCE_STEPS = Object.freeze([
  Object.freeze({ maxSide: 1600, quality: 0.85 }),
  Object.freeze({ maxSide: 1600, quality: 0.72 }),
  Object.freeze({ maxSide: 1280, quality: 0.72 }),
  Object.freeze({ maxSide: 1024, quality: 0.7 }),
  Object.freeze({ maxSide: 800, quality: 0.65 }),
]);

/** O tamanho reduzido, sem aumentar nunca e sem chegar a zero. */
export function reducedDimensions(width, height, maxSide) {
  const w = Math.max(1, Math.round(Number(width) || 0));
  const h = Math.max(1, Math.round(Number(height) || 0));
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export class PhotoReduceError extends Error {
  constructor(message, code, options) {
    super(message, options);
    this.name = "PhotoReduceError";
    this.code = code;
  }
}

/**
 * Reduz uma foto. `decode(file)` devolve `{ width, height, source, close? }`;
 * `encode(source, size, quality)` devolve um Blob. Os dois têm o padrão do
 * navegador e são trocados nos testes. Devolve `{ blob, width, height }`.
 */
export async function reducePhoto(file, { maxBytes = SOCIAL_PHOTO_MAX_BYTES, decode = decodeInBrowser, encode = encodeInBrowser, steps = REDUCE_STEPS } = {}) {
  let image;
  try {
    image = await decode(file);
  } catch (error) {
    throw new PhotoReduceError("Este arquivo não abre como foto.", "decode", { cause: error });
  }
  try {
    for (const step of steps) {
      const size = reducedDimensions(image.width, image.height, step.maxSide);
      const blob = await encode(image.source, size, step.quality);
      if (blob && blob.size > 0 && blob.size <= maxBytes) return { blob, ...size };
    }
  } finally {
    image.close?.();
  }
  throw new PhotoReduceError("Esta foto ficou grande demais mesmo reduzida.", "too-large");
}

async function decodeInBrowser(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close?.() };
    } catch {
      // Alguns navegadores não abrem por aqui; a imagem comum abre.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight, source: image };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encodeInBrowser(source, { width, height }, quality) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  // Fundo branco: PNG transparente vira JPEG sem fundo preto.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      resolve(blob);
    }, "image/jpeg", quality);
  });
}

/**
 * O que falta para publicar. Devolve `null` quando dá, ou `{ field, text }`.
 * `photos` é quantas fotos estão escolhidas e prontas.
 */
export function createProblem({ title = "", photos = 0 } = {}) {
  const clean = normalizeTitle(title);
  if (!clean) return { field: "title", text: "Escreva a pergunta da pesquisa." };
  if ([...clean].length > CREATED_SURVEY_TITLE_MAX) return { field: "title", text: `A pergunta tem até ${CREATED_SURVEY_TITLE_MAX} caracteres.` };
  if (photos < CREATED_SURVEY_MIN_PHOTOS) return { field: "photos", text: `Escolha pelo menos ${CREATED_SURVEY_MIN_PHOTOS} fotos (faltam ${CREATED_SURVEY_MIN_PHOTOS - photos}).` };
  if (photos > CREATED_SURVEY_MAX_PHOTOS) return { field: "photos", text: `São até ${CREATED_SURVEY_MAX_PHOTOS} fotos por pesquisa.` };
  return null;
}

/** Quantas fotos da escolha cabem, sem passar de 20 no total. */
export const roomForPhotos = (current, picked) => Math.max(0, Math.min(picked, CREATED_SURVEY_MAX_PHOTOS - current));

/**
 * As fotos que entram no sorteio: o servidor usa o total arredondado para
 * baixo a múltiplo de 4. A tela avisa quando sobra foto fora de cada rodada.
 */
export function drawNote(photos) {
  if (photos < CREATED_SURVEY_MIN_PHOTOS) return "";
  const perRound = Math.floor(photos / 4) * 4;
  return perRound === photos
    ? `Cada rodada mostra as ${photos} fotos, 4 por tela.`
    : `Cada rodada mostra ${perRound} das ${photos} fotos, 4 por tela; as outras rodadas trazem as outras.`;
}
