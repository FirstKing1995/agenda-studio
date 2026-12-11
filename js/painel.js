/* Agenda Studio — painel do studio */
(() => {
  const raiz = $('#painel');
  const CH_TOKEN = CONEXAO.chave('token');
  const ABAS = [
    { id: 'agenda', nome: 'Agenda', icone: 'calendario' },
    { id: 'sinais', nome: 'Sinais', icone: 'ampulheta' },
    { id: 'visao', nome: 'Visão geral', curto: 'Visão', icone: 'grafico' },
    { id: 'divulgacao', nome: 'Divulgação', curto: 'Divulgar', icone: 'compartilhar' },
    { id: 'servicos', nome: 'Serviços', icone: 'joia' },
    { id: 'integracoes', nome: 'Integrações', curto: 'Integrar', icone: 'link' },
    { id: 'ajustes', nome: 'Ajustes', icone: 'ajustes' }
  ];
  const P = {
    token: lerLocal(CH_TOKEN, ''), base: null, aba: 'agenda', dia: isoLocal(), semana: [], doSemana: [],
    pendentes: [], clientes: null, divulgacao: null, filtroDiv: 'todas', mes: isoLocal().slice(0, 7), filtroClientes: ''
  };
  // Motor central do Brasa: conta do Brasa no lugar da senha; o studio vem de meuStudio.
  const M = { conta: null, studio: null };
  const st = () => P.base.studio;
  const orc = () => !!st().modoOrcamento; // modo orçamento: sem preço e sem sinal
  const semSinal = () => st().modoPagamento !== 'sinal'; // sem sinal ou orçamento
  const valorTexto = (r) => r.origem === 'parceria' ? 'parceria, sem custo' : orc() ? (r.total > 0 ? `valor combinado ${moeda(r.total)}` : 'valor a combinar')
    : r.sinal <= 0 ? `${moeda(r.total)} · pagamento no dia` : `${moeda(r.total)} · sinal ${moeda(r.sinal)}`;
  function aplicarModoPainel() {
    aplicarModo(st());
    ABAS[1].nome = semSinal() ? 'A confirmar' : 'Sinais';
    ABAS[1].curto = semSinal() ? 'Confirmar' : '';
    Tema.aplicar(st());
    document.title = `${st().nome} | Painel`;
  }
  const hoje = () => isoLocal();
  function linkMotor(pagina, extras = {}) {
    const end = (M.studio && M.studio.endereco) || '';
    const u = pagina === './' && M.studio ? new URL(M.studio.link) : new URL(pagina, location.href);
    if (pagina !== './') { u.search = ''; u.searchParams.set('e', end); }
    Object.entries(extras).forEach(([k, v]) => u.searchParams.set(k, v));
    return u.href;
  }
  const linkApp = (codigo) => CONEXAO.motor ? linkMotor('./', { c: codigo }) : CONEXAO.link('./', { c: codigo });
  const linkAppBase = () => CONEXAO.motor ? linkMotor('./') : CONEXAO.link('./');
  const linkParceiras = () => CONEXAO.motor ? linkMotor('parceiras.html', { criar: '1' }) : CONEXAO.link('parceiras.html', { criar: '1' });
  const buscar = (codigo) => P.doSemana.concat(P.pendentes).find((r) => r.codigo === codigo);

  async function api(acao, dados) {
    try { return await API.chamar(acao, dados, P.token); } catch (e) {
      if (CONEXAO.motor && (e.codigo === 'auth' || e.codigo === 'assinatura')) {
        if (e.codigo === 'auth') window.BrasaConta && BrasaConta.sair();
        toast(e.message, 'erro');
        setTimeout(() => location.reload(), 1800);
      } else if (e.codigo === 'auth') { encerrarSessao(); toast(e.message, 'erro'); }
      throw e;
    }
  }

  function haQuanto(iso) {
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 60) return `há ${Math.max(1, min)} min`;
    const h = Math.round(min / 60);
    return h < 48 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
  }
  const horasDesde = (iso) => (Date.now() - new Date(iso)) / 36e5;
  function segundaDe(d) { const x = paraData(d); return somarDias(d, -((x.getDay() + 6) % 7)); }

  // ---------- entrada ----------
  function telaLogin() {
    raiz.innerHTML = `
      <div class="login">
        <div class="login-caixa">
          <div class="login-marca">${Tema.marca(marcaSalva())}</div>
          <p class="sobretitulo">Área do studio</p>
          <form id="form-login" class="form-login">
            <label class="campo"><span>Senha</span><input class="entrada" type="password" name="senha" autocomplete="current-password" required></label>
            <button class="btn btn-ouro btn-bloco" type="submit">${icone('cadeado')}Entrar</button>
          </form>
          ${API.demo ? `<button class="btn btn-fantasma btn-bloco" type="button" data-acao="ligar">${icone('link')}Ligar o sistema na minha planilha</button>` : ''}
          <a class="btn-texto" href="${esc(linkAppBase())}">Ir para o app das clientes</a>
        </div>
      </div>`;
    entrarTela($('.login-caixa'), 0);
    const f = $('#form-login');
    f.senha.focus();
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      comCarga($('button', f), async () => {
        try {
          const r = await API.chamar('entrar', { senha: f.senha.value }).catch((e) => {
            if (e.codigo === 'sem-senha') { telaLigar(3); return null; }
            throw e;
          });
          if (!r) return;
          P.token = r.token;
          gravarLocal(CH_TOKEN, r.token);
          await iniciar();
        } catch (err) {
          toast(err.message, 'erro');
          f.senha.select();
        }
      });
    });
  }

  function encerrarSessao() {
    P.token = '';
    try { localStorage.removeItem(CH_TOKEN); } catch { /* sem armazenamento */ }
    telaLogin();
  }

  async function sair() {
    if (!await confirmar({ titulo: 'Sair do painel?', ok: 'Sair', cancelar: 'Ficar' })) return;
    if (CONEXAO.motor) { BrasaConta.sair(); location.replace(location.pathname); return; }
    API.chamar('sair', {}, P.token).catch(() => null);
    encerrarSessao();
  }

  async function iniciar() {
    raiz.innerHTML = `<div class="carregando-painel">${Tema.marca(marcaSalva())}<p class="sobretitulo">Abrindo a agenda</p></div>`;
    try {
      const [base, pend] = await Promise.all([api('painel'), api('pendentes')]);
      P.base = base; P.pendentes = pend; P.dia = base.hoje;
      if (base.endereco) M.studio = Object.assign({}, M.studio, { endereco: base.endereco, link: base.link });
      aplicarModoPainel();
      gravarLocal(CONEXAO.chave('marca'), { nome: st().nome, logo: st().logo });
      if (!API.demo && !st().whatsapp) { telaLigar(4); return; } // ligado, mas o studio ainda não foi configurado
      montarCasca();
      irAba(location.hash.replace('#', '') || 'agenda');
    } catch (e) {
      if (e.codigo !== 'auth') raiz.innerHTML = `<div class="carregando-painel"><p>${esc(e.message)}</p><button class="btn btn-fantasma" data-acao="reiniciar">${icone('atualizar')}Tentar de novo</button></div>`;
    }
  }

  // ---------- motor central do Brasa ----------
  function limparEndereco(v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  }

  const ROTULO_ASSINATURA = { courtesy: 'Cortesia do Brasa, sem cobrança', trial: 'Teste grátis', active: 'Assinatura ativa', past_due: 'Pagamento em atraso', suspended: 'Assinatura pausada', canceled: 'Cancelada, ativa até o fim do período', trial_over: 'Teste encerrado', ended: 'Encerrada' };
  function textoAssinatura(a) {
    if (!a) return '';
    const ate = a.status === 'trial' ? a.trial_ends : a.until || a.period_end;
    const quando = ate ? ` até ${new Date(ate).toLocaleDateString('pt-BR')}` : '';
    return `${ROTULO_ASSINATURA[a.status] || a.status}${a.plan_name && a.status !== 'courtesy' ? ` · plano ${a.plan_name}` : ''}${quando}.`;
  }

  function blocoContaMotor() {
    const c = M.conta || {};
    return `<section class="painel-bloco">
        <h2>Conta e assinatura</h2>
        <p class="dica">Você entra com a conta do Brasa (${esc(c.email || '')}). ${esc(textoAssinatura(M.assinatura))}</p>
        <div class="grade-2">
          ${M.assinatura && M.assinatura.status === 'courtesy' ? '' : `<a class="btn btn-fantasma" href="https://apps.obrasa.com.br/#/assinatura/agenda-studio" target="_blank" rel="noopener">${icone('ajustes')}Gerenciar assinatura</a>`}
          <button class="btn btn-sutil" type="button" data-acao="sair-conta">${icone('sair')}Sair desta conta</button>
        </div>
        <p class="dica">Os seus dados ficam numa planilha Google guardada pelo Brasa. Se a assinatura parar, nada é apagado. <a href="https://obrasa.com.br/termos.html" target="_blank" rel="noopener">Termos de uso</a> · <a href="https://obrasa.com.br/privacidade.html" target="_blank" rel="noopener">Privacidade</a></p>
      </section>
      <section class="painel-bloco">
        <h2>Endereço da agenda</h2>
        <form id="form-endereco" class="form-folha" novalidate>
          <label class="campo"><span>studio.obrasa.com.br/a/</span><input class="entrada" name="endereco" maxlength="40" autocomplete="off" spellcheck="false" value="${esc((M.studio && M.studio.endereco) || '')}"></label>
          <button class="btn btn-fantasma" type="submit">${icone('link')}Trocar endereço</button>
        </form>
        <p class="dica">Quem tiver o link antigo deixa de encontrar a agenda. Troque só se precisar.</p>
      </section>`;
  }

  function carregarConta() {
    if (window.BrasaConta) return Promise.resolve();
    return new Promise((ok, falhou) => {
      const s = document.createElement('script');
      s.src = (window.AGENDA_CONFIG && window.AGENDA_CONFIG.CONTA_JS) || 'https://obrasa.com.br/assets/js/conta.js';
      s.dataset.produto = 'agenda-studio'; s.dataset.nome = 'Agenda Studio'; s.dataset.area = 'apps';
      s.onload = ok;
      s.onerror = () => falhou(new Error('Não foi possível abrir o login do Brasa. Confira a internet e tente de novo.'));
      document.head.append(s);
    });
  }

  async function iniciarMotor() {
    raiz.innerHTML = `<div class="carregando-painel">${Tema.marca(marcaSalva())}<p class="sobretitulo">Abrindo a agenda</p></div>`;
    try {
      await carregarConta();
      await BrasaConta.exigir();
      API.usarPasse(() => BrasaConta.passe());
      const m = await api('meuStudio');
      M.conta = m.conta; M.assinatura = m.assinatura; M.studio = m.studio || null;
      if (!m.acesso || !m.studio) { await BrasaConta.conferir(); location.reload(); return; }
      P.token = 'motor';
      await iniciar();
    } catch (e) {
      if (e.codigo === 'auth' || e.codigo === 'assinatura') return;
      raiz.innerHTML = `<div class="carregando-painel"><p>${esc(e.message)}</p><button class="btn btn-fantasma" data-acao="reiniciar-motor">${icone('atualizar')}Tentar de novo</button></div>`;
    }
  }

  // ---------- casca ----------
  function montarCasca() {
    const nav = (cls) => ABAS.filter((a) => cls !== 'nav-baixo-item' || a.id !== 'ajustes').map((a) => `
      <button class="${cls}" data-acao="aba" data-aba="${a.id}">${icone(a.icone)}<span>${cls === 'nav-baixo-item' ? (a.curto || a.nome) : a.nome}</span>${a.id === 'sinais' ? '<b class="contador" data-contador></b>' : ''}</button>`).join('');
    raiz.innerHTML = `
      <div class="painel">
        <aside class="lateral">
          <div class="lateral-marca">${Tema.marca(st())}</div>
          <nav class="nav">${nav('nav-item')}</nav>
          <div class="lateral-pe">
            <a class="nav-item" href="${esc(linkAppBase())}" target="_blank" rel="noopener">${icone('casa')}<span>App das clientes</span></a>
            <button class="nav-item" data-acao="sair">${icone('sair')}<span>Sair</span></button>
          </div>
        </aside>
        <main class="principal">
          <header class="principal-topo">
            <div><p class="sobretitulo" id="topo-sub"></p><h1 id="topo-titulo"></h1></div>
            <div class="topo-acoes">
              <button class="btn btn-ouro btn-pequeno so-largo" data-acao="nova-reserva">${icone('mais')}Nova reserva</button>
              <button class="icone-btn so-estreito" data-acao="aba" data-aba="ajustes" aria-label="Ajustes">${icone('ajustes')}</button>
              <button class="icone-btn so-estreito" data-acao="sair" aria-label="Sair">${icone('sair')}</button>
            </div>
          </header>
          <section id="conteudo" class="conteudo"></section>
        </main>
        <nav class="nav-baixo">${nav('nav-baixo-item')}</nav>
        <button class="fab so-estreito" data-acao="nova-reserva" aria-label="Nova reserva">${icone('mais')}</button>
      </div>`;
    atualizarContador();
  }

  function atualizarContador() {
    const n = P.pendentes.length;
    $$('[data-contador]').forEach((b) => { b.textContent = n || ''; b.hidden = !n; });
  }

  function irAba(id) {
    if (!ABAS.some((a) => a.id === id)) id = 'agenda';
    P.aba = id;
    $('.painel').dataset.aba = id;
    history.replaceState(null, '', `#${id}`);
    $$('[data-aba]').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === id));
    const a = ABAS.find((x) => x.id === id);
    $('#topo-titulo').textContent = a.nome;
    $('#topo-sub').textContent = st().nome;
    window.scrollTo(0, 0);
    ({ agenda: abaAgenda, sinais: abaSinais, visao: abaVisao, divulgacao: abaDivulgacao, integracoes: abaIntegracoes, servicos: abaServicos, ajustes: abaAjustes })[id]();
  }

  function pintar(html) {
    const c = $('#conteudo');
    c.innerHTML = html;
    entrarTela(c, 0);
    return c;
  }

  const esqueleto = (n = 3, h = 120) => Array.from({ length: n }, () => `<div class="esqueleto" style="height:${h}px"></div>`).join('');
  const erroBloco = (msg) => `<div class="vazio">${icone('alerta')}<h3>Não carregou</h3><p>${esc(msg)}</p><button class="btn btn-fantasma" data-acao="recarregar">${icone('atualizar')}Tentar de novo</button></div>`;

  // ---------- agenda ----------
  async function abaAgenda() {
    const inicio = segundaDe(P.dia);
    P.semana = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
    pintar(`
      <div class="semana-topo">
        <button class="icone-btn" data-acao="semana" data-passo="-7" aria-label="Semana anterior">${icone('esquerda')}</button>
        <p class="semana-rotulo">${esc(rotuloSemana())}</p>
        <button class="icone-btn" data-acao="semana" data-passo="7" aria-label="Próxima semana">${icone('direita')}</button>
        <button class="btn btn-sutil btn-pequeno" data-acao="hoje">Hoje</button>
      </div>
      <div class="semana" id="semana">${P.semana.map((d) => htmlDiaSemana(d, null)).join('')}</div>
      <div id="dia-resumo" class="dia-resumo"></div>
      <div id="lista-dia" class="lista-dia">${esqueleto(3, 130)}</div>`);
    try {
      P.doSemana = await api('agendaStudio', { de: P.semana[0], ate: P.semana[6] });
      if (P.aba !== 'agenda') return;
      $('#semana').innerHTML = P.semana.map((d) => htmlDiaSemana(d, P.doSemana)).join('');
      pintarDia();
    } catch (e) {
      if (P.aba === 'agenda') $('#lista-dia').innerHTML = erroBloco(e.message);
    }
  }

  function rotuloSemana() {
    const a = paraData(P.semana[0]), b = paraData(P.semana[6]);
    return a.getMonth() === b.getMonth()
      ? `${a.getDate()} a ${b.getDate()} de ${MESES[b.getMonth()]}`
      : `${a.getDate()} ${MESES[a.getMonth()].slice(0, 3)} a ${b.getDate()} ${MESES[b.getMonth()].slice(0, 3)}`;
  }

  function htmlDiaSemana(d, lista) {
    const x = paraData(d);
    const n = lista ? lista.filter((r) => r.data === d && r.status !== 'cancelado').length : 0;
    return `<button class="sem-dia${d === P.dia ? ' sel' : ''}${d === hoje() ? ' hoje' : ''}" data-acao="dia" data-data="${d}" aria-pressed="${d === P.dia}">
      <span>${SEMANA_CURTA[x.getDay()]}</span><strong>${x.getDate()}</strong><i>${lista ? (n ? n : '&middot;') : ''}</i></button>`;
  }

  function pintarDia() {
    const lista = P.doSemana.filter((r) => r.data === P.dia);
    const ativos = lista.filter((r) => r.status !== 'cancelado');
    const previsto = ativos.filter((r) => r.status !== 'faltou').reduce((a, r) => a + r.total, 0);
    const pend = ativos.filter((r) => r.status === 'aguardando').length;
    $('#dia-resumo').innerHTML = `
      <h2>${esc(maiuscula(dataLonga(P.dia)))}</h2>
      <p>${ativos.length ? `${ativos.length} ${ativos.length === 1 ? 'atendimento' : 'atendimentos'} · ${moeda(previsto)}${pend ? ` · <span class="texto-alerta">${pend} ${semSinal() ? 'a confirmar' : `sinal pendente${pend > 1 ? 's' : ''}`}</span>` : ''}` : 'Nenhum atendimento marcado'}</p>`;
    const el = $('#lista-dia');
    el.innerHTML = lista.length ? lista.map(cartaoReserva).join('') : `
      <div class="vazio">${icone('lua')}<h3>Dia livre</h3><p>Nenhuma reserva para este dia.</p>
        <button class="btn btn-fantasma" data-acao="nova-reserva">${icone('mais')}Criar reserva</button></div>`;
    entrarTela(el, 0);
  }

  function aniversario(r) {
    if (!r.nascimento) return '';
    const n = r.nascimento.slice(5), d = r.data.slice(5);
    if (n === d) return 'Faz aniversário no dia do atendimento';
    if (n.slice(0, 2) === d.slice(0, 2)) return `Aniversário dia ${Number(n.slice(3))}`;
    return '';
  }

  function cartaoReserva(r) {
    const niver = aniversario(r);
    return `
      <article class="ag-cartao st-${esc(r.status)}">
        <div class="ag-hora"><strong>${esc(r.hora)}</strong><span>${horaFim(r.hora, r.duracao)}</span></div>
        <div class="ag-info">
          <div class="ag-linha1"><h3>${esc(r.cliente)}</h3>${chipStatus(r.status)}</div>
          <p class="ag-servicos">${esc(r.servicos)}</p>
          ${r.complementos ? `<p class="ag-complementos">${icone('brilho')}${esc(r.complementos)}</p>` : ''}
          <p class="ag-meta">${valorTexto(r)} · ${duracaoTexto(r.duracao)} · ${r.origem === 'studio' ? 'pelo studio' : r.origem === 'parceria' ? 'agendado pela parceira' : 'pelo app'}</p>
          ${niver ? `<p class="ag-niver">${icone('bolo')}${esc(niver)}</p>` : ''}
          ${r.indicadaPor ? `<p class="ag-niver">${icone('compartilhar')}Indicada por ${esc(r.indicadaPor)}</p>` : ''}
          ${r.desconto ? `<p class="ag-niver">${icone('joia')}Tem ${r.desconto.qtd > 1 ? r.desconto.qtd + ' descontos' : 'desconto'} de ${esc(P.base.studio.descontoIndicacao || 15)}% por indicação</p>` : ''}
          ${r.obs ? `<p class="ag-obs">${esc(r.obs)}</p>` : ''}
          <div class="ag-acoes">${acoesRapidas(r)}</div>
        </div>
      </article>`;
  }

  function acoesRapidas(r) {
    const c = esc(r.codigo);
    const mais = `<button class="btn btn-sutil btn-pequeno" data-acao="mais" data-codigo="${c}" aria-label="Mais ações">${icone('lista')}Mais</button>`;
    if (r.status === 'aguardando') {
      return `<button class="btn btn-ouro btn-pequeno" data-acao="status" data-status="confirmado" data-codigo="${c}">${icone('check')}${semSinal() ? 'Confirmar horário' : 'Sinal recebido'}</button>
        <a class="btn btn-sutil btn-pequeno" href="${whats(r, 'sinal')}" target="_blank" rel="noopener">${icone('mensagem')}${semSinal() ? 'WhatsApp' : 'Enviar Pix'}</a>${mais}`;
    }
    if (r.status === 'confirmado') {
      return `<button class="btn btn-fantasma btn-pequeno" data-acao="status" data-status="concluido" data-codigo="${c}">${icone('brilho')}Concluir</button>
        <a class="btn btn-sutil btn-pequeno" href="${whats(r, 'lembrete')}" target="_blank" rel="noopener">${icone('mensagem')}Lembrete</a>${mais}`;
    }
    return mais;
  }

  const whats = (r, tipo) => linkWhats(r.whatsapp, msgParaCliente(r, st(), tipo, linkApp(r.codigo)));

  async function mudarStatus(codigo, status, forcar) {
    const r = buscar(codigo);
    const textos = {
      cancelado: ['Cancelar esta reserva?', 'O horário volta a ficar livre no app.', 'Cancelar reserva', true],
      faltou: ['Marcar como não compareceu?', semSinal() ? 'A falta fica registrada no cadastro da cliente.' : 'O sinal fica registrado como recebido no resumo do mês.', 'Marcar falta', true],
      concluido: null, confirmado: null, aguardando: null
    };
    const t = textos[status];
    if (t && !await confirmar({ titulo: t[0], texto: t[1], ok: t[2], perigo: t[3] })) return;
    // Sem risco de conflito de horário: muda na tela na hora e salva por trás.
    if (r && !forcar && !(ocupaHorario(status) && !ocupaHorario(r.status))) {
      const antes = Object.assign({}, r), pendAntes = P.pendentes.slice();
      substituirLocal({ codigo, status });
      if (status !== 'aguardando') P.pendentes = P.pendentes.filter((x) => x.codigo !== codigo);
      atualizarContador();
      repintarLocal();
      if (status === 'confirmado') oferecerMensagem(Object.assign({}, r, { status }), 'confirmado', semSinal() ? 'Horário confirmado' : 'Sinal confirmado', 'Quer avisar a cliente pelo WhatsApp que o horário está confirmado?');
      else toast(`Reserva marcada como ${STATUS[status].rotulo.toLowerCase()}.`, 'ok');
      api('status', { codigo, status }).then(substituirLocal).catch((e) => {
        substituirLocal(antes);
        P.pendentes = pendAntes;
        atualizarContador();
        repintarLocal();
        if (e.codigo !== 'auth') toast(`Não deu para salvar a mudança de ${antes.cliente}: ${e.message}`, 'erro');
      });
      return;
    }
    try {
      const novo = await api('status', { codigo, status, forcar: !!forcar });
      substituirLocal(novo);
      if (status === 'confirmado') {
        P.pendentes = P.pendentes.filter((x) => x.codigo !== codigo);
        oferecerMensagem(novo, 'confirmado', semSinal() ? 'Horário confirmado' : 'Sinal confirmado', 'Quer avisar a cliente pelo WhatsApp que o horário está confirmado?');
      } else {
        toast(`Reserva marcada como ${STATUS[status].rotulo.toLowerCase()}.`, 'ok');
        if (status !== 'aguardando') P.pendentes = P.pendentes.filter((x) => x.codigo !== codigo);
      }
      if (status === 'aguardando') P.pendentes = await api('pendentes');
      atualizarContador();
      recarregarAba();
    } catch (e) {
      if (/ocupado/.test(e.message) && r) {
        if (await confirmar({ titulo: 'Horário ocupado', texto: `${e.message} Quer reativar mesmo assim, como encaixe?`, ok: 'Reativar assim mesmo' })) mudarStatus(codigo, status, true);
      } else toast(e.message, 'erro');
    }
  }

  const ocupaHorario = (s) => s === 'aguardando' || s === 'confirmado' || s === 'concluido';

  // Redesenha a aba aberta com o que já está na memória, sem buscar de novo no servidor.
  function repintarLocal() {
    if (P.aba === 'agenda' && $('#lista-dia')) {
      $('#semana').innerHTML = P.semana.map((d) => htmlDiaSemana(d, P.doSemana)).join('');
      pintarDia();
    } else if (P.aba === 'sinais' && $('#lista-sinais')) pintarSinais();
    else recarregarAba();
  }

  function substituirLocal(novo) {
    [P.doSemana, P.pendentes].forEach((lista) => {
      const i = lista.findIndex((x) => x.codigo === novo.codigo);
      if (i >= 0) lista[i] = Object.assign({}, lista[i], novo);
    });
  }

  function oferecerMensagem(r, tipo, titulo, texto) {
    const f = abrirFolha({
      titulo, classe: 'folha-confirmar',
      corpo: `<p class="folha-texto">${esc(texto)}</p>
        <div class="folha-acoes">
          <a class="btn btn-ouro btn-bloco" href="${whats(r, tipo)}" target="_blank" rel="noopener" data-fecha>${icone('mensagem')}Enviar no WhatsApp</a>
          <button class="btn btn-fantasma btn-bloco" data-fecha>Agora não</button>
        </div>`
    });
    $$('[data-fecha]', f.el).forEach((b) => b.addEventListener('click', () => setTimeout(f.fechar, 50)));
  }

  function maisAcoes(codigo) {
    const r = buscar(codigo);
    if (!r) return;
    const ativa = r.status === 'aguardando' || r.status === 'confirmado';
    const itens = [
      r.status === 'aguardando' && ['link', whats(r, 'sinal'), 'mensagem', semSinal() ? 'Enviar reserva no WhatsApp' : 'Enviar reserva e Pix no WhatsApp'],
      r.status === 'confirmado' && ['link', whats(r, 'confirmado'), 'mensagem', 'Enviar confirmação no WhatsApp'],
      ativa && ['link', whats(r, 'lembrete'), 'mensagem', 'Enviar lembrete no WhatsApp'],
      r.status === 'aguardando' && ['status', 'confirmado', 'check-circulo', semSinal() ? 'Confirmar horário' : 'Sinal recebido: confirmar'],
      orc() && ['valor', '', 'dinheiro', r.total > 0 ? 'Alterar valor combinado' : 'Registrar valor combinado'],
      r.status === 'confirmado' && ['status', 'concluido', 'brilho', 'Marcar como concluído'],
      ativa && ['remarcar', '', 'calendario', 'Remarcar'],
      ['obs', '', 'lapis', r.obs ? 'Editar observação' : 'Adicionar observação'],
      r.desconto && ['usar-desconto', r.desconto.id, 'joia', `Usar desconto de ${P.base.studio.descontoIndicacao || 15}% da cliente`],
      ['copiar-link', '', 'link', 'Copiar link da reserva para a cliente'],
      r.status === 'confirmado' && ['status', 'faltou', 'alerta', 'Não compareceu'],
      ativa && ['status', 'cancelado', 'ban', 'Cancelar reserva', 'perigo'],
      (r.status === 'cancelado' || r.status === 'faltou' || r.status === 'concluido') && ['status', 'aguardando', 'atualizar', semSinal() ? 'Reabrir como aguardando confirmação' : 'Reabrir como aguardando sinal'],
      r.status === 'concluido' && ['status', 'confirmado', 'atualizar', 'Voltar para confirmado']
    ].filter(Boolean);
    const f = abrirFolha({
      titulo: r.cliente, subtitulo: `${r.codigo} · ${maiuscula(dataLonga(r.data))} às ${r.hora}`,
      corpo: `
        <div class="folha-resumo">
          <p>${esc(r.servicos)}${r.complementos ? ` · ${esc(r.complementos)}` : ''}</p>
          <p>${valorTexto(r)} · ${esc(mascaraFone(r.whatsapp))}</p>
          ${r.obs ? `<p class="ag-obs">${esc(r.obs)}</p>` : ''}
        </div>
        <div class="menu-acoes">${itens.map(([tipo, valor, ic, rotulo, perigo]) => tipo === 'link'
          ? `<a class="menu-acao" href="${valor}" target="_blank" rel="noopener">${icone(ic)}${esc(rotulo)}</a>`
          : `<button class="menu-acao${perigo ? ' perigo' : ''}" data-tipo="${tipo}" data-valor="${valor}">${icone(ic)}${esc(rotulo)}</button>`).join('')}
        </div>`
    });
    f.el.addEventListener('click', async (e) => {
      const b = e.target.closest('.menu-acao');
      if (!b) return;
      if (b.tagName === 'A') { setTimeout(f.fechar, 50); return; }
      f.fechar();
      const tipo = b.dataset.tipo;
      if (tipo === 'status') setTimeout(() => mudarStatus(r.codigo, b.dataset.valor), 260);
      if (tipo === 'remarcar') setTimeout(() => folhaRemarcar(r), 260);
      if (tipo === 'obs') setTimeout(() => folhaObs(r), 260);
      if (tipo === 'valor') setTimeout(() => folhaValor(r), 260);
      if (tipo === 'usar-desconto') setTimeout(() => usarDesconto(b.dataset.valor, r.cliente), 260);
      if (tipo === 'copiar-link') { if (await copiar(linkApp(r.codigo))) toast('Link copiado.', 'ok'); }
    });
  }

  // Busca os horários livres e preenche um <select>.
  async function preencherHorarios(sel, data, duracao, ignorar) {
    sel.innerHTML = '<option value="">Carregando...</option>';
    sel.disabled = true;
    try {
      const g = await api('grade', { data, duracao, ignorar });
      sel.innerHTML = g.livres.length
        ? '<option value="">Escolha o horário</option>' + g.livres.map((h) => `<option value="${h}">${h}</option>`).join('')
        : `<option value="">${esc(g.motivo || 'Sem horários livres')}</option>`;
      sel.disabled = !g.livres.length;
    } catch (e) {
      sel.innerHTML = `<option value="">${esc(e.message)}</option>`;
    }
  }

  function camposHorario(data) {
    return `
      <div class="grade-2">
        <label class="campo"><span>Dia</span><input class="entrada" type="date" name="data" value="${data}" required></label>
        <label class="campo campo-hora"><span>Horário</span><select class="entrada" name="hora"></select><input class="entrada" type="time" name="horaLivre" step="300" hidden></label>
      </div>
      <label class="linha-interruptor"><span><b>Encaixe</b><small>Escolher qualquer horário, mesmo fora da grade</small></span><span class="interruptor"><input type="checkbox" name="encaixe"><i></i></span></label>`;
  }

  function ligarHorario(f, duracao, ignorar) {
    const atualizar = () => { if (!f.encaixe.checked && f.data.value) preencherHorarios(f.hora, f.data.value, duracao(), ignorar); };
    f.data.addEventListener('change', atualizar);
    f.encaixe.addEventListener('change', () => {
      f.hora.hidden = f.encaixe.checked;
      f.horaLivre.hidden = !f.encaixe.checked;
      if (!f.encaixe.checked) atualizar();
    });
    atualizar();
    return { atualizar, valor: () => (f.encaixe.checked ? f.horaLivre.value : f.hora.value) };
  }

  function folhaRemarcar(r) {
    const folha = abrirFolha({
      titulo: 'Remarcar', subtitulo: `${r.cliente} · ${duracaoTexto(r.duracao)}`,
      corpo: `<form class="form-folha" novalidate>${camposHorario(r.data)}
        <button class="btn btn-ouro btn-bloco" type="submit">${icone('calendario')}Salvar novo horário</button></form>`
    });
    const f = $('form', folha.el);
    const hora = ligarHorario(f, () => r.duracao, r.codigo);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!f.data.value || !hora.valor()) { toast('Escolha o dia e o horário.', 'erro'); return; }
      comCarga($('button[type=submit]', f), async () => {
        try {
          const novo = await api('remarcar', { codigo: r.codigo, data: f.data.value, hora: hora.valor(), encaixe: f.encaixe.checked });
          folha.fechar();
          P.dia = novo.data;
          oferecerMensagem(novo, novo.status === 'confirmado' ? 'confirmado' : 'sinal', 'Reserva remarcada', 'Quer enviar o novo horário para a cliente pelo WhatsApp?');
          P.pendentes = await api('pendentes');
          atualizarContador();
          recarregarAba();
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  function folhaValor(r) {
    const folha = abrirFolha({
      titulo: 'Valor combinado', subtitulo: r.cliente,
      corpo: `<form class="form-folha"><p class="folha-texto">Registre o valor que vocês combinaram. Ele entra no faturamento da Visão geral.</p>
        <label class="campo"><span>Valor (R$)</span><input class="entrada" name="total" type="number" inputmode="decimal" min="0" step="0.01" value="${r.total > 0 ? r.total : ''}"></label>
        <button class="btn btn-ouro btn-bloco" type="submit">Salvar valor</button></form>`
    });
    const f = $('form', folha.el);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      comCarga($('button', f), async () => {
        try {
          const novo = await api('valor', { codigo: r.codigo, total: Number(f.total.value || 0) });
          substituirLocal(novo);
          folha.fechar();
          toast('Valor salvo.', 'ok');
          recarregarAba();
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  function folhaObs(r) {
    const folha = abrirFolha({
      titulo: 'Observação', subtitulo: r.cliente,
      corpo: `<form class="form-folha"><label class="campo"><span>Anotação interna</span><textarea class="entrada" name="obs" maxlength="400" placeholder="Preferências, alergias, referência...">${esc(r.obs)}</textarea></label>
        <button class="btn btn-ouro btn-bloco" type="submit">Salvar</button></form>`
    });
    const f = $('form', folha.el);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      comCarga($('button', f), async () => {
        try {
          await api('observacao', { codigo: r.codigo, obs: f.obs.value });
          substituirLocal({ codigo: r.codigo, obs: f.obs.value.trim() });
          folha.fechar();
          toast('Observação salva.', 'ok');
          recarregarAba(true);
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  async function folhaNovaReserva() {
    const servicos = P.base.servicos.filter((s) => s.ativo);
    const folha = abrirFolha({
      titulo: 'Nova reserva', subtitulo: 'Pelo studio',
      corpo: `<form class="form-folha" novalidate>
        <label class="campo"><span>Cliente</span><input class="entrada" name="nome" list="lista-clientes" autocomplete="off" maxlength="60" placeholder="Nome e sobrenome"></label>
        <datalist id="lista-clientes"></datalist>
        <label class="campo"><span>WhatsApp</span><input class="entrada" name="whatsapp" type="tel" inputmode="tel" placeholder="(11) 99999-9999"></label>
        <fieldset class="campo escolha-servicos"><span>Serviços</span>
          <div class="chips-servicos">${servicos.map((s) => `<label class="chip-escolha"><input type="checkbox" name="servico" value="${esc(s.id)}" data-duracao="${s.duracao}" data-preco="${s.preco}"><span>${esc(s.nome)}<small>${orc() ? '' : moeda(s.preco) + ' · '}${duracaoTexto(s.duracao)}</small></span></label>`).join('')}</div>
        </fieldset>
        <p class="total-folha" id="total-folha">Escolha os serviços</p>
        ${camposHorario(P.dia >= hoje() ? P.dia : hoje())}
        <label class="campo"><span>Situação</span>
          <select class="entrada" name="status">${semSinal() ? '<option value="aguardando">Aguardando confirmação</option><option value="confirmado">Já confirmada</option>' : '<option value="aguardando">Aguardando sinal</option><option value="confirmado">Sinal já recebido (confirmada)</option>'}</select></label>
        <label class="campo"><span>Código de quem indicou <small>opcional</small></span><input class="entrada" name="indicacao" list="lista-codigos" autocapitalize="characters" autocomplete="off" maxlength="20" placeholder="Ex.: JULIA-K2Q"></label>
        <datalist id="lista-codigos">${(P.divulgacao ? P.divulgacao.lista : []).filter((d) => d.ativo).map((d) => `<option value="${esc(d.codigo)}">${esc(d.nome)}</option>`).join('')}</datalist>
        <label class="campo"><span>Observação <small>opcional</small></span><textarea class="entrada" name="obs" maxlength="400"></textarea></label>
        <button class="btn btn-ouro btn-bloco" type="submit">${icone('brilho')}Criar reserva</button>
      </form>`
    });
    const f = $('form', folha.el);
    const escolhidos = () => $$('input[name=servico]:checked', f);
    const duracao = () => escolhidos().reduce((a, i) => a + Number(i.dataset.duracao), 0);
    const hora = ligarHorario(f, () => Math.max(15, duracao()), '');
    f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraFone(f.whatsapp.value); });
    f.addEventListener('change', (e) => {
      if (e.target.name !== 'servico') return;
      const total = escolhidos().reduce((a, i) => a + Number(i.dataset.preco), 0);
      $('#total-folha').textContent = escolhidos().length
        ? (orc() ? `${duracaoTexto(duracao())} · valor a combinar` : semSinal() ? `${moeda(total)} · ${duracaoTexto(duracao())}` : `${moeda(total)} · ${duracaoTexto(duracao())} · sinal ${moeda(Math.round(total * st().sinalPct) / 100)}`) : 'Escolha os serviços';
      hora.atualizar();
    });

    if (!P.clientes) P.clientes = await api('clientes').catch(() => []);
    $('#lista-clientes').innerHTML = (P.clientes || []).map((c) => `<option value="${esc(c.nome)}">${esc(mascaraFone(c.whatsapp))}</option>`).join('');
    f.nome.addEventListener('change', () => {
      const c = (P.clientes || []).find((x) => x.nome.toLowerCase() === f.nome.value.trim().toLowerCase());
      if (c && !soDigitos(f.whatsapp.value)) f.whatsapp.value = mascaraFone(c.whatsapp);
    });

    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const ids = escolhidos().map((i) => i.value);
      if (f.nome.value.trim().length < 2) { toast('Informe o nome da cliente.', 'erro'); return; }
      if (!foneValido(f.whatsapp.value)) { toast('Informe o WhatsApp com DDD.', 'erro'); return; }
      if (!ids.length) { toast('Escolha pelo menos um serviço.', 'erro'); return; }
      if (!f.data.value || !hora.valor()) { toast('Escolha o dia e o horário.', 'erro'); return; }
      comCarga($('button[type=submit]', f), async () => {
        try {
          const r = await api('reservarStudio', {
            nome: f.nome.value, whatsapp: soDigitos(f.whatsapp.value), servicoIds: ids, data: f.data.value,
            hora: hora.valor(), encaixe: f.encaixe.checked, status: f.status.value, obs: f.obs.value, indicacao: f.indicacao.value.trim().toUpperCase()
          });
          folha.fechar();
          P.dia = r.data;
          P.clientes = null;
          if (r.status === 'aguardando') P.pendentes.push(r);
          atualizarContador();
          oferecerMensagem(r, r.status === 'confirmado' ? 'confirmado' : 'sinal', 'Reserva criada',
            r.status === 'confirmado' ? 'Quer mandar a confirmação para a cliente?' : (semSinal() ? 'Quer mandar os dados da reserva para a cliente no WhatsApp?' : 'Quer mandar para a cliente os dados da reserva com a chave Pix do sinal?'));
          if (P.aba === 'agenda') abaAgenda(); else irAba('agenda');
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  // ---------- sinais ----------
  async function abaSinais() {
    pintar(`<p class="intro-aba">${orc() ? 'Reservas feitas pelo app que ainda esperam a conversa e o orçamento. Confirme o horário depois de combinar com a cliente.' : semSinal() ? 'Reservas feitas pelo app que ainda esperam a sua confirmação. Confirme e avise a cliente pelo WhatsApp.' : 'Reservas que ainda esperam o Pix do sinal. Confirme assim que o comprovante chegar no WhatsApp.'}</p><div id="lista-sinais">${esqueleto(3, 120)}</div>`);
    try {
      P.pendentes = await api('pendentes');
      atualizarContador();
      if (P.aba !== 'sinais') return;
      pintarSinais();
    } catch (e) {
      if (P.aba === 'sinais') $('#lista-sinais').innerHTML = erroBloco(e.message);
    }
  }

  function pintarSinais() {
    {
      const prazo = Number(st().prazoSinalHoras) || 12;
      $('#lista-sinais').innerHTML = P.pendentes.length ? P.pendentes.map((r) => {
        const atrasado = horasDesde(r.criadoEm) > prazo;
        return `<article class="sinal-cartao${atrasado ? ' atrasado' : ''}">
          <div class="sinal-topo">
            <div><h3>${esc(r.cliente)}</h3><p>${esc(maiuscula(dataLonga(r.data)))} às ${esc(r.hora)}</p></div>
            <strong>${semSinal() ? (orc() ? esc(duracaoTexto(r.duracao)) : moeda(r.total)) : moeda(r.sinal)}</strong>
          </div>
          <p class="ag-servicos">${esc(r.servicos)}</p>
          ${r.complementos ? `<p class="ag-complementos">${icone('brilho')}${esc(r.complementos)}</p>` : ''}
          <p class="sinal-tempo">${icone('ampulheta')}Reservado ${haQuanto(r.criadoEm)}${atrasado ? ' · passou do prazo' : ''}</p>
          <div class="ag-acoes">
            <button class="btn btn-ouro btn-pequeno" data-acao="status" data-status="confirmado" data-codigo="${esc(r.codigo)}">${icone('check')}${semSinal() ? 'Confirmar horário' : 'Sinal recebido'}</button>
            <a class="btn btn-sutil btn-pequeno" href="${whats(r, 'sinal')}" target="_blank" rel="noopener">${icone('mensagem')}${semSinal() ? 'WhatsApp' : 'Cobrar'}</a>
            <button class="btn btn-sutil btn-pequeno" data-acao="mais" data-codigo="${esc(r.codigo)}">${icone('lista')}Mais</button>
          </div>
        </article>`;
      }).join('') : `<div class="vazio">${icone('check-circulo')}<h3>Tudo em dia</h3><p>${semSinal() ? 'Nenhuma reserva esperando confirmação.' : 'Nenhum sinal pendente no momento.'}</p></div>`;
      entrarTela($('#lista-sinais'), 0);
    }
  }

  // ---------- visão geral ----------
  async function abaVisao() {
    const [a, m] = P.mes.split('-').map(Number);
    pintar(`
      <div class="semana-topo">
        <button class="icone-btn" data-acao="mes" data-passo="-1" aria-label="Mês anterior">${icone('esquerda')}</button>
        <p class="semana-rotulo">${maiuscula(MESES[m - 1])} de ${a}</p>
        <button class="icone-btn" data-acao="mes" data-passo="1" aria-label="Próximo mês">${icone('direita')}</button>
      </div>
      <div id="visao">${esqueleto(2, 160)}</div>`);
    try {
      const [r, clientes] = await Promise.all([api('resumo', { mes: P.mes }), P.clientes ? P.clientes : api('clientes')]);
      P.clientes = clientes;
      if (P.aba !== 'visao') return;
      const ps = r.porStatus;
      const atend = ps.concluido + ps.confirmado + ps.aguardando;
      const maxSrv = Math.max(1, ...r.topServicos.map((s) => s.qtd));
      const maxDia = Math.max(1, ...r.porDia);
      const ordemDias = [1, 2, 3, 4, 5, 6, 0];
      $('#visao').innerHTML = `
        <div class="kpis">
          <div class="kpi destaque"><span>Faturado</span><strong>${moeda(r.realizado)}</strong><small>${ps.concluido} concluídos de ${atend} reservas no mês</small></div>
          <div class="kpi"><span>A receber</span><strong>${moeda(r.previsto)}</strong><small>${ps.confirmado} confirmadas · ${ps.aguardando} aguardando</small></div>
          ${semSinal() ? `<div class="kpi"><span>Atendimentos</span><strong>${ps.concluido + ps.confirmado}</strong><small>concluídos e confirmados</small></div>` : `<div class="kpi"><span>Sinais recebidos</span><strong>${moeda(r.sinais)}</strong><small>no mês</small></div>`}
          <div class="kpi"><span>Ticket médio</span><strong>${moeda(r.ticket)}</strong><small>por atendimento</small></div>
          <div class="kpi"><span>Faltas e cancelamentos</span><strong>${ps.faltou + ps.cancelado}</strong><small>${ps.faltou} faltas · ${ps.cancelado} cancelados</small></div>
        </div>
        <div class="visao-grade">
          <section class="painel-bloco">
            <h2>Serviços mais pedidos</h2>
            ${r.topServicos.length ? `<ul class="barras">${r.topServicos.map((s) => `<li><span class="barra-nome">${esc(s.nome)}</span><span class="barra-trilho"><i style="transform:scaleX(${s.qtd / maxSrv})"></i></span><span class="barra-valor">${s.qtd}</span></li>`).join('')}</ul>` : '<p class="dica">Sem atendimentos neste mês.</p>'}
          </section>
          <section class="painel-bloco">
            <h2>Movimento por dia da semana</h2>
            <ul class="barras">${ordemDias.map((d) => `<li><span class="barra-nome">${maiuscula(SEMANA[d])}</span><span class="barra-trilho"><i style="transform:scaleX(${r.porDia[d] / maxDia})"></i></span><span class="barra-valor">${r.porDia[d]}</span></li>`).join('')}</ul>
          </section>
          <section class="painel-bloco">
            <h2>Aniversariantes do mês</h2>
            ${r.aniversariantes.length ? `<ul class="lista-simples">${r.aniversariantes.map((c) => `<li><span>${icone('bolo')}<b>${esc(c.nome)}</b><small>dia ${Number(c.nascimento.slice(8))}</small></span>
              <a class="icone-btn" href="${linkWhats(c.whatsapp, `Olá, ${primeiroNome(c.nome)}! Aqui é do ${st().nome}. Feliz aniversário! Preparamos um mimo para você no seu próximo horário.`)}" target="_blank" rel="noopener" aria-label="Mandar parabéns">${icone('mensagem')}</a></li>`).join('')}</ul>` : '<p class="dica">Nenhuma cliente faz aniversário neste mês, ou a data não foi informada.</p>'}
          </section>
        </div>
        <section class="painel-bloco">
          <div class="bloco-topo"><h2>Clientes</h2><span class="dica">${clientes.length} no total</span></div>
          <input class="entrada busca" type="search" id="busca-clientes" placeholder="Buscar por nome ou WhatsApp" value="${esc(P.filtroClientes)}">
          <ul class="lista-clientes" id="lista-clientes-visao"></ul>
        </section>`;
      pintarClientes();
      $('#busca-clientes').addEventListener('input', (e) => { P.filtroClientes = e.target.value; pintarClientes(); });
      entrarTela($('#visao'), 0);
    } catch (e) {
      if (P.aba === 'visao') $('#visao').innerHTML = erroBloco(e.message);
    }
  }

  function pintarClientes() {
    const q = P.filtroClientes.trim().toLowerCase(), qd = soDigitos(q);
    const lista = P.clientes.filter((c) => !q || c.nome.toLowerCase().includes(q) || (qd && c.whatsapp.includes(qd))).slice(0, 60);
    $('#lista-clientes-visao').innerHTML = lista.length ? lista.map((c) => `
      <li>
        <div><b>${esc(c.nome)}</b><small>${esc(mascaraFone(c.whatsapp))} · ${c.visitas} ${c.visitas === 1 ? 'visita' : 'visitas'}${c.faltas ? ` · ${c.faltas} falta${c.faltas > 1 ? 's' : ''}` : ''}${c.ultima ? ` · última ${dataCurta(c.ultima)}` : ''}</small></div>
        <span class="cliente-gasto">${moeda(c.gasto)}</span>
        <a class="icone-btn" href="${linkWhats(c.whatsapp, `Olá, ${primeiroNome(c.nome)}! Aqui é do ${st().nome}.`)}" target="_blank" rel="noopener" aria-label="WhatsApp de ${esc(c.nome)}">${icone('mensagem')}</a>
      </li>`).join('') : '<li class="dica">Nenhuma cliente encontrada.</li>';
  }

  // ---------- divulgação ----------
  async function abaDivulgacao() {
    const filtros = [['todas', 'Todas'], ['influenciadora', 'Influenciadoras'], ['cliente', 'Clientes']];
    pintar(`
      <p class="intro-aba">Quem divulga o studio com link próprio. O ranking mostra quem trouxe mais clientes atendidas.</p>
      <div id="div-resumo">${esqueleto(1, 110)}</div>
      <div class="filtros" role="tablist">${filtros.map(([v, n]) => `<button role="tab" aria-selected="${P.filtroDiv === v}" data-acao="filtro-div" data-valor="${v}">${n}</button>`).join('')}</div>
      <div id="div-lista" class="div-ranking">${esqueleto(3, 110)}</div>
      <section class="painel-bloco">
        <h2>Convidar influenciadoras</h2>
        <p class="dica">Mande este link para a influenciadora criar a conta dela e receber o link de divulgação.</p>
        <div class="link-app"><code>${esc(linkParceiras())}</code></div>
        <div class="grade-2">
          <button class="btn btn-fantasma" type="button" data-acao="copiar-link-parceiras">${icone('copiar')}Copiar</button>
          <a class="btn btn-fantasma" href="${linkWhats('', '')}" data-acao="whats-parceiras" target="_blank" rel="noopener">${icone('mensagem')}WhatsApp</a>
        </div>
      </section>`);
    try {
      P.divulgacao = await api('divulgacao');
      if (P.aba !== 'divulgacao') return;
      pintarDivulgacao();
    } catch (e) {
      if (P.aba === 'divulgacao') $('#div-lista').innerHTML = erroBloco(e.message);
    }
  }

  function pintarDivulgacao() {
    const { lista, totais, desconto } = P.divulgacao;
    $('#div-resumo').innerHTML = `
      <div class="kpis">
        <div class="kpi destaque"><span>Clientes atendidas por divulgação</span><strong>${totais.atendimentos}</strong><small>${totais.reservas} reservas pelos links · ${totais.visitas} cliques</small></div>
        <div class="kpi"><span>Divulgadoras</span><strong>${lista.length}</strong><small>${lista.filter((d) => d.tipo === 'influenciadora').length} influenciadoras · ${lista.filter((d) => d.tipo === 'cliente').length} clientes</small></div>
        <div class="kpi"><span>Valor gerado</span><strong>${moeda(totais.valor)}</strong><small>atendimentos concluídos com valor</small></div>
      </div>`;
    const visiveis = lista.filter((d) => P.filtroDiv === 'todas' || d.tipo === P.filtroDiv);
    $('#div-lista').innerHTML = visiveis.length ? visiveis.map((d, i) => {
      const m = d.metricas;
      return `<article class="div-linha${d.ativo ? '' : ' pausada'}">
        <span class="div-pos">${i + 1}</span>
        <div class="div-info">
          <div class="div-nome"><b>${esc(d.nome)}</b><span class="chip ${d.tipo === 'cliente' ? 'chip-concluido' : 'chip-confirmado'}">${d.tipo === 'cliente' ? 'Cliente' : 'Influenciadora'}</span>${d.ativo ? '' : '<span class="chip chip-cancelado">Pausada</span>'}</div>
          <small>${d.instagram ? '@' + esc(d.instagram) + ' · ' : ''}${esc(d.codigo)}</small>
          <div class="div-numeros">
            <span><b>${m.atendimentos}</b> atendidas</span><span><b>${m.reservas}</b> reservas</span><span><b>${m.visitas}</b> cliques</span>${m.valor ? `<span><b>${moeda(m.valor)}</b></span>` : ''}
          </div>
          ${d.tipo === 'cliente' && (m.descontos || m.descontosUsados) ? `<p class="div-desc">${icone('joia')}${m.descontos} ${m.descontos === 1 ? 'desconto disponível' : 'descontos disponíveis'} de ${esc(desconto)}%${m.descontosUsados ? ` · ${m.descontosUsados} já usado${m.descontosUsados > 1 ? 's' : ''}` : ''}</p>` : ''}
          <div class="ag-acoes">
            ${m.descontos ? `<button class="btn btn-ouro btn-pequeno" data-acao="usar-desconto" data-id="${esc(d.id)}" data-nome="${esc(d.nome)}">${icone('joia')}Usar desconto</button>` : ''}
            <a class="btn btn-sutil btn-pequeno" href="${linkWhats(d.whatsapp, `Olá, ${primeiroNome(d.nome)}! Aqui é do ${st().nome}.`)}" target="_blank" rel="noopener">${icone('mensagem')}WhatsApp</a>
            <button class="btn btn-sutil btn-pequeno" data-acao="copiar-link-div" data-codigo="${esc(d.codigo)}">${icone('link')}Link</button>
            <label class="linha-interruptor div-ativo"><span><small>${d.ativo ? 'Link ativo' : 'Link pausado'}</small></span><span class="interruptor"><input type="checkbox" data-div-ativo="${esc(d.id)}" ${d.ativo ? 'checked' : ''} aria-label="Link de ${esc(d.nome)} ativo"><i></i></span></label>
          </div>
        </div>
      </article>`;
    }).join('') : `<div class="vazio">${icone('compartilhar')}<h3>Ninguém por aqui ainda</h3><p>Quando uma influenciadora criar conta ou uma cliente pegar o link dela, aparece aqui.</p></div>`;
  }

  async function usarDesconto(id, nome) {
    const pct = P.base.studio.descontoIndicacao || 15;
    if (!await confirmar({ titulo: `Usar o desconto de ${nome}?`, texto: `Marca 1 desconto de ${pct}% como usado neste atendimento.`, ok: 'Usar desconto' })) return;
    try {
      await api('divUsarDesconto', { id });
      toast('Desconto marcado como usado.', 'ok');
      recarregarAba();
    } catch (e) { toast(e.message, 'erro'); }
  }

  // ---------- serviços ----------
  // ---------- feed de trabalhos ----------
  // A foto é reduzida no próprio celular (até 1400 px, JPG) antes de subir: envio rápido e feed leve.
  function comprimirImagem(arquivo, max = 1400, qualidade = 0.82) {
    return new Promise((ok, falhou) => {
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => {
        const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * escala); c.height = Math.round(img.naturalHeight * escala);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', qualidade));
      };
      img.onerror = () => { URL.revokeObjectURL(url); falhou(new Error('Não deu para abrir essa foto. Tente outra.')); };
      img.src = url;
    });
  }

  const htmlBlocoFeed = () => `
    <section class="painel-bloco" id="bloco-feed">
      <div class="bloco-topo"><h2>Feed de trabalhos</h2>
        <label class="btn btn-ouro btn-pequeno">${icone('imagem')}Adicionar foto<input type="file" accept="image/*" id="foto-arquivo" class="sr"></label></div>
      <p class="dica">As fotos aparecem na página inicial do app, com o procedimento e o que foi feito em cada atendimento.</p>
      <div class="feed-admin" id="feed-admin">${esqueleto(1, 90)}</div>
    </section>`;

  async function carregarFeed(forcar) {
    try {
      if (!P.fotos || forcar) P.fotos = await api('fotos');
      pintarFeed();
    } catch (e) { const el = $('#feed-admin'); if (el) el.innerHTML = `<p class="dica">${esc(e.message)}</p>`; }
  }

  function pintarFeed() {
    const el = $('#feed-admin');
    if (!el) return;
    el.innerHTML = P.fotos.length ? P.fotos.map((f) => `
      <button class="feed-admin-item${f.ativo ? '' : ' oculta'}" data-acao="editar-foto" data-id="${esc(f.id)}" aria-label="${esc(f.procedimento)}">
        <img src="${esc(f.url)}" alt="" loading="lazy" data-arquivo="${esc(f.arquivo || '')}">
        <span>${esc(f.procedimento)}</span>
      </button>`).join('') : '<p class="dica">Nenhuma foto ainda. Toque em Adicionar foto.</p>';
  }

  const campoProcedimento = (valor) => `
    <label class="campo"><span>Procedimento</span><input class="entrada" name="procedimento" list="lista-procedimentos" maxlength="80" value="${esc(valor || '')}" placeholder="Ex.: Alongamento em Molde F1"></label>
    <datalist id="lista-procedimentos">${P.base.servicos.map((s) => `<option value="${esc(s.nome)}">`).join('')}</datalist>`;
  const campoDetalhes = (lista) => `
    <label class="campo"><span>O que foi feito <small>um por linha</small></span><textarea class="entrada" name="detalhes" rows="4" placeholder="Encapsulada&#10;Pedrarias&#10;Formato amendoado">${esc((lista || []).join('\n'))}</textarea></label>`;
  const lerDetalhes = (f) => f.detalhes.value.split('\n').map((x) => x.trim()).filter(Boolean);

  async function novaFoto(arquivo) {
    let imagem;
    try { imagem = await comprimirImagem(arquivo); } catch (e) { toast(e.message, 'erro'); return; }
    const folha = abrirFolha({
      titulo: 'Nova foto', subtitulo: 'Feed de trabalhos',
      corpo: `<form class="form-folha" novalidate>
        <img class="foto-previa" src="${imagem}" alt="">
        ${campoProcedimento('')}
        ${campoDetalhes([])}
        <button class="btn btn-ouro btn-bloco" type="submit">${icone('enviar')}Publicar no feed</button>
      </form>`
    });
    const f = $('form', folha.el);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!f.procedimento.value.trim()) { toast('Informe o procedimento.', 'erro'); return; }
      comCarga($('button[type=submit]', f), async () => {
        try {
          const foto = await api('fotoEnviar', { imagem, procedimento: f.procedimento.value.trim(), detalhes: lerDetalhes(f) });
          P.fotos = [foto].concat(P.fotos || []);
          folha.fechar();
          toast('Foto publicada no feed.', 'ok');
          pintarFeed();
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  function editarFoto(id) {
    const foto = (P.fotos || []).find((x) => x.id === id);
    if (!foto) return;
    const folha = abrirFolha({
      titulo: 'Editar foto', subtitulo: 'Feed de trabalhos',
      corpo: `<form class="form-folha" novalidate>
        <img class="foto-previa" src="${esc(foto.url)}" alt="" data-arquivo="${esc(foto.arquivo || '')}">
        ${campoProcedimento(foto.procedimento)}
        ${campoDetalhes(foto.detalhes)}
        <label class="linha-interruptor"><span><b>Visível no app</b><small>Desligada, a foto some do feed sem ser apagada</small></span><span class="interruptor"><input type="checkbox" name="ativo" ${foto.ativo ? 'checked' : ''}><i></i></span></label>
        <button class="btn btn-ouro btn-bloco" type="submit">Salvar</button>
        <button class="btn btn-texto texto-perigo" type="button" data-excluir-foto>Excluir foto</button>
      </form>`
    });
    const f = $('form', folha.el);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      comCarga($('button[type=submit]', f), async () => {
        try {
          P.fotos = await api('fotoAtualizar', { id, procedimento: f.procedimento.value.trim(), detalhes: lerDetalhes(f), ativo: f.ativo.checked });
          folha.fechar();
          toast('Foto atualizada.', 'ok');
          pintarFeed();
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
    $('[data-excluir-foto]', f).addEventListener('click', async () => {
      folha.fechar();
      if (!await confirmar({ titulo: 'Excluir esta foto?', texto: 'Ela sai do feed e vai para a lixeira do Drive.', ok: 'Excluir', perigo: true })) return;
      try { P.fotos = await api('fotoExcluir', { id }); toast('Foto excluída.', 'ok'); pintarFeed(); } catch (err) { toast(err.message, 'erro'); }
    });
  }

  function abaServicos() {
    abaServicosLista();
    $('#conteudo').insertAdjacentHTML('afterbegin', htmlBlocoFeed());
    $('#foto-arquivo').addEventListener('change', (e) => {
      const arquivo = e.target.files && e.target.files[0];
      e.target.value = '';
      if (arquivo) novaFoto(arquivo);
    });
    carregarFeed();
  }

  function abaServicosLista() {
    const lista = P.base.servicos;
    const grupos = [];
    lista.forEach((s, i) => {
      let g = grupos.find((x) => x.nome === s.categoria);
      if (!g) grupos.push(g = { nome: s.categoria, itens: [] });
      g.itens.push(Object.assign({ i }, s));
    });
    pintar(`
      <div class="intro-linha"><p class="intro-aba">O que aparece no app das clientes. Desligue um serviço para escondê-lo sem apagar.</p>
        <button class="btn btn-ouro btn-pequeno" data-acao="editar-servico" data-i="-1">${icone('mais')}Novo serviço</button></div>
      ${grupos.map((g) => `
        <section class="painel-bloco">
          <h2>${esc(g.nome)}</h2>
          <ul class="lista-servicos-adm">${g.itens.map((s) => `
            <li class="${s.ativo ? '' : 'inativo'}">
              <button class="srv-corpo" data-acao="editar-servico" data-i="${s.i}">
                <b>${esc(s.nome)}</b><small>${moeda(s.preco)} · ${duracaoTexto(s.duracao)}${s.complementos && s.complementos.length ? ` · ${s.complementos.length} ${s.complementos.length === 1 ? 'complemento' : 'complementos'}` : ''}</small>
              </button>
              <span class="interruptor" title="${s.ativo ? 'Visível no app' : 'Escondido no app'}"><input type="checkbox" data-alternar-servico="${s.i}" ${s.ativo ? 'checked' : ''} aria-label="Mostrar ${esc(s.nome)} no app"><i></i></span>
            </li>`).join('')}</ul>
        </section>`).join('')}`);
  }

  async function salvarServicos(lista, msg) {
    const anterior = P.base.servicos;
    P.base.servicos = lista;
    try {
      P.base.servicos = await api('salvarServicos', { lista });
      toast(msg || 'Serviços salvos.', 'ok');
      return true;
    } catch (e) {
      P.base.servicos = anterior;
      toast(e.message, 'erro');
      return false;
    } finally {
      if (P.aba === 'servicos') abaServicos();
    }
  }

  function folhaServico(i) {
    const novo = i < 0;
    const s = novo ? { nome: '', categoria: '', descricao: '', preco: '', duracao: 60, ativo: true, complementos: [], maxComplementos: 0 } : P.base.servicos[i];
    const categorias = [...new Set(P.base.servicos.map((x) => x.categoria))];
    const folha = abrirFolha({
      titulo: novo ? 'Novo serviço' : 'Editar serviço', subtitulo: novo ? '' : s.categoria,
      corpo: `<form class="form-folha" novalidate>
        <label class="campo"><span>Nome</span><input class="entrada" name="nome" maxlength="80" value="${esc(s.nome)}" required></label>
        <label class="campo"><span>Categoria</span><input class="entrada" name="categoria" list="lista-categorias" maxlength="40" value="${esc(s.categoria)}" placeholder="Ex.: ${esc(categorias[0] || 'Principais')}"></label>
        <datalist id="lista-categorias">${categorias.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
        <label class="campo"><span>Descrição <small>aparece para a cliente</small></span><textarea class="entrada" name="descricao" maxlength="240">${esc(s.descricao)}</textarea></label>
        <div class="grade-2">
          <label class="campo"><span>Valor (R$)</span><input class="entrada" name="preco" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(s.preco)}"></label>
          <label class="campo"><span>Duração (min)</span><input class="entrada" name="duracao" type="number" inputmode="numeric" min="5" max="600" step="5" value="${esc(s.duracao)}"></label>
        </div>
        <fieldset class="campo bloco-complementos">
          <span>Complementos inclusos <small>sem custo extra, a cliente escolhe na reserva</small></span>
          <textarea class="entrada" name="complementos" rows="5" maxlength="1800" placeholder="Um por linha, por exemplo:&#10;Opção 1&#10;Opção 2">${esc((s.complementos || []).join('\n'))}</textarea>
          <label class="campo"><span>Quantos ela pode escolher <small>0 = quantos quiser</small></span>
            <input class="entrada" name="maxComplementos" type="number" inputmode="numeric" min="0" max="30" step="1" value="${esc(s.maxComplementos || 0)}"></label>
          <p class="dica">Deixe em branco se o serviço não tiver complementos.</p>
        </fieldset>
        <label class="linha-interruptor"><span><b>Visível no app</b><small>Desligado, o serviço some do menu das clientes</small></span><span class="interruptor"><input type="checkbox" name="ativo" ${s.ativo ? 'checked' : ''}><i></i></span></label>
        <button class="btn btn-ouro btn-bloco" type="submit">Salvar serviço</button>
        ${novo ? '' : `<div class="grade-2">
          <button class="btn btn-sutil" type="button" data-mover="-1">${icone('cima')}Subir</button>
          <button class="btn btn-sutil" type="button" data-mover="1">${icone('baixo')}Descer</button>
        </div>
        <button class="btn btn-texto texto-perigo" type="button" data-excluir>Excluir serviço</button>`}
      </form>`
    });
    const f = $('form', folha.el);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const item = {
        id: s.id || '', nome: f.nome.value.trim(), categoria: f.categoria.value.trim() || 'Serviços', descricao: f.descricao.value.trim(),
        preco: Number(f.preco.value || 0), duracao: Number(f.duracao.value || 0), ativo: f.ativo.checked,
        complementos: f.complementos.value.split('\n').map((x) => x.trim()).filter(Boolean),
        maxComplementos: Number(f.maxComplementos.value || 0)
      };
      if (!item.nome) { toast('Dê um nome ao serviço.', 'erro'); return; }
      if (!(item.duracao >= 5)) { toast('Informe a duração em minutos.', 'erro'); return; }
      const lista = P.base.servicos.slice();
      if (novo) {
        // novo serviço entra no fim da sua categoria
        const ultimo = lista.map((x) => x.categoria).lastIndexOf(item.categoria);
        lista.splice(ultimo >= 0 ? ultimo + 1 : lista.length, 0, item);
      } else lista[i] = item;
      comCarga($('button[type=submit]', f), async () => { if (await salvarServicos(lista, 'Serviço salvo.')) folha.fechar(); });
    });
    if (novo) return;
    $$('[data-mover]', f).forEach((b) => b.addEventListener('click', async () => {
      const lista = P.base.servicos.slice(), j = i + Number(b.dataset.mover);
      if (j < 0 || j >= lista.length) return;
      [lista[i], lista[j]] = [lista[j], lista[i]];
      folha.fechar();
      salvarServicos(lista, 'Ordem atualizada.');
    }));
    $('[data-excluir]', f).addEventListener('click', async () => {
      folha.fechar();
      if (!await confirmar({ titulo: `Excluir ${s.nome}?`, texto: 'Reservas antigas continuam com o nome do serviço. Se for só uma pausa, prefira desligar.', ok: 'Excluir', perigo: true })) return;
      salvarServicos(P.base.servicos.filter((_, k) => k !== i), 'Serviço excluído.');
    });
  }

  // ---------- ajustes ----------
  const NOMES_FUSO = {
    'America/Sao_Paulo': 'Brasília (SP, RJ, MG, Sul, GO, DF)', 'America/Fortaleza': 'Nordeste e Pará (mesmo horário de Brasília)',
    'America/Manaus': 'Amazonas, RR, RO (1h a menos)', 'America/Cuiaba': 'Mato Grosso e MS (1h a menos)',
    'America/Rio_Branco': 'Acre (2h a menos)', 'America/Noronha': 'Fernando de Noronha (1h a mais)'
  };

  function abaAjustes() {
    const s = st(), hs = P.base.horarios, tipos = P.base.tipos || {};
    const ordem = [1, 2, 3, 4, 5, 6, 0];
    const campo = (k, rotulo, extra = '', dica = '') => `<label class="campo"><span>${rotulo}${dica ? ` <small>${dica}</small>` : ''}</span><input class="entrada" name="${k}" value="${esc(s[k])}" ${extra}></label>`;
    const modo = s.modoPagamento;
    P.logo = s.logo || '';
    pintar(`
      <form id="form-ajustes" class="ajustes" novalidate>
        <section class="painel-bloco">
          ${botaoInstalar(`${st().nome} · Painel`, 'Instalar o painel no celular', 'btn btn-fantasma btn-bloco')}
          <h2>Link do app das clientes</h2>
          <p class="dica">Coloque na bio do Instagram e mande para as clientes.</p>
          <div class="link-app"><code>${esc(linkAppBase())}</code></div>
          <div class="grade-2">
            <button class="btn btn-fantasma" type="button" data-acao="copiar-link-app">${icone('copiar')}Copiar</button>
            <button class="btn btn-fantasma" type="button" data-acao="compartilhar-app">${icone('compartilhar')}Compartilhar</button>
          </div>
        </section>

        <section class="painel-bloco">
          <h2>Marca</h2>
          <div class="marca-editor">
            <div class="marca-previa" id="marca-previa">${Tema.marca(s)}</div>
            <div class="marca-botoes">
              <label class="btn btn-fantasma btn-pequeno">${icone('mais')}Enviar logo<input type="file" id="logo-arquivo" accept="image/png,image/jpeg,image/webp" hidden></label>
              <button class="btn btn-sutil btn-pequeno" type="button" data-acao="tirar-logo"${s.logo ? '' : ' hidden'}>Usar só o nome</button>
              <p class="dica">PNG com fundo transparente fica melhor. A imagem é reduzida sozinha.</p>
            </div>
          </div>
          ${campo('nome', 'Nome do studio', 'maxlength="60"')}
          ${campo('slogan', 'Frase acima da manchete', 'maxlength="80"')}
          ${campo('manchete', 'Manchete da página inicial', 'maxlength="80"', 'as últimas palavras ficam em destaque')}
          <label class="campo"><span>Tipo de studio</span><select class="entrada" name="tipo">${Object.entries(tipos).map(([k, t]) => `<option value="${k}" ${s.tipo === k ? 'selected' : ''}>${esc(t.rotulo)}</option>`).join('')}</select></label>
          <p class="dica">O tipo ajusta os textos de ajuda para as clientes. Para trocar também os serviços e as cores pelo modelo do tipo, use o botão abaixo.</p>
          <button class="btn btn-sutil" type="button" data-acao="aplicar-modelo">${icone('atualizar')}Aplicar o modelo deste tipo</button>
          <div class="cores">
            <p class="rotulo">Cores</p>
            <div class="paletas">${Object.entries(tipos).map(([k, t]) => `<button type="button" class="paleta" data-acao="paleta" data-tipo="${k}" title="${esc(t.rotulo)}" style="--p1:${t.cores.fundo};--p2:${t.cores.destaque};--p3:${t.cores.apoio}"><i></i><i></i><i></i><span>${esc(t.nome)}</span></button>`).join('')}</div>
            <div class="grade-3">
              <label class="campo"><span>Fundo</span><input class="entrada cor" type="color" name="corFundo" value="${esc(s.corFundo)}"></label>
              <label class="campo"><span>Destaque</span><input class="entrada cor" type="color" name="corDestaque" value="${esc(s.corDestaque)}"></label>
              <label class="campo"><span>Apoio</span><input class="entrada cor" type="color" name="corApoio" value="${esc(s.corApoio)}"></label>
            </div>
          </div>
          <div class="grade-2">
            <label class="campo"><span>Estilo das letras</span><select class="entrada" name="estiloLetra"><option value="elegante" ${s.estiloLetra !== 'moderno' ? 'selected' : ''}>Elegante (serifada)</option><option value="moderno" ${s.estiloLetra === 'moderno' ? 'selected' : ''}>Moderno (sem serifa)</option></select></label>
            <label class="linha-interruptor"><span><b>Brilhos no fundo</b><small>Pontinhos de luz discretos</small></span><span class="interruptor"><input type="checkbox" name="brilhos" ${s.brilhos ? 'checked' : ''}><i></i></span></label>
          </div>
          <p class="dica">As cores mudam aqui na hora, para você ver. Só valem para as clientes depois de salvar.</p>
        </section>

        <section class="painel-bloco">
          <h2>Contato</h2>
          <div class="grade-2">
            <label class="campo"><span>WhatsApp do studio</span><input class="entrada" name="whatsapp" type="tel" inputmode="tel" value="${esc(mascaraFone(s.whatsapp))}"></label>
            ${campo('instagram', 'Instagram', 'maxlength="40" placeholder="seustudio"', 'sem @')}
          </div>
          ${campo('endereco', 'Endereço', 'maxlength="160" placeholder="Rua, número, bairro, cidade"', 'opcional')}
          ${campo('mapa', 'Link do Google Maps', 'maxlength="160" placeholder="https://maps.app.goo.gl/..."', 'opcional')}
        </section>

        <section class="painel-bloco">
          <h2>Pagamento</h2>
          <div class="opcoes-modo">
            ${[['sinal', 'Sinal por Pix', 'A cliente paga uma parte para garantir o horário e envia o comprovante no WhatsApp.'],
              ['sem', 'Sem sinal', 'Mostra os valores. A cliente paga tudo no dia do atendimento.'],
              ['orcamento', 'Orçamento', 'Esconde os valores. O preço é combinado na conversa pelo WhatsApp.']].map(([v, n, d]) => `
              <label class="opcao-modo"><input type="radio" name="modoPagamento" value="${v}" ${modo === v ? 'checked' : ''}><span><b>${n}</b><small>${d}</small></span></label>`).join('')}
          </div>
          <div data-so-modo="sinal"${modo === 'sinal' ? '' : ' hidden'}>
            <div class="grade-2">
              ${campo('sinalPct', 'Sinal (%)', 'type="number" min="1" max="100" step="1" inputmode="numeric"')}
              ${campo('prazoSinalHoras', 'Prazo para o sinal (h)', 'type="number" min="1" max="168" inputmode="numeric"')}
            </div>
            <div class="grade-2">
              ${campo('pixChave', 'Chave Pix', 'maxlength="80"')}
              <label class="campo"><span>Tipo da chave</span><select class="entrada" name="pixTipo">${Object.entries(TIPOS_PIX).map(([k, v]) => `<option value="${k}" ${s.pixTipo === k ? 'selected' : ''}>${maiuscula(v)}</option>`).join('')}</select></label>
            </div>
            <div class="grade-2">
              ${campo('pixNome', 'Nome do recebedor', 'maxlength="25"', 'até 25 letras')}
              ${campo('pixCidade', 'Cidade do recebedor', 'maxlength="15"')}
            </div>
            <p class="dica">O nome e a cidade entram no Pix copia e cola. Use o nome do titular da conta, sem acentos.</p>
          </div>
          <label class="linha-interruptor" data-so-modo="sem"${modo === 'sem' ? '' : ' hidden'}><span><b>Confirmar sozinho</b><small>A reserva feita pelo app já nasce confirmada, sem você precisar aprovar</small></span><span class="interruptor"><input type="checkbox" name="confirmarAuto" ${s.confirmarAuto ? 'checked' : ''}><i></i></span></label>
        </section>

        <section class="painel-bloco">
          <h2>Agenda</h2>
          <div class="grade-3">
            <label class="campo"><span>Intervalo</span><select class="entrada" name="intervalo">${[15, 20, 30, 45, 60].map((v) => `<option value="${v}" ${Number(s.intervalo) === v ? 'selected' : ''}>${v} min</option>`).join('')}</select></label>
            ${campo('antecedenciaHoras', 'Antecedência (h)', 'type="number" min="0" max="72" inputmode="numeric"')}
            ${campo('diasAgenda', 'Agenda aberta (dias)', 'type="number" min="7" max="120" inputmode="numeric"')}
          </div>
          <div class="grade-2">
            ${campo('inicioAtendimento', 'Começar a atender em', 'type="date"', 'vazio = já atende')}
            ${campo('maxPorDia', 'Atendimentos por dia', 'type="number" min="0" max="20" inputmode="numeric"', '0 = sem limite')}
          </div>
          <div class="grade-2">
            ${campo('descontoIndicacao', 'Desconto por indicação (%)', 'type="number" min="0" max="100" inputmode="numeric"', 'para clientes que indicam')}
            <label class="campo"><span>Fuso horário</span><select class="entrada" name="fuso">${Object.entries(NOMES_FUSO).map(([k, v]) => `<option value="${k}" ${s.fuso === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
          </div>
          <div class="horarios-semana">
            <div class="hs-cab"><span>Dia</span><span>Abre</span><span>Fecha</span><span>Pausa</span><span>Volta</span></div>
            ${ordem.map((d) => { const h = hs[d]; return `
              <div class="hs-linha${h.aberto ? '' : ' fechado'}" data-dia="${d}">
                <label class="hs-dia"><span class="interruptor"><input type="checkbox" name="aberto-${d}" ${h.aberto ? 'checked' : ''}><i></i></span>${SEMANA_CURTA[d]}</label>
                <input class="entrada" type="time" name="inicio-${d}" value="${esc(h.inicio)}" aria-label="Abre ${SEMANA[d]}">
                <input class="entrada" type="time" name="fim-${d}" value="${esc(h.fim)}" aria-label="Fecha ${SEMANA[d]}">
                <input class="entrada" type="time" name="pausaInicio-${d}" value="${esc(h.pausaInicio)}" aria-label="Pausa ${SEMANA[d]}">
                <input class="entrada" type="time" name="pausaFim-${d}" value="${esc(h.pausaFim)}" aria-label="Volta da pausa ${SEMANA[d]}">
              </div>`; }).join('')}
          </div>
          <p class="dica">Deixe a pausa em branco se não houver intervalo de almoço.</p>
        </section>

        <section class="painel-bloco">
          <h2>Agenda das parcerias</h2>
          <p class="dica">Horário em que as influenciadoras podem agendar pela área de parceiras, sem custo. Folgas e feriados valem para todas.</p>
          <div class="grade-3">
            ${campo('parceriaInicio', 'Começa', 'type="time" step="1800"')}
            ${campo('parceriaFim', 'Termina', 'type="time" step="1800"')}
            ${campo('parceriaAntecedenciaHoras', 'Antecedência (h)', 'type="number" min="0" max="168" inputmode="numeric"')}
          </div>
          <div class="dias-parceria" role="group" aria-label="Dias das parcerias">${[1, 2, 3, 4, 5, 6, 0].map((d) => `
            <label class="chip-dia"><input type="checkbox" name="parceriaDia" value="${d}" ${String(s.parceriaDias || '').split(',').includes(String(d)) ? 'checked' : ''}><span>${SEMANA_CURTA[d]}</span></label>`).join('')}</div>
        </section>

        <section class="painel-bloco">
          <h2>Folgas e feriados</h2>
          <ul class="lista-folgas" id="lista-folgas"></ul>
          <div class="folga-nova">
            <input class="entrada" type="date" id="folga-data" min="${hoje()}" aria-label="Data da folga">
            <input class="entrada" id="folga-motivo" maxlength="80" placeholder="Motivo (opcional)" aria-label="Motivo">
            <button class="btn btn-sutil" type="button" data-acao="add-folga">${icone('mais')}Adicionar</button>
          </div>
        </section>

        <section class="painel-bloco">
          <h2>Textos do app</h2>
          <label class="campo"><span>Apresentação</span><textarea class="entrada" name="boasVindas" maxlength="400">${esc(s.boasVindas)}</textarea></label>
          <label class="campo"><span>Política de remarcação${modo === 'sinal' ? ' e sinal' : ''}</span><textarea class="entrada" name="politica" maxlength="1200" rows="6">${esc(s.politica)}</textarea></label>
        </section>

        <div class="salvar-fixo"><button class="btn btn-ouro btn-bloco" type="submit">${icone('check')}Salvar ajustes</button></div>
      </form>

      ${CONEXAO.motor ? blocoContaMotor() : `      <section class="painel-bloco">
        <h2>Senha do painel</h2>
        <form id="form-senha" class="form-folha" novalidate>
          <div class="grade-2">
            <label class="campo"><span>Senha atual</span><input class="entrada" type="password" name="atual" autocomplete="current-password"></label>
            <label class="campo"><span>Nova senha</span><input class="entrada" type="password" name="nova" autocomplete="new-password" minlength="6"></label>
          </div>
          <button class="btn btn-fantasma" type="submit">${icone('cadeado')}Trocar senha</button>
        </form>
        <p class="dica">Esqueceu a senha? Abra a sua planilha e use o menu Agenda do Studio &gt; Redefinir senha do painel.</p>
      </section>`}

      ${CONEXAO.motor ? '' : `<section class="painel-bloco">
        <h2>Conexão</h2>
        ${API.demo ? `<p class="dica">Este painel está em modo demonstração: nada é salvo na sua planilha.</p>
          <button class="btn btn-ouro" type="button" data-acao="ligar">${icone('link')}Ligar o sistema na minha planilha</button>`
        : `<p class="dica">Ligado à sua planilha. ${CONEXAO.fixo ? 'O endereço do servidor está no arquivo js/config.js.' : 'O endereço do servidor vai junto nos links do app.'} Versão ${esc(P.base.versao || '')}.</p>
          ${CONEXAO.fixo ? '' : `<button class="btn btn-sutil" type="button" data-acao="desligar">${icone('sair')}Desligar este aparelho</button>`}`}
      </section>`}
      ${API.demo ? `<section class="painel-bloco"><h2>Demonstração</h2><p class="dica">Volta aos dados de exemplo. Escolha o tipo de studio para ver como fica.</p>
        <div class="paletas">${Object.entries(tipos).map(([k, t]) => `<button type="button" class="paleta" data-acao="reiniciar-demo" data-tipo="${k}" style="--p1:${t.cores.fundo};--p2:${t.cores.destaque};--p3:${t.cores.apoio}"><i></i><i></i><i></i><span>${esc(t.nome)}</span></button>`).join('')}</div></section>` : ''}`);

    P.folgas = P.base.bloqueios.slice();
    pintarFolgas();
    const f = $('#form-ajustes');
    f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraFone(f.whatsapp.value); });
    const previa = () => {
      Tema.aplicar(Object.assign({}, st(), { corFundo: f.corFundo.value, corDestaque: f.corDestaque.value, corApoio: f.corApoio.value, estiloLetra: f.estiloLetra.value, brilhos: f.brilhos.checked, logo: P.logo }));
      $('#marca-previa').innerHTML = Tema.marca(Object.assign({}, st(), { nome: f.nome.value || st().nome, logo: P.logo }));
      $('[data-acao="tirar-logo"]').hidden = !P.logo;
    };
    f.addEventListener('input', (e) => { if (['corFundo', 'corDestaque', 'corApoio', 'nome'].includes(e.target.name)) previa(); });
    f.addEventListener('change', (e) => {
      const m = /^aberto-(\d)$/.exec(e.target.name || '');
      if (m) $(`.hs-linha[data-dia="${m[1]}"]`).classList.toggle('fechado', !e.target.checked);
      if (['estiloLetra', 'brilhos'].includes(e.target.name)) previa();
      if (e.target.name === 'modoPagamento') $$('[data-so-modo]', f).forEach((el) => { el.hidden = el.dataset.soModo !== e.target.value; });
    });
    $('#logo-arquivo').addEventListener('change', async (e) => {
      const arq = e.target.files[0];
      if (!arq) return;
      try { P.logo = await reduzirImagem(arq); previa(); toast('Logo carregada. Toque em Salvar ajustes para valer.'); } catch (err) { toast(err.message, 'erro'); }
      e.target.value = '';
    });
    P.previaAjustes = previa;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const studio = {};
      ['nome', 'slogan', 'manchete', 'tipo', 'corFundo', 'corDestaque', 'corApoio', 'estiloLetra', 'whatsapp', 'instagram', 'endereco', 'mapa',
        'pixChave', 'pixTipo', 'pixNome', 'pixCidade', 'sinalPct', 'prazoSinalHoras', 'intervalo', 'antecedenciaHoras', 'diasAgenda',
        'inicioAtendimento', 'maxPorDia', 'descontoIndicacao', 'fuso', 'boasVindas', 'politica',
        'parceriaInicio', 'parceriaFim', 'parceriaAntecedenciaHoras'].forEach((k) => { studio[k] = f[k].value.trim(); });
      studio.parceriaDias = $$('input[name=parceriaDia]:checked', f).map((x) => x.value).join(',');
      studio.modoPagamento = (f.querySelector('input[name=modoPagamento]:checked') || {}).value || 'sinal';
      studio.confirmarAuto = f.confirmarAuto.checked;
      studio.brilhos = f.brilhos.checked;
      studio.logo = P.logo;
      studio.whatsapp = soDigitos(studio.whatsapp);
      const horarios = [0, 1, 2, 3, 4, 5, 6].map((d) => ({
        dia: d, aberto: f[`aberto-${d}`].checked, inicio: f[`inicio-${d}`].value, fim: f[`fim-${d}`].value,
        pausaInicio: f[`pausaInicio-${d}`].value, pausaFim: f[`pausaFim-${d}`].value
      }));
      comCarga($('button[type=submit]', f), async () => {
        try {
          const antes = st().modoPagamento;
          P.base = await api('salvarAjustes', { studio, horarios, bloqueios: P.folgas });
          aplicarModoPainel();
          gravarLocal(CONEXAO.chave('marca'), { nome: st().nome, logo: st().logo });
          try { localStorage.removeItem(CONEXAO.chave('vitrine')); } catch { /* sem armazenamento */ }
          montarCasca(); irAba('ajustes');
          toast(antes !== st().modoPagamento ? 'Ajustes salvos. A forma de pagamento nova vale para as próximas reservas.' : 'Ajustes salvos.', 'ok');
        } catch (err) { toast(err.message, 'erro'); }
      });
    });

    const fend = $('#form-endereco');
    if (fend) fend.addEventListener('submit', (e) => {
      e.preventDefault();
      const novo = limparEndereco(fend.endereco.value);
      if (novo === M.studio.endereco) { toast('Esse já é o endereço da sua agenda.'); return; }
      comCarga($('button', fend), async () => {
        try {
          const r = await api('trocarEndereco', { endereco: novo });
          M.studio = Object.assign({}, M.studio, r);
          fend.endereco.value = r.endereco;
          toast(`Endereço trocado. Link novo: ${r.link}`, 'ok');
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
    const fs = $('#form-senha');
    if (fs) fs.addEventListener('submit', (e) => {
      e.preventDefault();
      if (fs.nova.value.length < 6) { toast('A nova senha precisa de pelo menos 6 caracteres.', 'erro'); return; }
      comCarga($('button', fs), async () => {
        try {
          const r = await api('trocarSenha', { atual: fs.atual.value, nova: fs.nova.value });
          P.token = r.token; gravarLocal(CH_TOKEN, r.token);
          fs.reset();
          toast('Senha alterada. Outros aparelhos vão precisar entrar de novo.', 'ok');
        } catch (err) { toast(err.message, 'erro'); }
      });
    });
  }

  // Reduz a logo para no máximo 320 px e devolve em WEBP (ou PNG), pequena o bastante para caber na planilha.
  function reduzirImagem(arquivo) {
    return new Promise((ok, falhou) => {
      if (!/^image\/(png|jpeg|webp)$/.test(arquivo.type)) { falhou(new Error('Use uma imagem PNG, JPG ou WEBP.')); return; }
      if (arquivo.size > 8 * 1024 * 1024) { falhou(new Error('Imagem grande demais. Use uma de até 8 MB.')); return; }
      // Lida como data: (a política de segurança da página não aceita blob:).
      const leitor = new FileReader(), img = new Image();
      leitor.onerror = () => falhou(new Error('Não deu para abrir essa imagem.'));
      leitor.onload = () => { img.src = leitor.result; };
      img.onload = () => {
        for (const lado of [320, 256, 200, 160]) {
          const k = Math.min(1, lado / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          for (const q of [0.9, 0.75, 0.6]) {
            let d = c.toDataURL('image/webp', q);
            if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png');
            if (d.length <= 46000) { ok(d); return; }
          }
        }
        falhou(new Error('Essa imagem é detalhada demais. Tente uma versão mais simples da logo.'));
      };
      img.onerror = () => falhou(new Error('Não deu para abrir essa imagem.'));
      leitor.readAsDataURL(arquivo);
    });
  }

  async function aplicarModeloTipo() {
    const f = $('#form-ajustes'), tipo = f.tipo.value, t = (P.base.tipos || {})[tipo];
    if (!t) return;
    const ok = await confirmar({
      titulo: `Aplicar o modelo de ${t.rotulo.toLowerCase()}?`,
      texto: 'Troca a lista de serviços, as cores, a manchete e os textos pelo modelo deste tipo. As reservas e as clientes continuam como estão.',
      ok: 'Aplicar modelo'
    });
    if (!ok) return;
    try {
      const s = st();
      P.base = await api('instalar', { tipo, nome: s.nome, whatsapp: s.whatsapp || '', modoPagamento: s.modoPagamento, sinalPct: s.sinalPct, pixChave: s.pixChave, pixTipo: s.pixTipo, pixNome: s.pixNome, pixCidade: s.pixCidade, confirmarAuto: s.confirmarAuto });
      aplicarModoPainel();
      try { localStorage.removeItem(CONEXAO.chave('vitrine')); } catch { /* sem armazenamento */ }
      montarCasca(); irAba('ajustes');
      toast('Modelo aplicado. Confira os serviços e os valores na aba Serviços.', 'ok');
    } catch (e) { toast(e.message, 'erro'); }
  }

  // ---------- integrações ----------
  async function abaIntegracoes() {
    pintar(`<p class="intro-aba">Ligue a agenda a outros sistemas: um CRM, uma automação (n8n, Make, Zapier) ou o seu site.</p><div id="integ">${esqueleto(2, 160)}</div>`);
    try {
      P.integ = await api('integracoes');
      if (P.aba === 'integracoes') pintarIntegracoes();
    } catch (e) {
      if (P.aba === 'integracoes') $('#integ').innerHTML = erroBloco(e.message);
    }
  }

  function pintarIntegracoes() {
    const g = P.integ, url = API.demo ? 'https://script.google.com/macros/s/SEU-ENDERECO/exec' : CONEXAO.url;
    const chave = g.chaveApi;
    const exemplo = JSON.stringify({ acao: 'agendaStudio', chaveApi: chave || 'SUA_CHAVE', dados: { de: hoje(), ate: somarDias(hoje(), 6) } });
    $('#integ').innerHTML = `
      <section class="painel-bloco">
        <div class="bloco-topo"><h2>Webhooks de saída</h2><button class="btn btn-ouro btn-pequeno" data-acao="webhook-editar" data-id="">${icone('mais')}Novo webhook</button></div>
        <p class="dica">A cada evento escolhido, a agenda envia os dados da reserva (em JSON, por POST) para o endereço que você cadastrar.${API.demo ? ' Na demonstração o envio é simulado.' : ''}</p>
        ${g.webhooks.length ? `<ul class="lista-webhooks">${g.webhooks.map((w) => `
          <li class="${w.ativo ? '' : 'inativo'}">
            <button class="srv-corpo" data-acao="webhook-editar" data-id="${esc(w.id)}"><b>${esc(w.nome || w.url.replace(/^https:\/\//, '').slice(0, 40))}</b><small>${w.eventos.map((e) => esc(g.eventos[e] || e)).join(' · ')}</small></button>
            <button class="btn btn-sutil btn-pequeno" data-acao="webhook-testar" data-id="${esc(w.id)}">${icone('enviar')}Testar</button>
          </li>`).join('')}</ul>` : `<div class="vazio">${icone('link')}<h3>Nenhum webhook</h3><p>Cadastre um endereço para avisar outro sistema quando uma reserva for criada, confirmada ou cancelada.</p></div>`}
        <details class="detalhe-tecnico"><summary>Como conferir que o aviso veio da sua agenda</summary>
          <p class="dica">Cada envio leva o cabeçalho <code>X-Agenda-Evento</code> com o nome do evento e <code>X-Agenda-Assinatura</code> com <code>sha256=</code> seguido do HMAC-SHA256 do corpo, feito com este segredo:</p>
          <div class="link-app"><code>${esc(g.segredoAssinatura)}</code></div>
        </details>
        ${g.log.length ? `<h3 class="sub-bloco">Últimos envios</h3><ul class="lista-log">${g.log.slice(0, 10).map((l) => `
          <li><span class="chip ${l.ok ? 'chip-confirmado' : 'chip-faltou'}">${l.simulado ? 'Simulado' : l.status || 'Falhou'}</span><span>${esc(g.eventos[l.evento] || (l.evento === 'teste' ? 'Teste de envio' : l.evento))}<small>${esc(l.url)} · ${esc(String(l.em).replace('T', ' ').slice(0, 16))}</small></span></li>`).join('')}</ul>` : ''}
      </section>

      <section class="painel-bloco">
        <h2>Chave de API (entrada)</h2>
        <p class="dica">Com a chave, outro sistema consegue ler a agenda, criar reservas e mudar o status, sem a senha do painel. Guarde-a como uma senha.</p>
        ${chave ? `<div class="link-app chave-api"><code id="chave-api" data-oculta="1">${'•'.repeat(24)}</code></div>
          <div class="grade-3">
            <button class="btn btn-fantasma btn-pequeno" data-acao="chave-mostrar">${icone('olho')}Mostrar</button>
            <button class="btn btn-fantasma btn-pequeno" data-acao="chave-copiar">${icone('copiar')}Copiar</button>
            <button class="btn btn-sutil btn-pequeno" data-acao="chave-gerar">${icone('atualizar')}Trocar</button>
          </div>
          <button class="btn btn-texto texto-perigo" data-acao="chave-apagar">Desligar a chave</button>`
        : `<button class="btn btn-ouro" data-acao="chave-gerar">${icone('cadeado')}Gerar chave de API</button>`}
        <details class="detalhe-tecnico"><summary>Como usar</summary>
          <p class="dica">Envie um POST para o endereço do servidor com o corpo em JSON:</p>
          <div class="link-app"><code>${esc(url)}</code></div>
          <pre class="codigo">${esc(exemplo)}</pre>
          <p class="dica">Ações liberadas: ${g.acoesApi.map((a) => `<code>${esc(a)}</code>`).join(', ')}. A resposta vem como <code>{"ok": true, "dados": ...}</code>. Detalhes no guia de integrações que acompanha o sistema.</p>
        </details>
      </section>

      <section class="painel-bloco">
        <h2>Botão de reserva para o seu site</h2>
        <p class="dica">Cole este código no seu site ou link na bio para abrir a agenda.</p>
        <pre class="codigo">${esc(`<a href="${linkAppBase()}" target="_blank" rel="noopener">Reservar horário</a>`)}</pre>
        <button class="btn btn-fantasma btn-pequeno" data-acao="copiar-botao">${icone('copiar')}Copiar código</button>
      </section>`;
    entrarTela($('#integ'), 0);
  }

  function folhaWebhook(id) {
    const g = P.integ, w = g.webhooks.find((x) => x.id === id) || { id: '', nome: '', url: '', eventos: ['reserva.criada'], ativo: true };
    const folha = abrirFolha({
      titulo: id ? 'Editar webhook' : 'Novo webhook',
      corpo: `<form class="form-folha" novalidate>
        <label class="campo"><span>Nome <small>só para você reconhecer</small></span><input class="entrada" name="nome" maxlength="40" value="${esc(w.nome)}" placeholder="Ex.: Meu CRM"></label>
        <label class="campo"><span>Endereço (URL)</span><input class="entrada" name="url" type="url" maxlength="500" value="${esc(w.url)}" placeholder="https://..."></label>
        <fieldset class="campo"><span>Eventos</span><div class="chips-servicos">${Object.entries(g.eventos).map(([k, n]) => `<label class="chip-escolha"><input type="checkbox" name="evento" value="${k}" ${w.eventos.includes(k) ? 'checked' : ''}><span>${esc(n)}<small>${k}</small></span></label>`).join('')}</div></fieldset>
        <label class="linha-interruptor"><span><b>Ativo</b><small>Desligado, nada é enviado</small></span><span class="interruptor"><input type="checkbox" name="ativo" ${w.ativo ? 'checked' : ''}><i></i></span></label>
        <button class="btn btn-ouro btn-bloco" type="submit">Salvar webhook</button>
        ${id ? '<button class="btn btn-texto texto-perigo" type="button" data-excluir>Excluir webhook</button>' : ''}
      </form>`
    });
    const f = $('form', folha.el);
    const salvar = async (lista, msg) => {
      try { P.integ = await api('salvarWebhooks', { lista }); folha.fechar(); toast(msg, 'ok'); pintarIntegracoes(); } catch (e) { toast(e.message, 'erro'); }
    };
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const item = { id: w.id, nome: f.nome.value.trim(), url: f.url.value.trim(), eventos: $$('input[name=evento]:checked', f).map((i) => i.value), ativo: f.ativo.checked };
      const lista = g.webhooks.filter((x) => x.id !== w.id).concat(item);
      comCarga($('button[type=submit]', f), () => salvar(lista, 'Webhook salvo.'));
    });
    const ex = $('[data-excluir]', f);
    if (ex) ex.addEventListener('click', () => salvar(g.webhooks.filter((x) => x.id !== w.id), 'Webhook excluído.'));
  }

  // ---------- ligar o sistema ----------
  // Passos: 1 o que é, 2 colar o endereço, 3 senha, 4 dados do studio, 5 pronto.
  const L = { passo: 1, url: '', estado: null };
  function marcaSalva() { return Object.assign({ nome: 'Agenda', logo: '' }, lerLocal(CONEXAO.chave('marca'), {})); }

  function telaLigar(passo = 1) {
    L.passo = passo;
    if (!L.url && CONEXAO.url) L.url = CONEXAO.url;
    const modelo = (window.AGENDA_CONFIG && window.AGENDA_CONFIG.PLANILHA_MODELO) || '';
    const ajuda = (window.AGENDA_CONFIG && window.AGENDA_CONFIG.AJUDA_INSTALACAO) || '';
    const btnAjuda = ajuda ? `<a class="btn btn-sutil btn-bloco" href="${esc(ajuda)}" target="_blank" rel="noopener">${icone('usuarios')}Prefere que a gente instale para você?</a>` : '';
    const passos = CONEXAO.motor ? ['Conta Brasa', 'Studio', 'Pronto'] : ['Planilha', 'Endereço', 'Senha', 'Studio', 'Pronto'];
    const atual = CONEXAO.motor ? passo - 2 : passo; // no motor só existem os passos 4 e 5
    const topo = `<ol class="ligar-passos">${passos.map((n, i) => `<li class="${i + 1 < atual ? 'feito' : i + 1 === atual ? 'atual' : ''}"><span>${i + 1}</span>${n}</li>`).join('')}</ol>`;
    let corpo = '';
    if (passo === 1) {
      corpo = `
        <h1 class="titulo-secao">Ligar o <em>sistema</em></h1>
        <p class="lead">Em três passos a agenda passa a guardar tudo numa planilha Google da sua conta. Sem mensalidade e sem instalar nada.</p>
        <ol class="mini-passos ligar-lista">
          <li><span>1</span><div><b>Faça uma cópia da planilha modelo.</b> ${modelo ? '' : 'O link está na sua área de cliente, junto com as aulas.'} O servidor vem junto, dentro dela.</div></li>
          <li><span>2</span><div>Na cópia, abra <b>Extensões &gt; Apps Script</b> e clique em <b>Implantar &gt; Nova implantação</b>. Escolha <b>App da Web</b>, "Executar como: <b>Eu</b>", "Quem pode acessar: <b>Qualquer pessoa</b>". Autorize com a sua conta.</div></li>
          <li><span>3</span><div>Copie o <b>URL do app da Web</b> (termina em <b>/exec</b>) e cole no próximo passo.</div></li>
        </ol>
        ${modelo ? `<a class="btn btn-fantasma btn-bloco" href="${esc(modelo)}" target="_blank" rel="noopener">${icone('copiar')}Abrir a planilha modelo</a>` : ''}
        <button class="btn btn-ouro btn-bloco" data-acao="ligar-passo" data-passo="2">Já tenho o endereço${icone('direita')}</button>
        ${btnAjuda}
        <p class="dica centro">Na hora de autorizar, o Google mostra o aviso "app não verificado", porque o script é seu. Clique em <b>Avançado</b> e depois em <b>Acessar</b>.</p>`;
    } else if (passo === 2) {
      corpo = `
        <h1 class="titulo-secao">Cole o <em>endereço</em></h1>
        <p class="lead">É o URL do app da Web que o Google mostrou depois de implantar.</p>
        <form id="form-ligar" class="form-dados" novalidate>
          <label class="campo"><span>Endereço do servidor</span><input class="entrada" name="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(L.url)}"></label>
          <button class="btn btn-ouro btn-bloco" type="submit">${icone('link')}Conferir e ligar</button>
        </form>
        <button class="btn btn-texto" data-acao="ligar-passo" data-passo="1">Voltar às instruções</button>
        ${btnAjuda}`;
    } else if (passo === 3) {
      const tem = L.estado && L.estado.temSenha;
      corpo = tem ? `
        <h1 class="titulo-secao">Entre no <em>painel</em></h1>
        <p class="lead">Este sistema já tem senha. Entre com ela para continuar.</p>
        <form id="form-senha-ligar" class="form-dados" data-modo="entrar" novalidate>
          <label class="campo"><span>Senha</span><input class="entrada" type="password" name="senha" autocomplete="current-password"></label>
          <button class="btn btn-ouro btn-bloco" type="submit">${icone('cadeado')}Entrar</button>
        </form>
        <p class="dica">Esqueceu? Na planilha, use o menu Agenda do Studio &gt; Redefinir senha do painel.</p>` : `
        <h1 class="titulo-secao">Crie a sua <em>senha</em></h1>
        <p class="lead">É com ela que você entra no painel, em qualquer aparelho. Mínimo de 6 caracteres.</p>
        <form id="form-senha-ligar" class="form-dados" data-modo="criar" novalidate>
          <label class="campo"><span>Senha</span><input class="entrada" type="password" name="senha" autocomplete="new-password" minlength="6"></label>
          <label class="campo"><span>Repita a senha</span><input class="entrada" type="password" name="repetir" autocomplete="new-password"></label>
          <button class="btn btn-ouro btn-bloco" type="submit">${icone('cadeado')}Criar senha</button>
        </form>`;
    } else if (passo === 4) {
      const tipos = (P.base && P.base.tipos) || {};
      const s = (P.base && P.base.studio) || {};
      corpo = `
        <h1 class="titulo-secao">O seu <em>studio</em></h1>
        <p class="lead">Com isso a agenda já sai pronta. Dá para mudar tudo depois em Ajustes.</p>
        <form id="form-studio" class="form-dados" novalidate>
          <label class="campo"><span>Nome do studio</span><input class="entrada" name="nome" maxlength="60" value="${esc(s.nome && s.nome !== 'Seu Studio' ? s.nome : '')}" placeholder="Como as clientes conhecem você"></label>
          ${CONEXAO.motor ? `<label class="campo"><span>Endereço da sua agenda</span><div class="campo-endereco"><small>studio.obrasa.com.br/a/</small><input class="entrada" name="endereco" maxlength="40" autocomplete="off" spellcheck="false" value="${esc((M.studio && M.studio.endereco) || '')}"></div><small class="dica">É o link que você manda para as clientes. Letras, números e hífen.</small></label>` : ''}
          <fieldset class="campo"><span>Tipo de studio</span>
            <div class="paletas escolha-tipo">${Object.entries(tipos).map(([k, t]) => `<label class="paleta"><input type="radio" name="tipo" value="${k}" ${(s.tipo || 'unhas') === k ? 'checked' : ''}><span style="--p1:${t.cores.fundo};--p2:${t.cores.destaque};--p3:${t.cores.apoio}"><i></i><i></i><i></i></span><b>${esc(t.nome)}</b></label>`).join('')}</div>
            <small class="dica">Traz uma lista de serviços com valores sugeridos, cores e textos. Você ajusta depois.</small>
          </fieldset>
          <label class="campo"><span>WhatsApp do studio</span><input class="entrada" name="whatsapp" type="tel" inputmode="tel" value="${esc(mascaraFone(s.whatsapp || ''))}" placeholder="(11) 99999-9999"></label>
          <fieldset class="campo"><span>Como a cliente garante o horário</span>
            <div class="opcoes-modo">
              <label class="opcao-modo"><input type="radio" name="modoPagamento" value="sinal" checked><span><b>Sinal por Pix</b><small>Uma parte do valor, com comprovante no WhatsApp</small></span></label>
              <label class="opcao-modo"><input type="radio" name="modoPagamento" value="sem"><span><b>Sem sinal</b><small>Paga tudo no dia</small></span></label>
              <label class="opcao-modo"><input type="radio" name="modoPagamento" value="orcamento"><span><b>Orçamento</b><small>Sem preços no app, valor combinado na conversa</small></span></label>
            </div>
          </fieldset>
          <div data-so-modo="sinal">
            <div class="grade-2">
              <label class="campo"><span>Sinal (%)</span><input class="entrada" name="sinalPct" type="number" min="1" max="100" value="20" inputmode="numeric"></label>
              <label class="campo"><span>Tipo da chave Pix</span><select class="entrada" name="pixTipo">${Object.entries(TIPOS_PIX).map(([k, v]) => `<option value="${k}">${maiuscula(v)}</option>`).join('')}</select></label>
            </div>
            <label class="campo"><span>Chave Pix</span><input class="entrada" name="pixChave" maxlength="80" autocomplete="off"></label>
            <div class="grade-2">
              <label class="campo"><span>Nome do titular <small>sem acentos</small></span><input class="entrada" name="pixNome" maxlength="25"></label>
              <label class="campo"><span>Cidade</span><input class="entrada" name="pixCidade" maxlength="15"></label>
            </div>
          </div>
          <button class="btn btn-ouro btn-bloco" type="submit">${icone('check')}Deixar a agenda pronta</button>
        </form>`;
    } else {
      corpo = `
        <h1 class="titulo-secao">Tudo <em>ligado</em></h1>
        <p class="lead">A sua agenda está no ar e guarda tudo na sua planilha. Este é o link para as clientes:</p>
        <div class="link-app"><code>${esc(linkAppBase())}</code></div>
        <div class="grade-2">
          <button class="btn btn-fantasma" data-acao="copiar-link-app">${icone('copiar')}Copiar link</button>
          <a class="btn btn-fantasma" href="${esc(linkAppBase())}" target="_blank" rel="noopener">${icone('casa')}Abrir o app</a>
        </div>
        <p class="dica">Salve este endereço do painel nos favoritos (ou adicione à tela inicial do celular): ${esc(CONEXAO.link('painel.html'))}</p>
        <button class="btn btn-ouro btn-bloco" data-acao="ligar-fim">${icone('calendario')}Ir para a agenda</button>`;
    }
    raiz.innerHTML = `<div class="ligar">${topo}<div class="ligar-caixa">${corpo}</div>${passo <= 2 ? `<a class="btn-texto" href="${esc(CONEXAO.link('painel.html'))}">Voltar ao painel</a>` : ''}</div>`;
    entrarTela($('.ligar-caixa'), 0);
    ligarFormularios();
  }

  function ligarFormularios() {
    const fl = $('#form-ligar');
    if (fl) {
      fl.url.focus();
      fl.addEventListener('submit', (e) => {
        e.preventDefault();
        const url = fl.url.value.trim(), id = CONEXAO.idDeUrl(url);
        if (!id) { toast('Esse não parece o endereço certo. Ele começa com https://script.google.com/macros/s/ e termina em /exec.', 'erro'); return; }
        comCarga($('button', fl), async () => {
          try {
            const estado = await API.testar(CONEXAO.urlDeId(id), 'estado');
            if (!estado || estado.app !== 'agenda-studio') throw new Error('Esse endereço responde, mas não é da agenda. Confira se copiou da planilha certa.');
            L.url = CONEXAO.urlDeId(id); L.id = id; L.estado = estado;
            telaLigar(3);
          } catch (err) { toast(err.message, 'erro'); }
        });
      });
    }
    const fs = $('#form-senha-ligar');
    if (fs) {
      fs.senha.focus();
      fs.addEventListener('submit', (e) => {
        e.preventDefault();
        const criar = fs.dataset.modo === 'criar';
        if (criar && fs.senha.value.length < 6) { toast('A senha precisa ter pelo menos 6 caracteres.', 'erro'); return; }
        if (criar && fs.senha.value !== fs.repetir.value) { toast('As duas senhas não são iguais.', 'erro'); return; }
        comCarga($('button', fs), async () => {
          try {
            const url = L.url || CONEXAO.url;
            const r = await API.testar(url, criar ? 'criarSenha' : 'entrar', { senha: fs.senha.value });
            // Daqui em diante o painel fala com este servidor.
            const id = CONEXAO.idDeUrl(url);
            CONEXAO.salvar(id);
            localStorage.setItem(`ag-${id.slice(-12)}-token`, JSON.stringify(r.token));
            location.replace(`${CONEXAO.link('painel.html').split('?')[0]}?s=${id}#ligar-4`);
          } catch (err) { toast(err.message, 'erro'); }
        });
      });
    }
    const fe = $('#form-studio');
    if (fe) {
      fe.whatsapp.addEventListener('input', () => { fe.whatsapp.value = mascaraFone(fe.whatsapp.value); });
      if (fe.endereco) {
        let mexeu = false;
        fe.endereco.addEventListener('input', () => { mexeu = true; });
        fe.nome.addEventListener('input', () => { if (!mexeu) fe.endereco.value = limparEndereco(fe.nome.value); });
      }
      fe.addEventListener('change', (e) => {
        if (e.target.name === 'modoPagamento') $$('[data-so-modo]', fe).forEach((el) => { el.hidden = el.dataset.soModo !== e.target.value; });
      });
      fe.addEventListener('submit', (e) => {
        e.preventDefault();
        const modo = fe.querySelector('input[name=modoPagamento]:checked').value;
        const dados = {
          nome: fe.nome.value.trim(), tipo: fe.querySelector('input[name=tipo]:checked').value, whatsapp: soDigitos(fe.whatsapp.value),
          modoPagamento: modo, sinalPct: Number(fe.sinalPct.value || 20), pixTipo: fe.pixTipo.value, pixChave: fe.pixChave.value.trim(),
          pixNome: fe.pixNome.value.trim(), pixCidade: fe.pixCidade.value.trim()
        };
        if (fe.endereco) dados.endereco = limparEndereco(fe.endereco.value);
        if (dados.nome.length < 2) { toast('Informe o nome do studio.', 'erro'); fe.nome.focus(); return; }
        if (!foneValido(dados.whatsapp)) { toast('Informe o WhatsApp do studio com DDD.', 'erro'); fe.whatsapp.focus(); return; }
        if (modo === 'sinal' && !dados.pixChave) { toast('Informe a chave Pix para receber o sinal.', 'erro'); fe.pixChave.focus(); return; }
        comCarga($('button[type=submit]', fe), async () => {
          try {
            P.base = await api('instalar', dados);
            if (CONEXAO.motor) { const m = await api('meuStudio'); M.studio = m.studio; }
            aplicarModoPainel();
            gravarLocal(CONEXAO.chave('marca'), { nome: st().nome, logo: st().logo });
            telaLigar(5);
          } catch (err) { toast(err.message, 'erro'); }
        });
      });
    }
  }

  function pintarFolgas() {
    const futuras = P.folgas.filter((b) => b.data >= hoje()).sort((a, b) => (a.data < b.data ? -1 : 1));
    $('#lista-folgas').innerHTML = futuras.length ? futuras.map((b) => `
      <li><span><b>${esc(maiuscula(dataLonga(b.data)))}</b>${b.motivo ? `<small>${esc(b.motivo)}</small>` : ''}</span>
        <button class="icone-btn" type="button" data-acao="rem-folga" data-data="${b.data}" aria-label="Remover folga">${icone('lixo')}</button></li>`).join('')
      : '<li class="dica">Nenhuma folga marcada. Os dias aqui ficam fechados no app.</li>';
  }

  // ---------- ações ----------
  function recarregarAba() { irAba(P.aba); }

  const ACOES = {
    aba: (b) => irAba(b.dataset.aba),
    sair,
    reiniciar: iniciar,
    'reiniciar-motor': iniciarMotor,
    'sair-conta': sair,
    recarregar: recarregarAba,
    'nova-reserva': () => folhaNovaReserva(),
    semana: (b) => { P.dia = somarDias(P.dia, Number(b.dataset.passo)); abaAgenda(); },
    hoje: () => { P.dia = hoje(); abaAgenda(); },
    dia: (b) => {
      P.dia = b.dataset.data;
      $$('.sem-dia').forEach((x) => { const s = x === b; x.classList.toggle('sel', s); x.setAttribute('aria-pressed', String(s)); });
      pintarDia();
    },
    mes: (b) => {
      const [a, m] = P.mes.split('-').map(Number), d = new Date(a, m - 1 + Number(b.dataset.passo), 1);
      P.mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      abaVisao();
    },
    status: (b) => mudarStatus(b.dataset.codigo, b.dataset.status),
    mais: (b) => maisAcoes(b.dataset.codigo),
    'editar-servico': (b) => folhaServico(Number(b.dataset.i)),
    'copiar-link-app': async (b) => { if (await copiar(linkAppBase())) feedbackBotao(b, `${icone('check')}Copiado`); else toast('Não foi possível copiar.', 'erro'); },
    'compartilhar-app': async () => {
      const dados = { title: st().nome, text: `Reserve seu horário no ${st().nome}:`, url: linkAppBase() };
      if (navigator.share) { try { await navigator.share(dados); } catch { /* cancelado */ } } else if (await copiar(linkAppBase())) toast('Link copiado.', 'ok');
    },
    'add-folga': () => {
      const d = $('#folga-data').value;
      if (!d) { toast('Escolha a data da folga.', 'erro'); return; }
      P.folgas = P.folgas.filter((x) => x.data !== d).concat({ data: d, motivo: $('#folga-motivo').value.trim() });
      $('#folga-data').value = ''; $('#folga-motivo').value = '';
      pintarFolgas();
      toast('Folga adicionada. Toque em Salvar ajustes para valer.');
    },
    'rem-folga': (b) => { P.folgas = P.folgas.filter((x) => x.data !== b.dataset.data); pintarFolgas(); },
    'editar-foto': (b) => editarFoto(b.dataset.id),
    'filtro-div': (b) => {
      P.filtroDiv = b.dataset.valor;
      $$('[data-acao="filtro-div"]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      if (P.divulgacao) pintarDivulgacao();
    },
    'usar-desconto': (b) => usarDesconto(b.dataset.id, b.dataset.nome),
    'copiar-link-div': async (b) => {
      if (await copiar(Divulgacao.linkDe(b.dataset.codigo))) feedbackBotao(b, `${icone('check')}Copiado`);
    },
    'copiar-link-parceiras': async (b) => {
      if (await copiar(linkParceiras())) feedbackBotao(b, `${icone('check')}Copiado`);
    },
    'whats-parceiras': (b) => {
      window.open(`https://wa.me/?text=${encodeURIComponent(`Oi! Quero você como parceira do ${st().nome}. Crie a sua conta aqui e receba o seu link de divulgação: ${linkParceiras()}`)}`, '_blank', 'noopener');
    },
    ligar: () => telaLigar(1),
    'ligar-passo': (b) => telaLigar(Number(b.dataset.passo)),
    'ligar-fim': () => { history.replaceState(null, '', '#agenda'); montarCasca(); irAba('agenda'); },
    desligar: async () => {
      if (!await confirmar({ titulo: 'Desligar este aparelho?', texto: 'O painel deste navegador volta para a demonstração. A sua planilha e as reservas continuam intactas: para voltar, é só abrir o link do painel com o endereço de novo.', ok: 'Desligar' })) return;
      try { localStorage.removeItem(CH_TOKEN); } catch { /* sem armazenamento */ }
      CONEXAO.esquecer();
      location.replace(location.pathname);
    },
    'tirar-logo': () => { P.logo = ''; if (P.previaAjustes) P.previaAjustes(); },
    'aplicar-modelo': () => aplicarModeloTipo(),
    paleta: (b) => {
      const t = (P.base.tipos || {})[b.dataset.tipo], f = $('#form-ajustes');
      if (!t || !f) return;
      f.corFundo.value = t.cores.fundo; f.corDestaque.value = t.cores.destaque; f.corApoio.value = t.cores.apoio;
      f.estiloLetra.value = t.estilo;
      if (P.previaAjustes) P.previaAjustes();
    },
    'webhook-editar': (b) => folhaWebhook(b.dataset.id),
    'webhook-testar': (b) => comCarga(b, async () => {
      try {
        const r = await api('testarWebhook', { id: b.dataset.id });
        P.integ = r.integracoes;
        const x = r.resultado;
        toast(!x ? 'Nada foi enviado.' : x.simulado ? 'Teste simulado (demonstração). Na sua planilha o envio é de verdade.' : x.ok ? `Enviado. O endereço respondeu ${x.status}.` : `O endereço respondeu ${x.status || 'com erro'}. Confira a URL.`, x && x.ok ? 'ok' : 'erro');
        pintarIntegracoes();
      } catch (e) { toast(e.message, 'erro'); }
    }),
    'chave-mostrar': () => { const c = $('#chave-api'); if (!c) return; const oculta = c.dataset.oculta === '1'; c.textContent = oculta ? P.integ.chaveApi : '•'.repeat(24); c.dataset.oculta = oculta ? '0' : '1'; },
    'chave-copiar': async (b) => { if (await copiar(P.integ.chaveApi)) feedbackBotao(b, `${icone('check')}Copiada`); },
    'chave-gerar': async () => {
      if (P.integ.chaveApi && !await confirmar({ titulo: 'Trocar a chave de API?', texto: 'Os sistemas que usam a chave atual param de funcionar até receberem a nova.', ok: 'Trocar chave', perigo: true })) return;
      try { P.integ = await api('gerarChaveApi'); toast('Chave criada. Copie e guarde num lugar seguro.', 'ok'); pintarIntegracoes(); } catch (e) { toast(e.message, 'erro'); }
  registrarServiceWorker();
    },
    'chave-apagar': async () => {
      if (!await confirmar({ titulo: 'Desligar a chave de API?', texto: 'Nenhum sistema de fora vai conseguir acessar a agenda até você gerar outra.', ok: 'Desligar', perigo: true })) return;
      try { P.integ = await api('apagarChaveApi'); toast('Chave desligada.', 'ok'); pintarIntegracoes(); } catch (e) { toast(e.message, 'erro'); }
    },
    'copiar-botao': async (b) => { if (await copiar(`<a href="${linkAppBase()}" target="_blank" rel="noopener">Reservar horário</a>`)) feedbackBotao(b, `${icone('check')}Copiado`); },
    'reiniciar-demo': async (b) => {
      if (!await confirmar({ titulo: 'Recomeçar a demonstração?', texto: 'As reservas de teste deste aparelho são trocadas pelos dados de exemplo do tipo escolhido.', ok: 'Recomeçar', perigo: true })) return;
      window.AgendaDemo.reiniciar(b.dataset.tipo || '');
      try { localStorage.removeItem(CONEXAO.chave('vitrine')); } catch { /* sem armazenamento */ }
      location.reload();
    }
  };

  raiz.addEventListener('click', (e) => {
    const alvo = e.target.closest('[data-acao]');
    if (!alvo || alvo.disabled) return;
    const fn = ACOES[alvo.dataset.acao];
    if (fn) { e.preventDefault(); fn(alvo); }
  });

  raiz.addEventListener('change', async (e) => {
    const idDiv = e.target.dataset.divAtivo;
    if (idDiv !== undefined) {
      try {
        P.divulgacao = await api('divAtivo', { id: idDiv, ativo: e.target.checked });
        toast(e.target.checked ? 'Link reativado.' : 'Link pausado. Ele para de contar e a pessoa não acessa mais a área.', 'ok');
        pintarDivulgacao();
      } catch (err) { e.target.checked = !e.target.checked; toast(err.message, 'erro'); }
      return;
    }
    const i = e.target.dataset.alternarServico;
    if (i === undefined) return;
    const lista = P.base.servicos.slice();
    lista[Number(i)] = Object.assign({}, lista[Number(i)], { ativo: e.target.checked });
    salvarServicos(lista, e.target.checked ? 'Serviço visível no app.' : 'Serviço escondido do app.');
  });

  avisoDemo('painel');
  if (CONEXAO.motor) iniciarMotor();
  else if (location.hash === '#ligar') telaLigar(1);
  else if (P.token) iniciar(); else telaLogin();
  addEventListener('hashchange', () => { if (location.hash === '#ligar' && !CONEXAO.motor) telaLigar(1); });
})();
