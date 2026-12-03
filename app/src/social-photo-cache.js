// As fotos das pesquisas criadas na tela (ICM 81, #360). A rota da foto pede
// a sessão no cabeçalho, então um `<img src>` direto não funciona: a foto é
// buscada com `fetch` e mostrada pelo endereço de um Blob
// (`URL.createObjectURL`). Os endereços são revogados ao sair da tela
// (`releaseAll`), para a memória do aparelho não crescer a cada visita.

const CONCURRENCY = 4;

/**
 * `fetchBlob(id)` busca os bytes de uma foto (com a sessão). `createUrl` e
 * `revokeUrl` têm o padrão do navegador e são trocados nos testes.
 */
export function createPhotoCache({
  fetchBlob,
  createUrl = (blob) => URL.createObjectURL(blob),
  revokeUrl = (url) => URL.revokeObjectURL(url),
} = {}) {
  const urls = new Map();
  const pending = new Map();
  const queue = [];
  let active = 0;
  // Cresce a cada `releaseAll`: o que chega de uma tela anterior é descartado.
  let generation = 0;

  function pump() {
    while (active < CONCURRENCY && queue.length) {
      const job = queue.shift();
      active += 1;
      job().finally(() => {
        active -= 1;
        pump();
      });
    }
  }

  /** O endereço do Blob da foto, buscando uma vez só por tela. */
  function url(id) {
    if (urls.has(id)) return Promise.resolve(urls.get(id));
    if (pending.has(id)) return pending.get(id);
    const mine = generation;
    const promise = new Promise((resolve, reject) => {
      queue.push(async () => {
        try {
          const blob = await fetchBlob(id);
          if (mine !== generation) {
            reject(new Error("tela trocada"));
            return;
          }
          const made = createUrl(blob);
          urls.set(id, made);
          resolve(made);
        } catch (error) {
          reject(error);
        } finally {
          if (pending.get(id) === promise) pending.delete(id);
        }
      });
      pump();
    });
    pending.set(id, promise);
    return promise;
  }

  /**
   * Põe o endereço em cada `<img data-photo>` sem `src` dentro de `container`.
   * Uma foto que falha fica marcada (`data-failed`), sem quebrar as outras.
   */
  function hydrate(container) {
    if (!container?.querySelectorAll) return Promise.resolve();
    const images = [...container.querySelectorAll("img[data-photo]:not([src])")];
    return Promise.all(images.map((image) => url(image.dataset.photo).then(
      (made) => {
        if (image.isConnected !== false) image.src = made;
      },
      () => {
        image.dataset.failed = "true";
      },
    )));
  }

  /** Revoga todos os endereços e esquece o que estava a caminho. */
  function releaseAll() {
    generation += 1;
    queue.length = 0;
    pending.clear();
    for (const made of urls.values()) revokeUrl(made);
    urls.clear();
  }

  return { url, hydrate, releaseAll, get size() { return urls.size; } };
}
