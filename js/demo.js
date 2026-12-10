/*
 * Agenda Studio — banco de demonstração.
 * Só é carregado quando o sistema não está ligado a uma planilha (ou com ?demo no link).
 * Usa o mesmo núcleo do servidor real, com os dados guardados no localStorage deste aparelho.
 * ?demo=cilios (ou unhas, sobrancelha, cabelo, estetica) abre a demonstração já com aquele tipo de studio.
 */
(function () {
  var CHAVE = 'agenda-demo-v1';
  var NOMES = { unhas: 'Atelier das Unhas', cilios: 'Studio Olhar', sobrancelha: 'Casa da Sobrancelha', cabelo: 'Salão Raiz', estetica: 'Clínica Essência' };

  function hojeMais(n) { var d = new Date(); d.setDate(d.getDate() + n); return isoLocal(d); }
  function agoraIso() { var d = new Date(); return isoLocal(d) + 'T' + d.toTimeString().slice(0, 8); }

  // Hash simples e síncrono: serve só para a demonstração (o servidor real usa SHA-256).
  function hashDemo(s) {
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < s.length; i++) {
      h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619);
      h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519);
    }
    return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }

  var banco;
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(banco)); } catch (e) { /* sem espaço */ } }

  var db = {
    listar: function (t) { return (banco[t] || []).map(function (o) { return Object.assign({}, o); }); },
    inserir: function (t, o) { (banco[t] = banco[t] || []).push(Object.assign({}, o)); salvar(); },
    atualizar: function (t, campo, valor, patch) {
      var r = (banco[t] || []).filter(function (x) { return String(x[campo]) === String(valor); })[0];
      if (!r) return false;
      Object.assign(r, patch); salvar(); return true;
    },
    substituirTudo: function (t, linhas) { banco[t] = linhas.map(function (o) { return Object.assign({}, o); }); salvar(); },
    lerConfig: function () { return Object.assign({}, banco.config); },
    salvarConfig: function (o) { Object.assign(banco.config, o); salvar(); },
    segredo: function (k, v) {
      if (v === undefined) return banco.segredos[k] === undefined ? null : banco.segredos[k];
      banco.segredos[k] = String(v); salvar();
    },
    apagarSegredo: function (k) { delete banco.segredos[k]; salvar(); },
    relogio: function () { var d = new Date(); return { data: isoLocal(d), minutos: d.getHours() * 60 + d.getMinutes(), iso: agoraIso() }; },
    hash: hashDemo,
    hmac: function (s, k) { return hashDemo(k + '|' + s) + hashDemo(s + '|' + k); },
    uuid: uuid,
    // Na demonstração a foto fica guardada no próprio aparelho.
    salvarImagem: function (base64, tipo) { return { arquivo: '', url: 'data:' + tipo + ';base64,' + base64 }; },
    apagarImagem: function () {},
    comTrava: function (fn) { return fn(); },
    // Na demonstração os webhooks não saem do aparelho: ficam registrados como "simulado".
    log: function (e) { console.error(e); }
  };

  function semear(tipo) {
    tipo = TIPOS_STUDIO[tipo] ? tipo : 'unhas';
    var t = TIPOS_STUDIO[tipo];
    banco = {
      versao: 1, tipo: tipo, divulgadores: [], segredos: {},
      config: Object.assign({}, CONFIG_PADRAO, {
        nome: NOMES[tipo], tipo: tipo, slogan: t.slogan, manchete: t.manchete, boasVindas: t.boasVindas,
        corFundo: t.cores.fundo, corDestaque: t.cores.destaque, corApoio: t.cores.apoio, estiloLetra: t.estilo,
        whatsapp: '11999990000', instagram: '', endereco: 'Rua das Flores, 120, Centro',
        pixChave: '00000000-0000-0000-0000-000000000000', pixTipo: 'aleatoria', pixNome: 'STUDIO DEMONSTRACAO', pixCidade: 'SAO PAULO'
      }),
      servicos: servicosDoTipo(tipo), horarios: [], bloqueios: [], agendamentos: [], clientes: []
    };
    banco.horarios = HORARIOS_PADRAO.map(function (h) {
      return { dia: h[0], nome: NOMES_DIAS[h[0]], aberto: h[1] ? 'sim' : 'não', inicio: h[2], fim: h[3], pausaInicio: h[4], pausaFim: h[5] };
    });
    banco.bloqueios = [{ data: hojeMais(12), motivo: 'Curso de aperfeiçoamento' }];

    var mes = String(new Date().getMonth() + 1).padStart(2, '0');
    var clientes = [
      ['Ana Luiza Bezerra', '11990001101', '1997-' + mes + '-18'],
      ['Beatriz Moura', '11990001102', '1995-03-02'],
      ['Camila Arraes', '11990001103', ''],
      ['Larissa Feitosa', '11990001104', '2000-' + mes + '-27'],
      ['Maria Clara Sampaio', '11990001105', '1999-11-09'],
      ['Júlia Teles', '11990001106', ''],
      ['Fernanda Brito', '11990001107', '1993-07-21'],
      ['Rafaela Cordeiro', '11990001108', '']
    ];
    var ids = banco.servicos.map(function (s) { return s.id; });
    var s = function (id) { return banco.servicos.filter(function (x) { return x.id === id; })[0]; };
    var semente = 7;
    var sorte = function () { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    var curtos = banco.servicos.filter(function (x) { return x.duracao <= 90; }).map(function (x) { return x.id; });

    for (var d = -24; d <= 9; d++) {
      var data = hojeMais(d), dia = paraData(data).getDay();
      if (dia === 0 || banco.bloqueios.some(function (b) { return b.data === data; })) continue;
      var turnos = dia === 6 ? ['08:00', '10:30'] : ['08:00', '13:00', '15:30'];
      turnos.forEach(function (hora, n) {
        if (d === 1 && n !== 1) return; // amanhã com vagas para testar a reserva
        if (sorte() < (d > 0 ? 0.45 : 0.2)) return;
        var c = clientes[Math.floor(sorte() * clientes.length)];
        var escolha = [ids[Math.floor(sorte() * ids.length)]];
        if (sorte() < 0.3) escolha.push(curtos[Math.floor(sorte() * curtos.length)]);
        escolha = escolha.filter(function (v, i, a) { return a.indexOf(v) === i; });
        var lista = escolha.map(s);
        var dur = lista.reduce(function (a, x) { return a + x.duracao; }, 0);
        var limite = hora === '08:00' ? (dia === 6 ? 150 : 240) : 150;
        if (dur > limite) { lista = [s(curtos[0])]; escolha = [curtos[0]]; dur = lista[0].duracao; }
        var total = lista.reduce(function (a, x) { return a + x.preco; }, 0);
        var status = d < 0 ? (sorte() < 0.08 ? 'faltou' : sorte() < 0.06 ? 'cancelado' : 'concluido')
          : d === 0 ? 'confirmado' : (sorte() < 0.35 ? 'aguardando' : 'confirmado');
        var criado = hojeMais(Math.min(d, 0) - 3) + 'T1' + Math.floor(sorte() * 9) + ':2' + Math.floor(sorte() * 9) + ':00';
        if (status === 'aguardando') criado = agoraIso().slice(0, 11) + String(Math.max(0, new Date().getHours() - 1 - Math.floor(sorte() * 14))).padStart(2, '0') + ':10:00';
        banco.agendamentos.push({
          codigo: 'AG-' + 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'.charAt(Math.floor(sorte() * 31)) + String(100 + banco.agendamentos.length).slice(-3),
          criadoEm: criado, data: data, hora: hora, duracao: dur, cliente: c[0], whatsapp: c[1], nascimento: c[2],
          servicos: lista.map(function (x) { return x.nome; }).join(' + '), servicoIds: escolha.join(','),
          total: total, sinal: Math.round(total * 20) / 100, status: status, origem: sorte() < 0.7 ? 'app' : 'studio',
          obs: sorte() < 0.25 ? 'Prefere atendimento sem pressa, primeira vez com esse serviço.' : '', atualizadoEm: criado
        });
      });
    }
    banco.clientes = clientes.map(function (c) { return { whatsapp: c[1], nome: c[0], nascimento: c[2], criadoEm: hojeMais(-60), atualizadoEm: hojeMais(-60) }; });
    // Parceiras e indicações de exemplo (senha das parceiras na demonstração: parceira)
    var parceiras = [
      ['JULIA-K2Q', 'influenciadora', 'Júlia Andrade', '11988881111', 'julia.beleza', 214, ['Camila Arraes', 'Rafaela Cordeiro', 'Fernanda Brito']],
      ['MARINA-7HT', 'influenciadora', 'Marina Sousa', '11988882222', 'marinasousa', 96, ['Larissa Feitosa']],
      ['ANA-P4M', 'cliente', 'Ana Luiza Bezerra', '11990001101', '', 11, ['Júlia Teles']]
    ];
    parceiras.forEach(function (p) {
      var salt = uuid();
      banco.divulgadores.push({
        id: uuid(), codigo: p[0], tipo: p[1], nome: p[2], whatsapp: p[3], instagram: p[4],
        senhaHash: p[1] === 'influenciadora' ? hashDemo(salt + 'parceira') : '', salt: p[1] === 'influenciadora' ? salt : '',
        ativo: 'sim', visitas: p[5], descontosUsados: 0, criadoEm: hojeMais(-40)
      });
      p[6].forEach(function (nome) {
        var r = banco.agendamentos.filter(function (a) { return a.cliente === nome && !a.indicacao; })[0];
        if (r) r.indicacao = p[0];
      });
    });
    // Integrações de exemplo, para a tela não abrir vazia.
    banco.segredos.webhooks = JSON.stringify([{ id: 'exemplo', nome: 'Minha automação', url: 'https://exemplo.com/webhook/agenda', eventos: ['reserva.criada', 'reserva.confirmada'], ativo: true }]);
    criarServidorAgenda(db).definirSenha('demo123');
    salvar();
  }

  var pedido = (typeof CONEXAO !== 'undefined' && TIPOS_STUDIO[CONEXAO.tipoDemo]) ? CONEXAO.tipoDemo : '';
  try {
    var salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (salvo && salvo.versao === 1 && (!pedido || salvo.tipo === pedido)) banco = salvo; else semear(pedido);
  } catch (e) { semear(pedido); }

  window.AgendaDemo = {
    servidor: criarServidorAgenda(db),
    senha: 'demo123',
    reiniciar: function (tipo) { localStorage.removeItem(CHAVE); semear(tipo || banco.tipo); }
  };
})();
