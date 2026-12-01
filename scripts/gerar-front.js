// Gera src/front/arquivos.js a partir da pasta front/ (index.html, style.css, app.js).
// Por quê? Na Vercel, a API roda como função e só leva junto o código importado.
// Guardando o front como texto dentro de um módulo JS, ele vai junto no deploy.
// Rode sempre que mudar algo na pasta front/:  npm run front
import { readFileSync, writeFileSync } from "node:fs";

const ler = (nome) => readFileSync(new URL(`../front/${nome}`, import.meta.url), "utf8");

const conteudo = `// ARQUIVO GERADO por scripts/gerar-front.js — não edite à mão.
// Edite os arquivos da pasta front/ e rode: npm run front
export const html = ${JSON.stringify(ler("index.html"))};
export const css = ${JSON.stringify(ler("style.css"))};
export const js = ${JSON.stringify(ler("app.js"))};
`;

writeFileSync(new URL("../src/front/arquivos.js", import.meta.url), conteudo);
console.log("✅ src/front/arquivos.js gerado a partir da pasta front/");
