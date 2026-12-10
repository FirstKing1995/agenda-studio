/* Agenda Studio — área de parceiras (influenciadoras que divulgam com link próprio). */
(() => {
  const raiz = $('#parceiras');
  const CH_TOKEN = CONEXAO.chave('parceira-token');
  const studio = () => ((lerLocal(CONEXAO.chave('vitrine')) || {}).studio || { nome: 'o studio' });
  const nomeStudio = () => studio().nome;
  const linkApp = () => CONEXAO.link('./');
  const marca = () => `<a class="parc-marca" href="${esc(linkApp())}" aria-label="${esc(nomeStudio())}">${Tema.marca(studio())}</a>`;
  if (studio().corFundo) Tema.aplicar(studio());
  // Atualiza nome, cores e logo do studio (a página pode ser a primeira aberta neste aparelho).
  API.chamar('vitrine').then((v) => {
    const antes = nomeStudio();
    gravarLocal(CONEXAO.chave('vitrine'), v);
    if (CONEXAO.motor) manifestoDoStudio(`${v.studio.nome} · Parceiras`, CONEXAO.link('parceiras.html'), v.studio.corFundo);
    Tema.aplicar(v.studio);
    document.title = `${v.studio.nome} | Área de parceiras`;
    if (antes !== v.studio.nome && $('.parc-tela') && !lerLocal(CH_TOKEN)) telaAcesso(new URLSearchParams(location.search).get('criar') !== null ? 'criar' : 'entrar');
  }).catch(() => null);

  function telaAcesso(aba = 'entrar') {
    raiz.innerHTML = `
      <div class="parc-tela">
        ${marca()}
        <p class="sobretitulo">Área de parceiras</p>
        <h1 class="titulo-secao">Divulgue e <em>acompanhe</em></h1>
        <p class="lead">Ganhe um link exclusivo do ${esc(nomeStudio())} e veja quantas clientes chegaram por você.</p>
        <div class="parc-abas" role="tablist">
          <button role="tab" aria-selected="${aba === 'entrar'}" data-aba="entrar">Entrar</button>
          <button role="tab" aria-selected="${aba === 'criar'}" data-aba="criar">Criar conta</button>
        </div>
        <section class="cartao moldura parc-cartao">
          ${aba === 'entrar' ? `
          <form id="form-parc" class="form-dados" novalidate>
            <label class="campo"><span>WhatsApp</span><input class="entrada" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(11) 99999-9999"></label>
            <label class="campo"><span>Senha</span><input class="entrada" name="senha" type="password" autocomplete="current-password"></label>
            <button class="btn btn-ouro btn-bloco" type="submit">${icone('cadeado')}Entrar</button>
            <p class="dica">Esqueceu a senha? Fale com o studio pelo WhatsApp.</p>
          </form>` : `
        ${botaoInstalar(`${nomeStudio()} · Parceiras`, 'Instalar a área de parceiras')}
          <form id="form-parc" class="form-dados" novalidate>
            <label class="campo"><span>Nome</span><input class="entrada" name="nome" autocomplete="name" maxlength="60" placeholder="Nome e sobrenome"></label>
            <label class="campo"><span>WhatsApp</span><input class="entrada" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(11) 99999-9999"></label>
            <label class="campo"><span>Instagram <small>opcional, sem @</small></span><input class="entrada" name="instagram" autocapitalize="none" maxlength="40" placeholder="seuperfil"></label>
            <label class="campo"><span>Senha <small>mínimo de 6 caracteres</small></span><input class="entrada" name="senha" type="password" autocomplete="new-password" minlength="6"></label>
            <button class="btn btn-ouro btn-bloco" type="submit">${icone('brilho')}Criar minha conta</button>
            <p class="dica">O seu link fica pronto na hora. O studio acompanha os resultados de todas as parceiras.</p>
          </form>`}
        </section>
        <a class="btn-texto" href="${esc(linkApp())}">Ir para o app de reservas</a>
      </div>`;
    entrarTela($('.parc-tela'), 0);

    $$('[data-aba]').forEach((b) => b.addEventListener('click', () => telaAcesso(b.dataset.aba)));
    const f = $('#form-parc');
    f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraFone(f.whatsapp.value); });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const whatsapp = soDigitos(f.whatsapp.value);
      if (!foneValido(whatsapp)) { toast('Informe o WhatsApp com DDD.', 'erro'); return; }
      if (aba === 'criar' && f.nome.value.trim().length < 2) { toast('Informe o seu nome.', 'erro'); return; }
      if (f.senha.value.length < (aba === 'criar' ? 6 : 1)) { toast(aba === 'criar' ? 'A senha precisa ter pelo menos 6 caracteres.' : 'Digite a sua senha.', 'erro'); return; }
      comCarga($('button[type=submit]', f), async () => {
        try {
          const r = aba === 'criar'
            ? await API.chamar('divCadastrar', { nome: f.nome.value, whatsapp, instagram: f.instagram.value, senha: f.senha.value })
            : await API.chamar('divEntrar', { whatsapp, senha: f.senha.value });
          gravarLocal(CH_TOKEN, r.token);
          if (aba === 'criar') toast('Conta criada. Este é o seu link.', 'ok');
          telaPainel(r.painel);
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  // ---------- painel da parceira: horários de parceria e divulgação ----------
  const PS = { dados: null, aba: 'agenda', servicos: null, servico: '', agenda: null, dia: '', hora: '' };
  const token = () => lerLocal(CH_TOKEN);

  function telaPainel(dados) {
    PS.dados = dados;
    raiz.innerHTML = `
      <div class="parc-tela parc-painel">
        <header class="parc-topo">
          <a class="parc-marca-mini" href="${esc(linkApp())}" aria-label="${esc(nomeStudio())}">${Tema.marca(studio())}</a>
          <div class="parc-topo-acoes">
            ${appInstalado() ? '' : `<button class="icone-btn" data-instalar="${esc(nomeStudio())}" aria-label="Instalar app">${icone('baixar')}</button>`}
            <button class="icone-btn" data-acao="atualizar" aria-label="Atualizar">${icone('atualizar')}</button>
            <button class="icone-btn" data-acao="sair" aria-label="Sair">${icone('sair')}</button>
          </div>
        </header>
        <div class="parc-abas" role="tablist">
          <button role="tab" aria-selected="${PS.aba === 'agenda'}" data-aba-parc="agenda">Meus horários</button>
          <button role="tab" aria-selected="${PS.aba === 'divulgar'}" data-aba-parc="divulgar">Divulgação</button>
        </div>
        <div class="painel-div" id="parc-corpo"></div>
        ${botaoInstalar(`${nomeStudio()} · Parceiras`, 'Instalar a área de parceiras no celular')}
      </div>`;
    entrarTela($('.parc-tela'), 0);
    pintarAba();
    $('[data-acao=sair]').addEventListener('click', async () => {
      if (!await confirmar({ titulo: 'Sair da área de parceiras?', ok: 'Sair', cancelar: 'Ficar' })) return;
      try { localStorage.removeItem(CH_TOKEN); } catch { /* sem armazenamento */ }
      telaAcesso('entrar');
    });
    $('[data-acao=atualizar]').addEventListener('click', (e) => comCarga(e.currentTarget, carregar));
    $$('[data-aba-parc]').forEach((b) => b.addEventListener('click', () => {
      PS.aba = b.dataset.abaParc;
      $$('[data-aba-parc]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      pintarAba();
    }));
  }

  function pintarAba() {
    const corpo = $('#parc-corpo');
    if (PS.aba === 'divulgar') {
      corpo.innerHTML = Divulgacao.html(PS.dados, nomeStudio());
      Divulgacao.ligar(corpo, PS.dados, nomeStudio());
    } else corpo.innerHTML = htmlAgenda();
    entrarTela(corpo, 0);
  }

  function htmlAgenda() {
    const hoje = isoLocal(), lista = (PS.dados.horarios || []);
    const proximos = lista.filter((r) => r.data >= hoje && r.status !== 'cancelado').sort((a, b) => (a.data + a.hora < b.data + b.hora ? -1 : 1));
    return `
      <section class="div-saudacao">
        <p class="sobretitulo">Parceria</p>
        <h2 class="titulo-secao">Olá, <em>${esc(primeiroNome(PS.dados.perfil.nome))}</em></h2>
        <p class="lead">Como parceira, você agenda sem custo nos horários que o studio separou para as parcerias.</p>
      </section>
      <section class="parc-horarios">
        <p class="rotulo">Seus próximos horários</p>
        ${proximos.length ? proximos.map((r) => {
          const x = paraData(r.data);
          return `<div class="cartao-reserva parc-item">
            <span class="cr-data"><span class="cr-dia">${x.getDate()}</span><span class="cr-mes">${MESES[x.getMonth()].slice(0, 3)}</span></span>
            <span class="cr-info"><span class="cr-titulo">${esc(r.servicos)}</span><span class="cr-sub">${esc(maiuscula(SEMANA[x.getDay()]))} às ${esc(r.hora)} · ${esc(r.codigo)}</span></span>
            <button class="icone-btn" data-cancelar="${esc(r.codigo)}" aria-label="Cancelar este horário">${icone('x')}</button>
          </div>`;
        }).join('') : '<p class="dica">Nenhum horário marcado ainda.</p>'}
      </section>
      <div id="parc-novo">${PS.servico ? '' : `<button class="btn btn-ouro btn-bloco" data-parc="novo">${icone('calendario')}Agendar um horário</button>`}</div>`;
  }

  // Passo 1: serviço. Passo 2: dia e hora. Passo 3: confirmar.
  async function novoHorario() {
    const alvo = $('#parc-novo');
    alvo.innerHTML = '<div class="esqueleto" style="height:120px"></div>';
    try {
      if (!PS.servicos) PS.servicos = (await API.chamar('vitrine')).servicos;
      alvo.innerHTML = `<p class="rotulo">Qual serviço?</p>
        <div class="lista-servicos">${PS.servicos.map((s) => `
          <button class="servico${PS.servico === s.id ? ' sel' : ''}" data-parc-servico="${esc(s.id)}" aria-pressed="${PS.servico === s.id}">
            <span class="servico-info"><span class="servico-nome">${esc(s.nome)}</span><span class="servico-meta">${icone('relogio')}${duracaoTexto(s.duracao)} · sem custo para parceira</span></span>
            <span class="servico-lado"><span class="selo-check">${icone('check')}</span></span>
          </button>`).join('')}</div>
        <div id="parc-dias"></div>`;
      entrarTela(alvo, 0);
    } catch (e) { alvo.innerHTML = `<p class="dica">${esc(e.message)}</p>`; }
  }

  async function escolherServico(id) {
    PS.servico = id; PS.dia = ''; PS.hora = '';
    $$('[data-parc-servico]').forEach((b) => { const s = b.dataset.parcServico === id; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', String(s)); });
    const alvo = $('#parc-dias');
    alvo.innerHTML = '<div class="esqueleto" style="height:90px;margin-top:16px"></div>';
    try {
      PS.agenda = await API.chamar('parceriaAgenda', { token: token(), servicoIds: [id] });
      PS.dia = (PS.agenda.dias.find((d) => d.livres.length) || PS.agenda.dias[0] || {}).data || '';
      pintarDias();
    } catch (e) {
      if (e.codigo === 'auth') return sessaoExpirada(e);
      alvo.innerHTML = `<p class="dica">${esc(e.message)}</p>`;
    }
  }

  function pintarDias() {
    let mes = -1;
    $('#parc-dias').innerHTML = `
      <p class="rotulo parc-rotulo">Escolha o dia</p>
      <div class="dias">${PS.agenda.dias.map((d) => {
        const x = paraData(d.data), n = d.livres.length;
        let marcador = '';
        if (x.getMonth() !== mes) { marcador = `<span class="dia-mes" aria-hidden="true">${MESES[x.getMonth()].slice(0, 3)}</span>`; mes = x.getMonth(); }
        return `${marcador}<button class="dia${d.data === PS.dia ? ' sel' : ''}${n ? '' : ' indisponivel'}" data-parc-dia="${d.data}" aria-pressed="${d.data === PS.dia}" aria-label="${esc(maiuscula(dataLonga(d.data)))}">
          <span class="dia-semana">${SEMANA_CURTA[x.getDay()]}</span><span class="dia-numero">${x.getDate()}</span><span class="dia-estado">${n ? 'livre' : d.fechado ? 'folga' : 'sem vaga'}</span></button>`;
      }).join('')}</div>
      <div id="parc-horas"></div>`;
    const ativo = $('#parc-dias .dia.sel');
    if (ativo) ativo.scrollIntoView({ block: 'nearest', inline: 'center' });
    pintarHoras();
  }

  function pintarHoras() {
    const d = PS.agenda.dias.find((x) => x.data === PS.dia), alvo = $('#parc-horas');
    if (!d) { alvo.innerHTML = ''; return; }
    if (!d.livres.length) {
      const proximo = PS.agenda.dias.find((x) => x.data > d.data && x.livres.length);
      alvo.innerHTML = `<div class="sem-horario" role="status">${icone('lua')}<strong>Sem horários disponíveis</strong><p>${esc(d.motivo || 'Este dia já está ocupado.')}</p>
        ${proximo ? `<button class="btn btn-ouro btn-bloco" data-parc-dia="${proximo.data}">${icone('calendario')}Ver ${esc(dataLonga(proximo.data))}</button>` : ''}</div>`;
      return;
    }
    const grupos = { Manhã: [], Tarde: [], Noite: [] };
    d.livres.forEach((h) => { const hh = Number(h.slice(0, 2)); (hh < 12 ? grupos.Manhã : hh < 18 ? grupos.Tarde : grupos.Noite).push(h); });
    alvo.innerHTML = `<p class="dia-escolhido">${esc(maiuscula(dataLonga(d.data)))}</p>` +
      Object.entries(grupos).filter(([, l]) => l.length).map(([nome, l]) => `
        <div class="turno"><p class="rotulo">${icone(nome === 'Noite' ? 'lua' : 'sol')}${nome}</p>
          <div class="horarios">${l.map((h) => `<button class="hora${h === PS.hora ? ' sel' : ''}" data-parc-hora="${h}" aria-pressed="${h === PS.hora}">${h}</button>`).join('')}</div></div>`).join('') +
      `<label class="campo parc-obs"><span>Observação <small>opcional</small></span><textarea class="entrada" id="parc-obs" maxlength="300" placeholder="Ideia de arte, conteúdo que vai gravar..."></textarea></label>
      <button class="btn btn-ouro btn-bloco" data-parc="confirmar" ${PS.hora ? '' : 'disabled'}>${icone('check')}Confirmar horário</button>`;
  }

  async function confirmarHorario(btn) {
    await comCarga(btn, async () => {
      try {
        const r = await API.chamar('parceriaReservar', { token: token(), servicoIds: [PS.servico], data: PS.dia, hora: PS.hora, obs: ($('#parc-obs') || {}).value || '' });
        const st = studio();
        PS.servico = ''; PS.agenda = null; PS.dia = ''; PS.hora = '';
        PS.dados = await API.chamar('divPainel', { token: token() });
        pintarAba();
        const aviso = [`Olá! Aqui é a ${primeiroNome(r.cliente)}, parceira do studio.`, '', 'Agendei um horário pela área de parceiras:', '',
          `*Reserva:* ${r.codigo}`, `*Data:* ${maiuscula(dataLonga(r.data))}`, `*Horário:* ${r.hora} às ${horaFim(r.hora, r.duracao)}`, `*Serviço:* ${r.servicos}`].join('\n');
        const f = abrirFolha({
          titulo: 'Horário confirmado', subtitulo: 'Parceria',
          corpo: `<p class="folha-texto">${esc(maiuscula(dataLonga(r.data)))}, às ${esc(r.hora)}: ${esc(r.servicos)}. Quer avisar o studio pelo WhatsApp?</p>
            <div class="folha-acoes">
              ${st.whatsapp ? `<a class="btn btn-ouro btn-bloco" href="${linkWhats(st.whatsapp, aviso)}" target="_blank" rel="noopener" data-fecha>${icone('mensagem')}Avisar o studio</a>` : ''}
              <button class="btn btn-fantasma btn-bloco" data-fecha>Fechar</button>
            </div>`
        });
        $$('[data-fecha]', f.el).forEach((b) => b.addEventListener('click', () => setTimeout(f.fechar, 50)));
      } catch (e) {
        if (e.codigo === 'auth') return sessaoExpirada(e);
        toast(e.message, 'erro');
        if (e.codigo === 'ocupado') escolherServico(PS.servico);
      }
    });
  }

  async function cancelarHorario(codigo) {
    if (!await confirmar({ titulo: 'Cancelar este horário?', texto: 'O horário volta a ficar livre na agenda do studio.', ok: 'Cancelar horário', cancelar: 'Manter', perigo: true })) return;
    try {
      await API.chamar('parceriaCancelar', { token: token(), codigo });
      PS.dados = await API.chamar('divPainel', { token: token() });
      toast('Horário cancelado.', 'ok');
      pintarAba();
    } catch (e) {
      if (e.codigo === 'auth') return sessaoExpirada(e);
      toast(e.message, 'erro');
    }
  }

  function sessaoExpirada(e) {
    try { localStorage.removeItem(CH_TOKEN); } catch { /* sem armazenamento */ }
    toast(e.message, 'erro');
    telaAcesso('entrar');
  }

  raiz.addEventListener('click', (e) => {
    const b = e.target.closest('[data-parc], [data-parc-servico], [data-parc-dia], [data-parc-hora], [data-cancelar]');
    if (!b || b.disabled) return;
    if (b.dataset.parc === 'novo') novoHorario();
    if (b.dataset.parc === 'confirmar') confirmarHorario(b);
    if (b.dataset.parcServico) escolherServico(b.dataset.parcServico);
    if (b.dataset.parcDia) { PS.dia = b.dataset.parcDia; PS.hora = ''; $$('[data-parc-dia].dia').forEach((x) => { const s = x.dataset.parcDia === PS.dia; x.classList.toggle('sel', s); x.setAttribute('aria-pressed', String(s)); }); const ativo = $('#parc-dias .dia.sel'); if (ativo) ativo.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); pintarHoras(); }
    if (b.dataset.parcHora) {
      PS.hora = b.dataset.parcHora;
      $$('[data-parc-hora]').forEach((x) => { const s = x === b; x.classList.toggle('sel', s); x.setAttribute('aria-pressed', String(s)); });
      const ok = $('[data-parc="confirmar"]');
      if (ok) ok.disabled = false;
    }
    if (b.dataset.cancelar) cancelarHorario(b.dataset.cancelar);
  });

  async function carregar() {
    const token = lerLocal(CH_TOKEN);
    if (!token) { telaAcesso('entrar'); return; }
    try {
      telaPainel(await API.chamar('divPainel', { token }));
    } catch (e) {
      if (e.codigo === 'auth') { try { localStorage.removeItem(CH_TOKEN); } catch { /* sem armazenamento */ } telaAcesso('entrar'); }
      toast(e.message, 'erro');
      if (e.codigo !== 'auth' && !$('.parc-tela')) raiz.innerHTML = `<div class="parc-tela"><p>${esc(e.message)}</p></div>`;
    }
  }

  avisoDemo('parceiras');
  registrarServiceWorker();
  if (lerLocal(CH_TOKEN)) {
    raiz.innerHTML = `<div class="parc-tela"><div class="esqueleto" style="height:160px"></div><div class="esqueleto" style="height:260px"></div></div>`;
    carregar();
  } else telaAcesso(new URLSearchParams(location.search).get('criar') !== null ? 'criar' : 'entrar');
})();
