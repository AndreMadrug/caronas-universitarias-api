// Front-end das Caronas Universitárias.
// Cada botão da tela chama uma rota da NOSSA API com fetch().
// O token JWT do login vai no cabeçalho "Authorization: Bearer <token>".

const $ = (seletor) => document.querySelector(seletor);
const $$ = (seletor) => document.querySelectorAll(seletor);

// ---------- estado da sessão (fica guardado só nesta aba do navegador) ----------
const sessao = {
  get token() { return sessionStorage.getItem("token"); },
  get refreshToken() { return sessionStorage.getItem("refreshToken"); },
  get usuario() { return JSON.parse(sessionStorage.getItem("usuario") || "null"); },
  salvar({ token, refreshToken, usuario }) {
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("refreshToken", refreshToken);
    if (usuario) sessionStorage.setItem("usuario", JSON.stringify(usuario));
  },
  limpar() { sessionStorage.clear(); },
};

// Evita que um texto vindo do banco vire HTML na página (proteção contra XSS)
const esc = (texto) =>
  String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- avisos e painel da API ----------
let timerAviso;
function avisar(texto, erro = false) {
  const el = $("#aviso");
  el.textContent = texto;
  el.className = erro ? "aviso erro" : "aviso";
  el.hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => (el.hidden = true), 4000);
}

function registrarNoPainel(metodo, rota, codigo, mensagem) {
  const item = document.createElement("li");
  const classe = codigo >= 500 ? "c5" : codigo >= 400 ? "c4" : "c2";
  item.innerHTML =
    `<span class="metodo ${metodo}">${metodo}</span>` +
    `<span class="rota-log" title="${esc(rota)}">${esc(rota)}</span>` +
    `<span class="codigo ${classe}">${codigo}</span>` +
    (mensagem ? `<span class="msg">${esc(mensagem)}</span>` : "");
  $("#log-api").prepend(item);
}

// ---------- função central que conversa com a API ----------
async function api(metodo, rota, corpo, jaTentouRenovar = false) {
  const cabecalhos = { "Content-Type": "application/json" };
  if (sessao.token) cabecalhos.Authorization = `Bearer ${sessao.token}`;

  const resposta = await fetch(rota, {
    method: metodo,
    headers: cabecalhos,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });

  const json = resposta.status === 204 ? null : await resposta.json().catch(() => null);
  const deuErro = !resposta.ok;
  registrarNoPainel(metodo, rota, resposta.status, deuErro ? json?.message : "");

  // Token de 15 min venceu? Usa o refresh token (com rotação) e tenta de novo uma vez
  if (resposta.status === 401 && sessao.refreshToken && !jaTentouRenovar && rota !== "/session/refresh") {
    const renovou = await renovarSessao();
    if (renovou) return api(metodo, rota, corpo, true);
  }

  if (deuErro) {
    const erro = new Error(json?.message || `Erro ${resposta.status}`);
    erro.status = resposta.status;
    throw erro;
  }
  return json?.data ?? json;
}

async function renovarSessao() {
  try {
    const dados = await api("POST", "/session/refresh", { refreshToken: sessao.refreshToken }, true);
    sessao.salvar({ ...dados, usuario: sessao.usuario });
    return true;
  } catch {
    sessao.limpar();
    mostrarTela();
    return false;
  }
}

// Mostra a mensagem de erro da API num aviso vermelho
// (com o detalhe da carona aberto, a mensagem também aparece dentro dele)
const tratarErro = (erro) => {
  const texto = `${erro.status ?? ""} · ${erro.message}`;
  avisar(texto, true);
  const slot = $("#erro-modal");
  if (slot && $("#detalhe-carona").open) {
    slot.textContent = texto;
    slot.hidden = false;
  }
};

// ---------- formatação ----------
const formatarData = (iso) =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const formatarValor = (v) => (Number(v) > 0 ? Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "Grátis");
const estrelas = (n) => "★".repeat(n) + "☆".repeat(5 - n);
const dadosDoForm = (form) => Object.fromEntries(new FormData(form).entries());

