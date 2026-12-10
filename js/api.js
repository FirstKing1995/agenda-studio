/*
 * Agenda Studio — conexão com o servidor (o Apps Script da planilha do studio) ou com a demonstração.
 *
 * De onde vem o endereço do servidor, nesta ordem:
 *   1. js/config.js (API_URL), para quem publicou uma cópia própria;
 *   2. o parâmetro ?s= do link (o painel gera esse link depois de "Ligar o sistema");
 *   3. o último endereço usado neste aparelho.
 * Sem nenhum deles, ou com ?demo no link, o sistema roda em modo demonstração.
 */

const CONEXAO = (() => {
  const RX_ID = /^[A-Za-z0-9_-]{20,140}$/;
  const CH = 'agenda-conexao';
  const urlDeId = (id) => `https://script.google.com/macros/s/${id}/exec`;
  function idDeUrl(u) {
    const m = /^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/([A-Za-z0-9_-]{20,140})\/(?:exec|dev)\b/.exec(String(u || '').trim());
    return m ? m[1] : '';
  }
  const ler = () => { try { return localStorage.getItem(CH) || ''; } catch { return ''; } };
  const gravar = (v) => { try { if (v) localStorage.setItem(CH, v); else localStorage.removeItem(CH); } catch { /* sem armazenamento */ } };

  const params = new URLSearchParams(location.search);
  const cfg = window.AGENDA_CONFIG || {};
  const fixo = idDeUrl(cfg.API_URL || '');
  const pedidoDemo = params.has('demo');
  const motorUrl = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.MOTOR_URL || '') ? cfg.MOTOR_URL : '';
  // Studio do motor central: studio.obrasa.com.br/a/<endereco> ou ?e=<endereco>
  const doCaminho = /\/a\/([a-z0-9-]{3,40})\/?(?:index\.html|painel\.html|parceiras\.html)?$/.exec(location.pathname);
  const RX_END = /^[a-z0-9-]{3,40}$/;
  const studio = motorUrl && !pedidoDemo && !fixo ? (RX_END.test(params.get('e') || '') ? params.get('e') : doCaminho ? doCaminho[1] : '') : '';
  const ehPainel = /\/painel(\.html)?$/.test(location.pathname);
  let id = '';
  let motor = false;
  if (fixo) id = fixo;
  else if (!pedidoDemo) {
    const doLink = params.get('s');
    if (doLink && RX_ID.test(doLink)) { id = doLink; gravar(id); }
    else if (studio || (ehPainel && motorUrl)) motor = true; // assinatura: o motor do Brasa atende
    else if (RX_ID.test(ler())) id = ler();
  }

  // Monta um link para outra página deste sistema, carregando a conexão junto (menos quando ela vem do config.js).
  function link(pagina = './', extras = {}) {
    const raizSite = doCaminho ? new URL('../../', location.href) : new URL('./', location.href);
    if (motor && studio && (pagina === './' || pagina === 'index.html')) {
      const u = /obrasa\.com\.br$/.test(location.hostname) ? new URL(`a/${studio}`, raizSite) : new URL(`./?e=${studio}`, raizSite);
      Object.entries(extras).forEach(([k, v]) => u.searchParams.set(k, v));
      return u.href;
    }
    const u = new URL(pagina, raizSite);
    u.search = '';
    if (id && !fixo) u.searchParams.set('s', id);
    if (motor && studio) u.searchParams.set('e', studio);
    if (!id && !motor && (pedidoDemo || motorUrl)) u.searchParams.set('demo', params.get('demo') || '1'); // sem studio: segue na demonstração
    Object.entries(extras).forEach(([k, v]) => u.searchParams.set(k, v));
    return u.href;
  }

  return {
    id, fixo: !!fixo, demo: !id && !motor, motor, studio, motorUrl,
    tipoDemo: params.get('demo') || '',
    url: id ? urlDeId(id) : motor ? motorUrl : '',
    idDeUrl, urlDeId,
    // Chaves do armazenamento separadas por studio (o mesmo navegador pode abrir mais de um).
    chave: (k) => `ag-${id ? id.slice(-12) : motor ? 'm-' + (studio || 'painel') : 'demo'}-${k}`,
    link,
    salvar: (novo) => gravar(novo),
    esquecer: () => gravar('')
  };
})();

const API = (() => {
  const demo = CONEXAO.demo;
  let servidorDemo = null;

  function carregarScript(src) {
    return new Promise((ok, falhou) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = falhou;
      document.head.append(s);
    });
  }

  // Uma única carga, mesmo com várias chamadas ao mesmo tempo (senão o banco de demonstração nasce duas vezes).
  function obterDemo() {
    servidorDemo = servidorDemo || (async () => {
      if (typeof criarServidorAgenda === 'undefined') await carregarScript('servidor/nucleo.js');
      if (!window.AgendaDemo) await carregarScript('js/demo.js');
      return window.AgendaDemo.servidor;
    })();
    return servidorDemo;
  }

  function erro(msg, codigo) {
    const e = new Error(msg);
    e.publico = true;
    e.codigo = codigo || '';
    return e;
  }

  function tratar(r) {
    if (r && r.ok) return r.dados;
    throw erro((r && r.erro) || 'Algo saiu errado. Tente de novo.', r && r.codigo);
  }

  async function postar(url, pacote, prazoMs = 25000) {
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), prazoMs);
    try {
      // Corpo em texto puro: o Apps Script aceita sem a checagem prévia de CORS.
      const resp = await fetch(url, { method: 'POST', body: JSON.stringify(pacote), signal: controle.signal });
      const bruto = await resp.text();
      let json;
      try { json = JSON.parse(bruto); } catch {
        // O Google devolve uma página (e não JSON) quando a implantação não está aberta para "Qualquer pessoa".
        throw erro('O servidor respondeu com uma página do Google, não com a agenda. Confira se a implantação está como "Qualquer pessoa" e se você autorizou o acesso.', 'acesso');
      }
      return tratar(json);
    } catch (e) {
      if (e && e.publico) throw e;
      throw erro('Sem conexão com a agenda agora. Confira a internet e tente de novo.', 'rede');
    } finally {
      clearTimeout(prazo);
    }
  }

  // No motor: o painel vai com o passe da conta do Brasa; a página das clientes, com o endereço do studio.
  let passeMotor = () => '';
  function usarPasse(fn) { passeMotor = fn; }

  async function chamar(acao, dados = {}, token = '') {
    const pacote = CONEXAO.motor ? { acao, dados } : { acao, dados, token };
    if (CONEXAO.motor) {
      const passe = passeMotor();
      if (passe) pacote.passe = passe;
      if (CONEXAO.studio) pacote.studio = CONEXAO.studio;
    }
    if (demo) {
      const s = await obterDemo();
      await new Promise((r) => setTimeout(r, 200 + Math.random() * 240)); // imita a latência real
      return tratar(s.processar(JSON.parse(JSON.stringify(pacote))));
    }
    return postar(CONEXAO.url, pacote);
  }

  // Usado pela tela "Ligar o sistema": fala com um endereço novo antes de salvá-lo.
  function testar(url, acao = 'estado', dados = {}) { return postar(url, { acao, dados, token: '' }, 40000); }

  return { chamar, testar, demo, usarPasse };
})();
