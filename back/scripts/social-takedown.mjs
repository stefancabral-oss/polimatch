import { createTopicStore } from "../src/topic-store.js";

// Para a equipe (ICM 80, #358, escolha 5 da decisão 0010): listar as
// pesquisas criadas denunciadas e tirar uma do ar. Sem rota na API.
//
//   node back/scripts/social-takedown.mjs list
//   node back/scripts/social-takedown.mjs remove <id da pesquisa>
//
// Usa DATABASE_URL. Não cria nem apaga tabelas: o boot do store só aplica as
// migrações aditivas, como o servidor faz.
const [command, surveyId] = process.argv.slice(2);
if (!["list", "remove"].includes(command) || (command === "remove" && !surveyId)) {
  console.error("uso: social-takedown.mjs list | remove <id>");
  process.exit(2);
}

const store = createTopicStore(process.env.DATABASE_URL);
try {
  await store.init();
  if (command === "list") {
    for (const entry of await store.reportedSurveys()) {
      console.log(`${entry.id}\t${entry.reports} denúncia(s)\túltima ${entry.lastReport}\t${entry.title}`);
    }
  } else {
    const result = await store.takeDownSurvey(surveyId);
    console.log(`${result.id} tirada do ar`);
  }
} finally {
  await store.close();
}