// ---------- telas ----------
function mostrarTela() {
  const usuario = sessao.usuario;
  const logado = Boolean(sessao.token && usuario);
  $("#tela-entrada").hidden = logado;
  $("#tela-app").hidden = !logado;
  $("#usuario-logado").hidden = !logado;
  if (logado) {
    $("#nome-usuario").textContent = usuario.nome;
    $("#papel-usuario").textContent = usuario.role;
    carregarCaronas();
  }
}

function trocarAba(nome) {
  $$("[data-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === nome));
  $$("[data-painel]").forEach((p) => (p.hidden = p.dataset.painel !== nome));
  if (nome === "caronas") carregarCaronas();
  if (nome === "veiculos") carregarVeiculos();
  if (nome === "oferecer") carregarSelectVeiculos();
}

// ---------- login, cadastro e logout ----------
async function entrar(email, senha) {
  try {
    const dados = await api("POST", "/session", { email, senha });
    sessao.salvar(dados);
    avisar(`Bem-vinda(o), ${dados.usuario.nome}!`);
    mostrarTela();
  } catch (erro) {
    tratarErro(erro);
  }
}

$("#form-login").addEventListener("submit", (e) => {
  e.preventDefault();
  const { email, senha } = dadosDoForm(e.target);
  entrar(email, senha);
});

$$("[data-demo]").forEach((botao) =>
  botao.addEventListener("click", () => {
    const [email, senha] = botao.dataset.demo.split("|");
    entrar(email, senha);
  }),
);

$("#form-cadastro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const dados = dadosDoForm(e.target);
  if (!dados.curso) delete dados.curso;
  try {
    await api("POST", "/usuarios", dados);
    avisar("Conta criada! Entrando…");
    await entrar(dados.email, dados.senha);
  } catch (erro) {
    tratarErro(erro);
  }
});

$$("[data-aba-entrada]").forEach((botao) =>
  botao.addEventListener("click", () => {
    $$("[data-aba-entrada]").forEach((b) => b.classList.toggle("ativa", b === botao));
    $("#form-login").hidden = botao.dataset.abaEntrada !== "login";
    $("#form-cadastro").hidden = botao.dataset.abaEntrada !== "cadastro";
  }),
);

$("#botao-sair").addEventListener("click", async () => {
  try {
    await api("DELETE", "/session", { refreshToken: sessao.refreshToken }); // logout: apaga o refresh token no banco
  } catch { /* mesmo com erro, sai do front */ }
  sessao.limpar();
  avisar("Você saiu.");
  mostrarTela();
});

$$("[data-aba]").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
$("#limpar-log").addEventListener("click", () => ($("#log-api").innerHTML = ""));

// ---------- caronas ----------
async function carregarCaronas(filtros = {}) {
  const params = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
  const rota = params.toString() ? `/caronas?${params}` : "/caronas";
  try {
    const caronas = await api("GET", rota);
    const lista = $("#lista-caronas");
    if (!caronas.length) {
      lista.innerHTML = `<p class="vazio">Nenhuma carona encontrada.</p>`;
      return;
    }
    lista.innerHTML = caronas
      .map(
        (c) => `
        <article class="cartao carona" data-id="${c.id}">
          <div class="rota">${esc(c.origem)}<span>→</span>${esc(c.destino)}</div>
          <div class="meta">
            <span class="etiqueta">🗓 ${formatarData(c.dataHora)}</span>
            <span class="etiqueta">👥 ${c.vagas} vaga(s)</span>
          </div>
          <div class="meta">Motorista: <strong>${esc(c.motorista?.nome)}</strong> · ${esc(c.veiculo?.modelo)}</div>
          <div class="preco">${formatarValor(c.valor)}</div>
        </article>`,
      )
      .join("");
    $$(".carona").forEach((card) => card.addEventListener("click", () => abrirCarona(card.dataset.id)));
  } catch (erro) {
    tratarErro(erro);
  }
}

