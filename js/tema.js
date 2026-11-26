/*
 * Agenda Studio — aplica a identidade do studio (cores, letras, logo) nas telas.
 * As cores vêm dos Ajustes do painel. Funciona com fundo escuro ou claro:
 * o texto, os cartões e as cores de aviso se ajustam sozinhos ao fundo escolhido.
 */
const Tema = (() => {
  const CH = () => CONEXAO.chave('tema');

  function rgb(hex) {
    const h = String(hex || '').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const paraHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const misturar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function luz(c) {
    const l = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  }
  const BRANCO = [255, 255, 255], PRETO = [0, 0, 0];
  const lista = (c) => c.map(Math.round).join(', ');

  function aplicar(st) {
    if (!st) return;
    const fundo = rgb(st.corFundo) || [18, 11, 17];
    let destaque = rgb(st.corDestaque) || [227, 169, 182];
    const apoio = rgb(st.corApoio) || [123, 45, 73];
    const claro = luz(fundo) > 0.4;
    // No fundo claro, um destaque muito claro some: escurece até ter contraste para texto.
    if (claro) { let n = 0; while (luz(destaque) > 0.28 && n++ < 10) destaque = misturar(destaque, PRETO, 0.12); }
    const texto = claro ? [33, 28, 30] : [245, 238, 230];
    const v = {
      '--fundo-rgb': lista(fundo),
      '--cartao-rgb': lista(claro ? misturar(fundo, BRANCO, 0.7) : misturar(fundo, BRANCO, 0.045)),
      '--texto-rgb': lista(texto),
      '--acento-rgb': lista(destaque),
      '--acento-claro-rgb': lista(claro ? misturar(destaque, PRETO, 0.18) : misturar(destaque, BRANCO, 0.38)),
      '--apoio-rgb': lista(apoio),
      '--sobre-acento-rgb': lista(luz(destaque) > 0.42 ? misturar(fundo, PRETO, 0.6) : [255, 255, 255]),
      '--realce-rgb': claro ? '0, 0, 0' : '255, 255, 255',
      '--poco': claro ? 'rgba(0, 0, 0, 0.045)' : 'rgba(0, 0, 0, 0.35)',
      '--ceu-topo': paraHex(misturar(fundo, apoio, claro ? 0.18 : 0.22)),
      '--noite-2': paraHex(misturar(fundo, claro ? PRETO : BRANCO, 0.025)),
      '--noite-3': paraHex(misturar(fundo, claro ? PRETO : BRANCO, 0.05)),
      '--ouro-escuro': paraHex(misturar(destaque, PRETO, 0.3)),
      '--gradiente-ouro': `linear-gradient(135deg, ${paraHex(misturar(destaque, BRANCO, 0.32))} 0%, ${paraHex(destaque)} 48%, ${paraHex(misturar(destaque, PRETO, 0.2))} 100%)`,
      '--rubi-claro': paraHex(claro ? misturar(apoio, PRETO, 0.2) : misturar(apoio, BRANCO, 0.35)),
      '--sucesso': claro ? '#2f7a4f' : '#8fd1a8',
      '--alerta': claro ? '#93620a' : '#f0c36a',
      '--perigo': claro ? '#b3263c' : '#ef7d8c',
      '--sombra': claro ? '0 24px 60px -28px rgba(40, 30, 30, 0.35)' : '0 24px 60px -24px rgba(0, 0, 0, 0.85)',
      '--letra-display': st.estiloLetra === 'moderno' ? "'Jost'" : "'Cormorant Garamond'",
      '--letra-caps': st.estiloLetra === 'moderno' ? "'Jost'" : "'Cinzel'"
    };
    const raiz = document.documentElement.style;
    Object.entries(v).forEach(([k, val]) => raiz.setProperty(k, val));
    raiz.setProperty('color-scheme', claro ? 'light' : 'dark');
    document.documentElement.dataset.fundo = claro ? 'claro' : 'escuro';
    document.documentElement.dataset.letra = st.estiloLetra === 'moderno' ? 'moderno' : 'elegante';
    document.documentElement.dataset.brilhos = st.brilhos === false || st.brilhos === 'não' ? 'nao' : 'sim';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = paraHex(fundo);
    if (st.logo) {
      let icone = document.querySelector('link[rel="icon"]');
      if (icone) icone.href = st.logo;
    }
    dispatchEvent(new Event('tema-aplicado'));
    try {
      localStorage.setItem(CH(), JSON.stringify({ corFundo: st.corFundo, corDestaque: st.corDestaque, corApoio: st.corApoio, estiloLetra: st.estiloLetra, brilhos: st.brilhos }));
    } catch { /* sem armazenamento */ }
  }

  // Na abertura, usa o último tema visto neste aparelho para não piscar as cores padrão.
  try { const t = JSON.parse(localStorage.getItem(CH())); if (t) aplicar(t); } catch { /* nada salvo */ }

  // Marca do studio: a logo enviada no painel ou, sem ela, o nome em letras.
  function marca(st, classe = '') {
    if (st.logo) return `<img class="marca-logo ${classe}" src="${esc(st.logo)}" alt="${esc(st.nome)}">`;
    return `<span class="marca-nome ${classe}">${esc(st.nome)}</span>`;
  }
  function inicial(st) { return (String(st.nome || '?').trim()[0] || '?').toUpperCase(); }

  return { aplicar, marca, inicial, rgb, luz };
})();