$("#form-filtro").addEventListener("submit", (e) => {
  e.preventDefault();
  carregarCaronas(dadosDoForm(e.target));
});
$("#limpar-filtro").addEventListener("click", () => {
  $("#form-filtro").reset();
  carregarCaronas();
});

// Detalhe: busca a carona + as URLs compostas /reservas e /avaliacoes
async function abrirCarona(id) {
  try {
    const [carona, reservas, avaliacoes] = await Promise.all([
      api("GET", `/caronas/${id}`),
      api("GET", `/caronas/${id}/reservas`),
      api("GET", `/caronas/${id}/avaliacoes`),
    ]);
    const eu = sessao.usuario;
    const souMotorista = carona.motoristaId === eu.id;

    $("#conteudo-detalhe").innerHTML = `
      <div class="modal-corpo">
        <div class="modal-topo">
          <div>
            <div class="rota">${esc(carona.origem)}<span>→</span>${esc(carona.destino)}</div>
            <div class="meta">
              <span class="etiqueta">🗓 ${formatarData(carona.dataHora)}</span>
              <span class="etiqueta">👥 ${carona.vagas} vaga(s)</span>
              <span class="etiqueta">${formatarValor(carona.valor)}</span>
            </div>
            <p class="dica">Motorista: ${esc(carona.motorista?.nome)} · ${esc(carona.veiculo?.modelo)} ${esc(carona.veiculo?.cor)} (${esc(carona.veiculo?.placa)})</p>
            ${carona.observacao ? `<p class="dica">📍 ${esc(carona.observacao)}</p>` : ""}
          </div>
          <button class="link" data-fechar>fechar</button>
        </div>

        <div class="acoes">
          ${souMotorista ? "" : `
            <label>Lugares <input id="lugares-reserva" type="number" min="1" value="1" style="width:80px" /></label>
            <button class="botao" data-reservar>Reservar</button>`}
          <button class="botao perigo pequeno" data-apagar-carona title="A API confere se você é o motorista (senão: 403)">Apagar carona</button>
        </div>

        <p id="erro-modal" class="erro-modal" hidden></p>

        <h3>Reservas <small class="dica">GET /caronas/:id/reservas</small></h3>
        ${reservas.length ? reservas.map((r) => `
          <div class="item">
            <span>${esc(r.passageiro?.nome)} · ${r.lugares} lugar(es)</span>
            <span>
              <span class="status ${r.status}">${r.status}</span>
              ${r.passageiroId === eu.id && r.status !== "cancelada"
                ? `<button class="link" data-cancelar="${r.id}">cancelar</button>` : ""}
            </span>
          </div>`).join("") : `<p class="dica">Nenhuma reserva visível para você.</p>`}

        <h3>Avaliações <small class="dica">GET /caronas/:id/avaliacoes</small></h3>
        ${avaliacoes.length ? avaliacoes.map((a) => `
          <div class="item">
            <span><span class="estrelas">${estrelas(a.nota)}</span> ${esc(a.comentario)}</span>
            <span class="dica">${esc(a.autor?.nome)}</span>
          </div>`).join("") : `<p class="dica">Sem avaliações ainda.</p>`}

        ${souMotorista ? "" : `
          <form id="form-avaliacao" class="formulario" style="margin-top:12px">
            <div class="linha">
              <label>Nota <select name="nota">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${estrelas(n)}</option>`).join("")}</select></label>
              <label>Comentário <input name="comentario" placeholder="Como foi a viagem?" /></label>
            </div>
            <button class="botao pequeno" type="submit">Enviar avaliação</button>
          </form>`}
      </div>`;

    const modal = $("#detalhe-carona");
    modal.querySelector("[data-fechar]").addEventListener("click", () => modal.close());

    modal.querySelector("[data-reservar]")?.addEventListener("click", async () => {
      try {
        await api("POST", `/caronas/${id}/reservas`, { lugares: Number($("#lugares-reserva").value) });
        avisar("Reserva criada!");
        abrirCarona(id);
      } catch (erro) { tratarErro(erro); }
    });

    modal.querySelectorAll("[data-cancelar]").forEach((b) =>
      b.addEventListener("click", async () => {
        try {
          await api("PUT", `/caronas/${id}/reservas/${b.dataset.cancelar}`, { status: "cancelada" });
          avisar("Reserva cancelada.");
          abrirCarona(id);
        } catch (erro) { tratarErro(erro); }
      }),
    );

    modal.querySelector("[data-apagar-carona]").addEventListener("click", async () => {
      if (!confirm("Apagar esta carona?")) return;
      try {
        await api("DELETE", `/caronas/${id}`);
        avisar("Carona apagada.");
        modal.close();
        carregarCaronas();
      } catch (erro) { tratarErro(erro); }
    });

    modal.querySelector("#form-avaliacao")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const dados = dadosDoForm(e.target);
      if (!dados.comentario) delete dados.comentario;
      try {
        await api("POST", `/caronas/${id}/avaliacoes`, { ...dados, nota: Number(dados.nota) });
        avisar("Avaliação enviada!");
        abrirCarona(id);
      } catch (erro) { tratarErro(erro); }
    });

    if (!modal.open) modal.showModal();
  } catch (erro) {
    tratarErro(erro);
  }
}

// ---------- veículos ----------
async function carregarVeiculos() {
  try {
    const veiculos = await api("GET", "/veiculos");
    $("#lista-veiculos").innerHTML = veiculos.length
      ? veiculos.map((v) => `
          <article class="cartao">
            <strong>${esc(v.modelo)}</strong>
            <div class="meta"><span class="etiqueta">${esc(v.placa)}</span><span class="etiqueta">${esc(v.cor || "—")}</span><span class="etiqueta">${v.lugares} lugares</span></div>
            <div class="acoes"><button class="botao perigo pequeno" data-apagar-veiculo="${v.id}">Remover</button></div>
          </article>`).join("")
      : `<p class="vazio">Você ainda não cadastrou veículos.</p>`;
    $$("[data-apagar-veiculo]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm("Remover este veículo?")) return;
        try {
          await api("DELETE", `/veiculos/${b.dataset.apagarVeiculo}`);
          avisar("Veículo removido.");
          carregarVeiculos();
        } catch (erro) { tratarErro(erro); }
      }),
    );
  } catch (erro) {
    tratarErro(erro);
  }
}

$("#form-veiculo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const dados = dadosDoForm(e.target);
  if (!dados.cor) delete dados.cor;
  try {
    await api("POST", "/veiculos", { ...dados, lugares: Number(dados.lugares) });
    avisar("Veículo cadastrado!");
    e.target.reset();
    carregarVeiculos();
  } catch (erro) {
    tratarErro(erro);
  }
});

async function carregarSelectVeiculos() {
  try {
    const veiculos = await api("GET", "/veiculos");
    $("#select-veiculo").innerHTML = veiculos.length
      ? veiculos.map((v) => `<option value="${v.id}">${esc(v.modelo)} · ${esc(v.placa)} (${v.lugares} lugares)</option>`).join("")
      : `<option value="">Cadastre um veículo primeiro</option>`;
  } catch (erro) {
    tratarErro(erro);
  }
}

$("#form-carona").addEventListener("submit", async (e) => {
  e.preventDefault();
  const dados = dadosDoForm(e.target);
  if (!dados.observacao) delete dados.observacao;
  try {
    await api("POST", "/caronas", {
      ...dados,
      dataHora: new Date(dados.dataHora).toISOString(),
      vagas: Number(dados.vagas),
      valor: Number(dados.valor || 0),
    });
    avisar("Carona publicada!");
    e.target.reset();
    trocarAba("caronas");
  } catch (erro) {
    tratarErro(erro);
  }
});

// ---------- início ----------
mostrarTela();
