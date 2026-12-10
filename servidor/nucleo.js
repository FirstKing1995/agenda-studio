/*
 * Agenda Studio — núcleo de regras do servidor.
 *
 * Fonte única das regras de agenda, sinal, acesso ao painel e integrações.
 * - No Google Apps Script: vai no arquivo "Nucleo.gs" (a planilha modelo já traz pronto).
 * - No navegador (modo demonstração): é carregado por js/api.js com um banco local.
 *
 * Ele não conversa com a planilha diretamente: recebe um "db" com as funções
 * listar, inserir, atualizar, substituirTudo, lerConfig, salvarConfig, segredo,
 * apagarSegredo, relogio, hash, hmac, uuid, comTrava, enviar e log.
 */

var VERSAO_APP = '1.1.0';
var STATUS_RESERVA = ['aguardando', 'confirmado', 'concluido', 'cancelado', 'faltou'];
var STATUS_OCUPAM = ['aguardando', 'confirmado', 'concluido'];
var CHAVES_CONFIG = ['nome', 'slogan', 'manchete', 'tipo', 'logo', 'corFundo', 'corDestaque', 'corApoio', 'estiloLetra', 'brilhos',
  'whatsapp', 'instagram', 'endereco', 'mapa', 'modoPagamento', 'confirmarAuto', 'pixChave', 'pixTipo', 'pixNome', 'pixCidade',
  'sinalPct', 'intervalo', 'antecedenciaHoras', 'diasAgenda', 'prazoSinalHoras', 'politica', 'boasVindas', 'inicioAtendimento',
  'maxPorDia', 'descontoIndicacao', 'fuso', 'parceriaInicio', 'parceriaFim', 'parceriaDias', 'parceriaAntecedenciaHoras'];
var MODOS_PAGAMENTO = ['sinal', 'sem', 'orcamento'];
var FUSOS = ['America/Sao_Paulo', 'America/Fortaleza', 'America/Manaus', 'America/Cuiaba', 'America/Rio_Branco', 'America/Noronha'];

// Cada tipo de studio traz a sua paleta, os textos e um cardápio de serviços para começar.
// Serviço: [categoria, nome, descrição, valor, duração em minutos, complementos (um por linha), máximo de complementos]
var TIPOS_STUDIO = {
  unhas: {
    nome: 'Unhas', rotulo: 'Studio de unhas', slogan: 'Alongamento, manutenção e nail art',
    manchete: 'Unhas feitas para serem lembradas.',
    boasVindas: 'Alongamento, manutenção e esmaltação com hora marcada. Escolha o serviço, veja os horários livres e garanta a sua vaga em poucos toques.',
    referencia: 'a foto das suas unhas e a referência do que você quer',
    obs: 'Formato, cor, comprimento ou a arte que você tem em mente',
    cores: { fundo: '#120b11', destaque: '#e3a9b6', apoio: '#7b2d49' }, estilo: 'elegante',
    servicos: [
      ['Alongamento', 'Alongamento em Fibra de Vidro', 'Resistente e natural, com acabamento fino. Inclui esmaltação em gel.', 160, 150, 'Francesinha\nBaby Boomer\nEfeito cromado', 1],
      ['Alongamento', 'Alongamento em Gel na Tips', 'Formato perfeito e leveza no dia a dia. Inclui esmaltação em gel.', 140, 120, 'Francesinha\nBaby Boomer\nEfeito cromado', 1],
      ['Manutenção', 'Manutenção de Alongamento', 'Para alongamentos feitos aqui, com até 21 dias. Inclui nova esmaltação.', 95, 90, '', 0],
      ['Cuidados', 'Banho de Gel', 'Camada de gel sobre a unha natural para fortalecer e dar brilho.', 85, 75, '', 0],
      ['Cuidados', 'Esmaltação em Gel', 'Cor que dura até 21 dias sem descascar.', 50, 45, '', 0],
      ['Cuidados', 'Manicure e Pedicure', 'Cutilagem, lixamento e esmaltação tradicional nas mãos e nos pés.', 60, 80, '', 0],
      ['Arte', 'Nail Art', 'Desenho exclusivo nas unhas que você escolher. Valor por conjunto.', 40, 40, '', 0],
      ['Cuidados', 'Remoção de Alongamento', 'Retirada cuidadosa, sem agredir a unha natural.', 40, 40, '', 0]
    ]
  },
  cilios: {
    nome: 'Cílios', rotulo: 'Studio de cílios', slogan: 'Extensão de cílios e lash lifting',
    manchete: 'Um olhar que acorda pronto.',
    boasVindas: 'Extensão de cílios, manutenção e lash lifting com hora marcada. Escolha a técnica, veja os horários livres e garanta a sua vaga em poucos toques.',
    referencia: 'uma foto dos seus olhos e a referência do volume que você quer',
    obs: 'Volume, curvatura, se é a primeira vez ou se tem alguma alergia',
    cores: { fundo: '#0d0c10', destaque: '#cdb48c', apoio: '#3d3656' }, estilo: 'elegante',
    servicos: [
      ['Extensão', 'Extensão Fio a Fio', 'Efeito natural, um fio aplicado em cada cílio.', 150, 120, '', 0],
      ['Extensão', 'Volume Brasileiro', 'Mais densidade com fios em formato de Y, leve e marcante.', 170, 130, '', 0],
      ['Extensão', 'Volume Russo', 'Leques feitos à mão para um olhar cheio e sofisticado.', 200, 150, '', 0],
      ['Manutenção', 'Manutenção de Extensão', 'Reposição dos fios em até 21 dias da aplicação.', 100, 80, '', 0],
      ['Lifting', 'Lash Lifting', 'Curvatura e alongamento dos seus cílios naturais, com tintura.', 120, 60, '', 0],
      ['Cuidados', 'Remoção de Extensão', 'Retirada segura, sem danificar os fios naturais.', 40, 30, '', 0]
    ]
  },
  sobrancelha: {
    nome: 'Sobrancelha', rotulo: 'Studio de sobrancelhas', slogan: 'Design, henna e micropigmentação',
    manchete: 'O detalhe que muda o rosto inteiro.',
    boasVindas: 'Design de sobrancelhas, henna, brow lamination e micropigmentação com hora marcada. Escolha o serviço e garanta a sua vaga em poucos toques.',
    referencia: 'uma foto das suas sobrancelhas e a referência que você gosta',
    obs: 'Se já fez micropigmentação, se tem alergia ou o formato que você prefere',
    cores: { fundo: '#f6efe8', destaque: '#8c5a3c', apoio: '#c9a27e' }, estilo: 'moderno',
    servicos: [
      ['Design', 'Design de Sobrancelha', 'Mapeamento do rosto e modelagem com pinça.', 45, 40, '', 0],
      ['Design', 'Design com Henna', 'Design completo com henna para preencher e definir.', 60, 50, '', 0],
      ['Design', 'Brow Lamination', 'Fios alinhados e penteados por semanas, com efeito volumoso.', 130, 60, '', 0],
      ['Micropigmentação', 'Micropigmentação Fio a Fio', 'Desenho fio a fio que imita os pelos naturais. Inclui avaliação.', 450, 150, '', 0],
      ['Micropigmentação', 'Retoque de Micropigmentação', 'Retoque entre 30 e 60 dias da primeira sessão.', 180, 90, '', 0],
      ['Depilação', 'Buço com Cera', 'Remoção rápida e delicada com cera morna.', 20, 15, '', 0]
    ]
  },
  cabelo: {
    nome: 'Cabelo', rotulo: 'Salão de cabelo', slogan: 'Corte, cor e tratamento',
    manchete: 'O cabelo que tem a sua cara.',
    boasVindas: 'Corte, coloração, mechas e tratamentos com hora marcada. Escolha o serviço, veja os horários livres e garanta a sua vaga em poucos toques.',
    referencia: 'uma foto do seu cabelo hoje e a referência do que você quer',
    obs: 'Comprimento, química que já tem no cabelo ou a referência que você gosta',
    cores: { fundo: '#101315', destaque: '#d2a76a', apoio: '#2d4c55' }, estilo: 'moderno',
    servicos: [
      ['Corte', 'Corte Feminino', 'Corte personalizado com lavagem e finalização.', 90, 60, '', 0],
      ['Corte', 'Corte Masculino', 'Corte na máquina e tesoura com acabamento.', 50, 40, '', 0],
      ['Finalização', 'Escova', 'Lavagem e escova lisa ou modelada.', 60, 45, '', 0],
      ['Cor', 'Coloração', 'Cor uniforme da raiz às pontas, com tonalizante.', 180, 120, '', 0],
      ['Cor', 'Mechas e Luzes', 'Iluminação personalizada. O valor final depende do comprimento.', 380, 240, '', 0],
      ['Tratamento', 'Hidratação Profunda', 'Reposição de água e brilho para fios ressecados.', 80, 45, '', 0],
      ['Tratamento', 'Progressiva', 'Alisamento e redução de volume com acabamento natural.', 300, 180, '', 0]
    ]
  },
  estetica: {
    nome: 'Estética', rotulo: 'Clínica de estética', slogan: 'Cuidados com a pele e o corpo',
    manchete: 'Tempo para cuidar de você.',
    boasVindas: 'Limpeza de pele, peeling, drenagem e massagens com hora marcada. Escolha o tratamento, veja os horários livres e garanta a sua vaga em poucos toques.',
    referencia: 'o que você quer tratar e se tem alguma condição de saúde',
    obs: 'Se está grávida, se usa algum ácido ou medicamento, ou o que quer tratar',
    cores: { fundo: '#f2f5f1', destaque: '#4e7a67', apoio: '#a7c4b5' }, estilo: 'moderno',
    servicos: [
      ['Facial', 'Limpeza de Pele', 'Higienização, extração e máscara calmante.', 150, 90, '', 0],
      ['Facial', 'Peeling Químico', 'Renovação da pele para manchas e textura.', 180, 60, '', 0],
      ['Facial', 'Radiofrequência Facial', 'Estímulo de colágeno para firmeza e contorno.', 160, 50, '', 0],
      ['Corporal', 'Drenagem Linfática', 'Reduz o inchaço e melhora a circulação.', 120, 60, '', 0],
      ['Corporal', 'Massagem Relaxante', 'Movimentos lentos para aliviar a tensão do corpo.', 130, 60, '', 0],
      ['Depilação', 'Depilação de Perna Inteira', 'Depilação com cera, da virilha aos pés.', 70, 40, '', 0]
    ]
  }
};

function politicaPadrao(modo, pct) {
  if (modo === 'sinal') {
    return 'O sinal de ' + pct + '% garante o seu horário e é descontado do valor total no dia do atendimento. ' +
      'A reserva é confirmada assim que o comprovante for conferido. ' +
      'Remarcações pedidas com pelo menos 24 horas de antecedência mantêm o sinal. ' +
      'Cancelamentos com menos de 24 horas ou ausência sem aviso não têm o sinal devolvido. ' +
      'Tolerância de atraso: 15 minutos.';
  }
  return 'Se precisar remarcar ou cancelar, avise com pelo menos 24 horas de antecedência pelo WhatsApp. ' +
    'Tolerância de atraso: 15 minutos. Depois disso, o horário pode ser encurtado ou remarcado.';
}

var CONFIG_PADRAO = {
  nome: 'Seu Studio',
  slogan: TIPOS_STUDIO.unhas.slogan,
  manchete: TIPOS_STUDIO.unhas.manchete,
  tipo: 'unhas',
  logo: '',
  corFundo: TIPOS_STUDIO.unhas.cores.fundo,
  corDestaque: TIPOS_STUDIO.unhas.cores.destaque,
  corApoio: TIPOS_STUDIO.unhas.cores.apoio,
  estiloLetra: 'elegante',
  brilhos: 'sim',
  whatsapp: '',
  instagram: '',
  endereco: '',
  mapa: '',
  modoPagamento: 'sinal', // sinal = Pix de uma parte; sem = sem sinal; orcamento = sem preço, valor combinado no WhatsApp
  confirmarAuto: 'não', // sem sinal: a reserva já nasce confirmada?
  pixChave: '',
  pixTipo: 'telefone',
  pixNome: '',
  pixCidade: '',
  sinalPct: 20,
  intervalo: 30,
  antecedenciaHoras: 3,
  diasAgenda: 45,
  prazoSinalHoras: 12,
  inicioAtendimento: '', // aaaa-mm-dd: antes dessa data o app não oferece horários
  maxPorDia: 0, // 0 = sem limite de atendimentos por dia
  descontoIndicacao: 15, // % de desconto por amiga nova atendida pelo link de quem indicou
  fuso: 'America/Sao_Paulo',
  parceriaInicio: '08:00', // agenda das parceiras: horário próprio, sem custo
  parceriaFim: '20:00',
  parceriaDias: '1,2,3,4,5,6', // 0 = domingo ... 6 = sábado
  parceriaAntecedenciaHoras: 12,
  politica: politicaPadrao('sinal', 20),
  boasVindas: TIPOS_STUDIO.unhas.boasVindas
};

// dia: 0 = domingo ... 6 = sábado
var HORARIOS_PADRAO = [
  [0, false, '09:00', '13:00', '', ''],
  [1, true, '08:00', '18:00', '12:00', '13:00'],
  [2, true, '08:00', '18:00', '12:00', '13:00'],
  [3, true, '08:00', '18:00', '12:00', '13:00'],
  [4, true, '08:00', '18:00', '12:00', '13:00'],
  [5, true, '08:00', '18:00', '12:00', '13:00'],
  [6, true, '08:00', '14:00', '', '']
];

var NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
var DIAS_PLURAL = ['aos domingos', 'às segundas', 'às terças', 'às quartas', 'às quintas', 'às sextas', 'aos sábados'];

var EVENTOS_WEBHOOK = {
  'reserva.criada': 'Reserva criada',
  'reserva.confirmada': 'Reserva confirmada',
  'reserva.concluida': 'Atendimento concluído',
  'reserva.cancelada': 'Reserva cancelada',
  'reserva.faltou': 'Cliente não compareceu',
  'reserva.remarcada': 'Reserva remarcada',
  'reserva.reaberta': 'Reserva reaberta'
};
var EVENTO_DO_STATUS = { aguardando: 'reserva.reaberta', confirmado: 'reserva.confirmada', concluido: 'reserva.concluida', cancelado: 'reserva.cancelada', faltou: 'reserva.faltou' };

// O que a chave de API deixa fazer de fora (CRM, automações, outro site).
var ACOES_API = ['painel', 'agendaStudio', 'pendentes', 'grade', 'status', 'remarcar', 'reservarStudio', 'observacao', 'valor', 'clientes', 'resumo'];

function servicosDoTipo(tipo) {
  var t = TIPOS_STUDIO[tipo] || TIPOS_STUDIO.unhas;
  return t.servicos.map(function (s, i) {
    return { id: 's' + (i + 1), categoria: s[0], nome: s[1], descricao: s[2], preco: s[3], duracao: s[4], ativo: 'sim', ordem: i + 1, complementos: s[5] || '', maxComplementos: s[6] || 0 };
  });
}

function criarServidorAgenda(db) {
  var ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var PREFIXO = 'AG-';
  var SESSAO_DIAS = 30;

  // ---------- utilidades ----------
  function num(v) { var n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  function txt(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200); }
  function texto(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, max || 1000); }
  function digitos(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
  function sim(v) { return v === true || /^(sim|s|true|1|x|ativo)$/i.test(String(v).trim()); }
  function arred(v) { return Math.round(v * 100) / 100; }
  function minutos(h) { var p = String(h).split(':'); return Number(p[0]) * 60 + Number(p[1] || 0); }
  function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function horaValida(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h)); }
  function dataValida(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d)); }
  function corValida(c) { return /^#[0-9a-f]{6}$/i.test(String(c)); }
  function somarDias(d, n) {
    var p = d.split('-').map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  function diaSemana(d) { var p = d.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay(); }
  function fone(v) {
    var d = digitos(v);
    if ((d.length === 12 || d.length === 13) && d.indexOf('55') === 0) d = d.slice(2);
    return (d.length === 10 || d.length === 11) ? d : '';
  }
  function falha(msg, codigo) { var e = new Error(msg); e.publico = true; e.codigo = codigo || ''; return e; }
  function lerJSON(chave, padrao) {
    try { var v = db.segredo(chave); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; }
  }
  function iguais(a, b) { // comparação sem atalho, para não vazar a chave pelo tempo de resposta
    a = String(a || ''); b = String(b || '');
    if (!a || a.length !== b.length) return false;
    var r = 0;
    for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }

  // ---------- leitura ----------
  function config() {
    var c = db.lerConfig(), r = {};
    CHAVES_CONFIG.forEach(function (k) { r[k] = (c[k] === undefined || c[k] === '') ? CONFIG_PADRAO[k] : c[k]; });
    ['sinalPct', 'intervalo', 'antecedenciaHoras', 'diasAgenda', 'prazoSinalHoras', 'maxPorDia', 'descontoIndicacao', 'parceriaAntecedenciaHoras'].forEach(function (k) { r[k] = num(r[k]); });
    if (!horaValida(r.parceriaInicio)) r.parceriaInicio = CONFIG_PADRAO.parceriaInicio;
    if (!horaValida(r.parceriaFim)) r.parceriaFim = CONFIG_PADRAO.parceriaFim;
    r.parceriaDias = String(r.parceriaDias == null ? '' : r.parceriaDias).split(',').filter(function (d) { return d !== ''; }).map(Number).filter(function (d) { return d >= 0 && d <= 6; }).join(',');
    r.inicioAtendimento = dataValida(r.inicioAtendimento) ? String(r.inicioAtendimento) : '';
    // planilhas antigas guardavam "modoOrcamento: sim"
    if (MODOS_PAGAMENTO.indexOf(r.modoPagamento) < 0) r.modoPagamento = 'sinal';
    if ((c.modoPagamento === undefined || c.modoPagamento === '') && sim(c.modoOrcamento)) r.modoPagamento = 'orcamento';
    if (r.modoPagamento === 'sinal' && r.sinalPct <= 0) r.modoPagamento = 'sem';
    r.modoOrcamento = r.modoPagamento === 'orcamento';
    r.semSinal = r.modoPagamento !== 'sinal';
    r.confirmarAuto = sim(r.confirmarAuto);
    r.brilhos = sim(r.brilhos);
    if (!TIPOS_STUDIO[r.tipo]) r.tipo = 'unhas';
    if (FUSOS.indexOf(r.fuso) < 0) r.fuso = CONFIG_PADRAO.fuso;
    ['corFundo', 'corDestaque', 'corApoio'].forEach(function (k) { if (!corValida(r[k])) r[k] = CONFIG_PADRAO[k]; });
    if (r.estiloLetra !== 'moderno') r.estiloLetra = 'elegante';
    ['instagram', 'endereco', 'mapa', 'logo', 'pixNome', 'pixCidade', 'pixChave', 'whatsapp'].forEach(function (k) { if (c[k] === '' || c[k] === undefined) r[k] = ''; });
    var t = TIPOS_STUDIO[r.tipo];
    r.referencia = t.referencia;
    r.dicaObs = t.obs;
    r.rotuloTipo = t.rotulo;
    return r;
  }

  // Complementos são opções inclusas no valor do serviço (sem custo extra), guardadas uma por linha.
  function listaComplementos(v) {
    var vistos = {};
    return (Array.isArray(v) ? v : String(v == null ? '' : v).split(/\r?\n|;/))
      .map(function (x) { return txt(x, 60); })
      .filter(function (x) { var k = x.toLowerCase(); if (!x || vistos[k]) return false; vistos[k] = true; return true; })
      .slice(0, 30);
  }

  // Valida o que a cliente escolheu ({ idDoServico: [nomes] }) e devolve o texto para a reserva.
  function textoComplementos(escolhidos, lista) {
    var partes = [];
    lista.forEach(function (s) {
      var pedidos = escolhidos && Array.isArray(escolhidos[s.id]) ? escolhidos[s.id] : [];
      var validos = [], vistos = {};
      pedidos.forEach(function (n) {
        var achado = s.complementos.filter(function (c) { return c.toLowerCase() === String(n).trim().toLowerCase(); })[0];
        if (achado && !vistos[achado]) { vistos[achado] = true; validos.push(achado); }
      });
      if (s.maxComplementos && validos.length > s.maxComplementos) {
        throw falha('Em "' + s.nome + '" dá para escolher até ' + s.maxComplementos + (s.maxComplementos === 1 ? ' complemento.' : ' complementos.'));
      }
      if (validos.length) partes.push(lista.length > 1 ? s.nome + ': ' + validos.join(', ') : validos.join(', '));
    });
    return partes.join(' | ');
  }

  function servicos() {
    return db.listar('servicos').map(function (s) {
      return {
        id: txt(s.id, 40), categoria: txt(s.categoria, 40) || 'Serviços', nome: txt(s.nome, 80),
        descricao: txt(s.descricao, 240), preco: arred(num(s.preco)), duracao: Math.round(num(s.duracao)),
        ativo: sim(s.ativo), ordem: num(s.ordem),
        complementos: listaComplementos(s.complementos),
        maxComplementos: Math.max(0, Math.round(num(s.maxComplementos)))
      };
    }).filter(function (s) { return s.id && s.nome; })
      .sort(function (a, b) { return a.ordem - b.ordem; });
  }

  function horarios() {
    var lista = db.listar('horarios'), r = [];
    for (var d = 0; d < 7; d++) {
      var h = lista.filter(function (x) { return num(x.dia) === d; })[0];
      r.push(h ? {
        dia: d, aberto: sim(h.aberto), inicio: horaValida(h.inicio) ? h.inicio : '08:00',
        fim: horaValida(h.fim) ? h.fim : '18:00',
        pausaInicio: horaValida(h.pausaInicio) ? h.pausaInicio : '', pausaFim: horaValida(h.pausaFim) ? h.pausaFim : ''
      } : { dia: d, aberto: false, inicio: '08:00', fim: '18:00', pausaInicio: '', pausaFim: '' });
    }
    return r;
  }

  function bloqueios() {
    return db.listar('bloqueios').map(function (b) { return { data: txt(b.data, 10), motivo: txt(b.motivo, 80) }; })
      .filter(function (b) { return dataValida(b.data); })
      .sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  }

  function reservas() {
    return db.listar('agendamentos').map(function (r) {
      return {
        codigo: txt(r.codigo, 12), criadoEm: txt(r.criadoEm, 25), data: txt(r.data, 10), hora: txt(r.hora, 5),
        duracao: Math.round(num(r.duracao)), cliente: txt(r.cliente, 60), whatsapp: digitos(r.whatsapp),
        nascimento: txt(r.nascimento, 10), servicos: txt(r.servicos, 400), servicoIds: txt(r.servicoIds, 300),
        total: arred(num(r.total)), sinal: arred(num(r.sinal)),
        status: STATUS_RESERVA.indexOf(String(r.status).toLowerCase()) >= 0 ? String(r.status).toLowerCase() : 'aguardando',
        origem: txt(r.origem, 10), obs: texto(r.obs, 400), atualizadoEm: txt(r.atualizadoEm, 25),
        indicacao: txt(r.indicacao, 20).toUpperCase(), complementos: txt(r.complementos, 600)
      };
    }).filter(function (r) { return r.codigo && dataValida(r.data); });
  }

  // ---------- divulgação ----------
  function divulgadores() {
    return db.listar('divulgadores').map(function (d) {
      return {
        id: txt(d.id, 40), codigo: txt(d.codigo, 20).toUpperCase(), tipo: d.tipo === 'cliente' ? 'cliente' : 'influenciadora',
        nome: txt(d.nome, 60), whatsapp: digitos(d.whatsapp), instagram: txt(d.instagram, 40),
        senhaHash: txt(d.senhaHash, 80), salt: txt(d.salt, 60), ativo: d.ativo === '' || d.ativo === undefined ? true : sim(d.ativo),
        visitas: Math.round(num(d.visitas)), descontosUsados: Math.round(num(d.descontosUsados)), criadoEm: txt(d.criadoEm, 25)
      };
    }).filter(function (d) { return d.id && d.codigo; });
  }

  // Só contam reservas que chegaram pelo link; cada cliente nova atendida vale um desconto (para clientes que divulgam).
  function metricas(d, todas) {
    var minhas = todas.filter(function (r) { return r.indicacao === d.codigo; });
    var concluidas = minhas.filter(function (r) { return r.status === 'concluido'; });
    var pessoas = {};
    concluidas.forEach(function (r) { pessoas[r.whatsapp] = true; });
    var conquistadas = Object.keys(pessoas).length;
    return {
      visitas: d.visitas, reservas: minhas.filter(function (r) { return r.status !== 'cancelado'; }).length,
      atendimentos: concluidas.length, clientes: conquistadas,
      valor: arred(concluidas.reduce(function (a, r) { return a + r.total; }, 0)),
      descontos: d.tipo === 'cliente' ? Math.max(0, conquistadas - d.descontosUsados) : 0, descontosUsados: d.descontosUsados
    };
  }

  function limparInsta(v) {
    return txt(v, 60).replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30);
  }

  function novoCodigoDiv(nome, existentes) {
    var base = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
      .replace(/[^A-Z]+/g, ' ').trim().split(' ')[0].slice(0, 10) || 'AMIGA';
    var usados = {};
    existentes.forEach(function (d) { usados[d.codigo] = true; });
    for (var n = 0; n < 50; n++) {
      var semente = db.uuid().replace(/-/g, ''), c = base + '-';
      for (var i = 0; i < 3; i++) c += ALFABETO[parseInt(semente.substr(i * 2, 2), 16) % ALFABETO.length];
      if (!usados[c]) return c;
    }
    throw falha('Não foi possível gerar o seu link. Tente de novo.');
  }

  // Sessão sem guardar nada: o token carrega id e validade, assinados com uma chave secreta do servidor.
  // Trocar a senha muda a assinatura e derruba as sessões antigas.
  function chaveDiv() {
    var k = db.segredo('chaveDiv');
    if (!k) { k = db.uuid() + db.uuid(); db.segredo('chaveDiv', k); }
    return k;
  }
  function assinaturaDiv(d, exp) { return db.hash(chaveDiv() + '|' + d.id + '|' + exp + '|' + d.senhaHash).slice(0, 40); }
  function tokenDiv(d) { var exp = Date.now() + 60 * 864e5; return d.id + '.' + exp + '.' + assinaturaDiv(d, exp); }
  function lerTokenDiv(token) {
    var partes = String(token || '').split('.');
    var d = partes.length === 3 && Number(partes[1]) > Date.now() ? divulgadores().filter(function (x) { return x.id === partes[0]; })[0] : null;
    if (!d || assinaturaDiv(d, partes[1]) !== partes[2]) throw falha('Sua sessão expirou. Entre de novo.', 'auth');
    if (!d.ativo) throw falha('Seu link de divulgação está pausado. Fale com o studio.', 'auth');
    return d;
  }

  function painelDiv(d) {
    var todas = reservas();
    return {
      perfil: { nome: d.nome, codigo: d.codigo, tipo: d.tipo, instagram: d.instagram },
      metricas: metricas(d, todas),
      horarios: d.tipo !== 'influenciadora' ? [] : todas.filter(function (r) { return r.whatsapp === d.whatsapp && r.origem === 'parceria'; })
        .sort(function (a, b) { return a.data + a.hora < b.data + b.hora ? 1 : -1; }).slice(0, 20).map(publica),
      desconto: config().descontoIndicacao,
      indicadas: todas.filter(function (r) { return r.indicacao === d.codigo; })
        .sort(function (a, b) { return a.criadoEm < b.criadoEm ? 1 : -1; }).slice(0, 60)
        .map(function (r) { return { nome: r.cliente.split(' ')[0], data: r.data, status: r.status }; })
    };
  }

  // Indicação só vale para cliente nova no studio, e ninguém indica a si mesma.
  function indicacaoValida(codigo, whats, todas) {
    codigo = txt(codigo, 20).toUpperCase();
    if (!codigo) return '';
    var d = divulgadores().filter(function (x) { return x.codigo === codigo && x.ativo; })[0];
    if (!d || d.whatsapp === whats) return '';
    var jaCliente = todas.some(function (r) { return r.whatsapp === whats && r.status !== 'cancelado'; });
    return jaCliente ? '' : codigo;
  }

  // ---------- feed de fotos dos trabalhos ----------
  function fotos() {
    return db.listar('fotos').map(function (f) {
      return {
        id: txt(f.id, 40), arquivo: txt(f.arquivo, 120), url: String(f.url || ''), procedimento: txt(f.procedimento, 80),
        detalhes: listaComplementos(f.detalhes), ativo: f.ativo === '' || f.ativo === undefined ? true : sim(f.ativo), criadoEm: txt(f.criadoEm, 25)
      };
    }).filter(function (f) { return f.id && f.url; })
      .sort(function (a, b) { return a.criadoEm < b.criadoEm ? 1 : -1; });
  }
  function fotoPublica(f) { return { id: f.id, url: f.url, procedimento: f.procedimento, detalhes: f.detalhes }; }

  function exigirParceira(d) {
    if (d.tipo !== 'influenciadora') throw falha('A agenda de parceria é exclusiva para parceiras.');
    return d;
  }

  function publica(r) {
    return {
      codigo: r.codigo, data: r.data, hora: r.hora, duracao: r.duracao, cliente: r.cliente, whatsapp: r.whatsapp,
      servicos: r.servicos, complementos: r.complementos, total: r.total, sinal: r.sinal, status: r.status, criadoEm: r.criadoEm
    };
  }

  function configPublica(c) {
    var r = {};
    CHAVES_CONFIG.forEach(function (k) { r[k] = c[k]; });
    ['modoOrcamento', 'semSinal', 'referencia', 'dicaObs', 'rotuloTipo'].forEach(function (k) { r[k] = c[k]; });
    return r;
  }

  // ---------- integrações: webhooks de saída ----------
  function webhooks() {
    return lerJSON('webhooks', []).filter(function (w) { return w && w.id && /^https:\/\//i.test(w.url); });
  }
  function chaveAssinatura() {
    var k = db.segredo('webhookSegredo');
    if (!k) { k = (db.uuid() + db.uuid()).replace(/-/g, ''); db.segredo('webhookSegredo', k); }
    return k;
  }
  function registrar(itens) {
    var log = lerJSON('webhookLog', []);
    log = itens.concat(log).slice(0, 30);
    db.segredo('webhookLog', JSON.stringify(log));
  }
  function reservaExterna(r) {
    var o = publica(r);
    o.obs = r.obs || '';
    o.origem = r.origem || '';
    o.indicacao = r.indicacao || '';
    return o;
  }
  // Envia o evento para cada endereço cadastrado. Nunca derruba a ação que o disparou.
  function disparar(evento, dados, soEste) {
    try {
      var alvos = webhooks().filter(function (w) {
        return soEste ? w.id === soEste : (w.ativo !== false && (w.eventos || []).indexOf(evento) >= 0);
      });
      if (!alvos.length) return [];
      var rel = db.relogio();
      var corpo = JSON.stringify({ evento: evento, id: db.uuid(), enviadoEm: rel.iso, studio: config().nome, dados: dados });
      var assinatura = db.hmac ? db.hmac(corpo, chaveAssinatura()) : db.hash(chaveAssinatura() + corpo);
      var pedidos = alvos.map(function (w) {
        return { url: w.url, corpo: corpo, cabecalhos: { 'X-Agenda-Evento': evento, 'X-Agenda-Assinatura': 'sha256=' + assinatura } };
      });
      var respostas = db.enviar ? db.enviar(pedidos) : pedidos.map(function () { return { status: 0, simulado: true }; });
      var itens = alvos.map(function (w, i) {
        var r = respostas[i] || {};
        return { em: rel.iso, evento: evento, url: w.url.replace(/^https:\/\//i, '').slice(0, 60), status: r.status || 0, ok: !!r.simulado || (r.status >= 200 && r.status < 300), simulado: !!r.simulado };
      });
      registrar(itens);
      return itens;
    } catch (e) {
      db.log(e);
      return [];
    }
  }

  // ---------- grade de horários ----------
  function diasEntre(a, b) {
    var x = a.split('-').map(Number), y = b.split('-').map(Number);
    return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5);
  }

  // parceria = agenda das parceiras (influenciadoras): horário próprio, sem limite de atendimentos por dia.
  function grade(data, duracao, ignorarCodigo, todas, cfg, hors, bloqs, parceria) {
    var c = cfg || config(), rel = db.relogio();
    if (!dataValida(data)) throw falha('Data inválida.');
    if (data < rel.data) return { livres: [], motivo: 'Essa data já passou.' };
    if (data > somarDias(rel.data, c.diasAgenda || 45)) return { livres: [], motivo: 'A agenda dessa data ainda não abriu.' };
    if (c.inicioAtendimento && data < c.inicioAtendimento) {
      return { livres: [], motivo: 'Os atendimentos começam em ' + c.inicioAtendimento.split('-').reverse().join('/') + '.', fechado: true };
    }
    var bloq = (bloqs || bloqueios()).filter(function (b) { return b.data === data; })[0];
    if (bloq) return { livres: [], motivo: bloq.motivo || 'Fechado nesta data.', fechado: true };
    var ds = diaSemana(data);
    var h = parceria
      ? { dia: ds, aberto: String(c.parceriaDias).split(',').map(Number).indexOf(ds) >= 0, inicio: c.parceriaInicio, fim: c.parceriaFim, pausaInicio: '', pausaFim: '' }
      : (hors || horarios())[ds];
    if (!h.aberto) return { livres: [], motivo: 'Não atendemos ' + DIAS_PLURAL[h.dia] + '.', fechado: true };

    var passo = Math.max(10, c.intervalo || 30);
    // A antecedência vale a partir de agora, atravessando os dias (72 h = só a partir de daqui a 3 dias).
    var antecedencia = parceria ? c.parceriaAntecedenciaHoras : c.antecedenciaHoras;
    var limite = rel.minutos + Math.round((antecedencia || 0) * 60) - diasEntre(rel.data, data) * 1440;
    var doDia = (todas || reservas()).filter(function (r) {
      return r.data === data && STATUS_OCUPAM.indexOf(r.status) >= 0 && r.codigo !== ignorarCodigo;
    });
    var ocupados = doDia.map(function (r) { var i = minutos(r.hora); return { i: i, f: i + r.duracao }; });
    // O limite por dia vale só para clientes: horário de parceria não conta.
    var deClientes = doDia.filter(function (r) { return r.origem !== 'parceria'; }).length;
    if (!parceria && c.maxPorDia > 0 && deClientes >= c.maxPorDia) return { livres: [], motivo: 'A agenda desse dia já está completa.' };
    var pausa = h.pausaInicio && h.pausaFim ? { i: minutos(h.pausaInicio), f: minutos(h.pausaFim) } : null;

    var livres = [];
    for (var t = minutos(h.inicio); t + duracao <= minutos(h.fim); t += passo) {
      var fim = t + duracao;
      if (t <= limite) continue;
      if (pausa && t < pausa.f && fim > pausa.i) continue;
      if (ocupados.some(function (o) { return t < o.f && fim > o.i; })) continue;
      livres.push(hhmm(t));
      if (!parceria && c.maxPorDia === 1) break; // um atendimento por dia: só o primeiro horário do expediente
    }
    var cedo = !livres.length && limite > minutos(h.inicio);
    return { livres: livres, motivo: livres.length ? '' : cedo ? 'Reservas para este dia precisam de mais antecedência.' : 'Todos os horários desse dia já foram reservados.' };
  }

  function diasDisponiveis(duracao, parceria) {
    var c = config(), hors = horarios(), bloqs = bloqueios(), todas = reservas(), rel = db.relogio(), dias = [];
    for (var i = 0; i <= (c.diasAgenda || 45); i++) {
      var d = somarDias(rel.data, i);
      if (c.inicioAtendimento && d < c.inicioAtendimento) continue; // a fita de dias já começa no primeiro dia de atendimento
      var g = grade(d, duracao, '', todas, c, hors, bloqs, parceria);
      dias.push({ data: d, livres: g.livres, motivo: g.motivo, fechado: !!g.fechado });
    }
    return dias;
  }

  function escolherServicos(ids, incluirInativos) {
    var mapa = servicos(), vistos = {}, lista = [];
    (Array.isArray(ids) ? ids : []).slice(0, 10).forEach(function (id) {
      id = String(id);
      if (vistos[id]) return;
      var s = mapa.filter(function (x) { return x.id === id && (x.ativo || incluirInativos); })[0];
      if (s) { vistos[id] = true; lista.push(s); }
    });
    if (!lista.length) throw falha('Escolha pelo menos um serviço.');
    var duracao = lista.reduce(function (a, s) { return a + s.duracao; }, 0);
    var total = arred(lista.reduce(function (a, s) { return a + s.preco; }, 0));
    return { lista: lista, duracao: Math.max(15, duracao), total: total };
  }

  function novoCodigo(existentes) {
    var usados = {};
    existentes.forEach(function (r) { usados[r.codigo] = true; });
    for (var n = 0; n < 50; n++) {
      var c = PREFIXO;
      var semente = db.uuid().replace(/-/g, '');
      for (var i = 0; i < 4; i++) c += ALFABETO[parseInt(semente.substr(i * 2, 2), 16) % ALFABETO.length];
      if (!usados[c]) return c;
    }
    throw falha('Não foi possível gerar o código da reserva. Tente de novo.');
  }

  function normalizarCodigo(c) {
    var v = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v.length === 6 && /^[A-Z]{2}/.test(v)) v = v.slice(2);
    return v.length === 4 ? PREFIXO + v : '';
  }

  function salvarCliente(whats, nome, nascimento) {
    var agora = db.relogio().iso;
    var existe = db.listar('clientes').some(function (c) { return digitos(c.whatsapp) === whats; });
    if (existe) {
      var patch = { nome: nome, atualizadoEm: agora };
      if (nascimento) patch.nascimento = nascimento;
      db.atualizar('clientes', 'whatsapp', whats, patch);
    } else {
      db.inserir('clientes', { whatsapp: whats, nome: nome, nascimento: nascimento, criadoEm: agora, atualizadoEm: agora });
    }
  }

  function criarReserva(p, doStudio, parceira) {
    var c = config();
    if (parceira) p = Object.assign({}, p, { nome: parceira.nome, whatsapp: parceira.whatsapp, indicacao: '' });
    var nome = txt(p.nome, 60);
    if (nome.length < 2) throw falha('Informe o nome completo.');
    var whats = fone(p.whatsapp);
    if (!whats) throw falha('Informe um WhatsApp válido com DDD.');
    var nascimento = dataValida(p.nascimento) ? p.nascimento : '';
    var escolha = escolherServicos(p.servicoIds, doStudio);
    var complementos = textoComplementos(p.complementos, escolha.lista);
    var data = txt(p.data, 10), hora = txt(p.hora, 5);
    if (!dataValida(data) || !horaValida(hora)) throw falha('Escolha o dia e o horário.');
    var encaixe = doStudio && sim(p.encaixe);

    var reserva = db.comTrava(function () {
      var todas = reservas(), rel = db.relogio();
      if (!doStudio && !parceira) {
        var abertas = todas.filter(function (r) { return r.whatsapp === whats && r.status === 'aguardando' && r.data >= rel.data; });
        if (abertas.length >= 2) throw falha('Você já tem reservas aguardando confirmação. Conclua essas primeiro ou fale com o studio.');
        // Freio contra quem tenta lotar a agenda com reservas falsas: no máximo 12 reservas pelo app a cada 10 minutos.
        var agoraMs = Date.now();
        var recentes = lerJSON('ritmo', []).filter(function (t) { return agoraMs - t < 10 * 6e4; });
        if (recentes.length >= 12) throw falha('Muitas reservas ao mesmo tempo agora. Tente de novo em alguns minutos ou chame o studio no WhatsApp.');
      }
      if (!encaixe) {
        var g = grade(data, escolha.duracao, '', todas, c, null, null, !!parceira);
        if (g.livres.indexOf(hora) < 0) throw falha('Esse horário acabou de ser reservado. Escolha outro, por favor.', 'ocupado');
      } else if (data < rel.data) {
        throw falha('Não dá para encaixar numa data que já passou.');
      }
      var status = parceira ? 'confirmado' : doStudio ? (p.status === 'confirmado' ? 'confirmado' : 'aguardando')
        : (c.semSinal && c.confirmarAuto ? 'confirmado' : 'aguardando');
      var r = {
        codigo: novoCodigo(todas), criadoEm: rel.iso, data: data, hora: hora, duracao: escolha.duracao,
        cliente: nome, whatsapp: whats, nascimento: nascimento,
        servicos: escolha.lista.map(function (s) { return s.nome; }).join(' + '),
        servicoIds: escolha.lista.map(function (s) { return s.id; }).join(','),
        total: c.modoOrcamento || parceira ? 0 : escolha.total,
        sinal: c.semSinal || parceira ? 0 : arred(escolha.total * (c.sinalPct || 0) / 100),
        status: status, origem: parceira ? 'parceria' : doStudio ? 'studio' : 'app', obs: texto(p.obs, 400), atualizadoEm: rel.iso,
        indicacao: parceira ? '' : indicacaoValida(p.indicacao, whats, todas),
        complementos: complementos
      };
      db.inserir('agendamentos', r);
      salvarCliente(whats, nome, nascimento);
      if (!doStudio && !parceira) { recentes.push(agoraMs); db.segredo('ritmo', JSON.stringify(recentes)); }
      return r;
    });
    disparar('reserva.criada', reservaExterna(reserva));
    return doStudio ? reserva : publica(reserva);
  }

  // ---------- sessão do painel ----------
  function temSenha() { return !!db.segredo('senhaHash'); }

  function conferirSenha(senha) {
    var salt = db.segredo('salt'), hash = db.segredo('senhaHash');
    if (!hash) throw falha('A senha do painel ainda não foi criada. Abra a tela "Ligar o sistema" no painel.', 'sem-senha');
    return db.hash(salt + String(senha || '')) === hash;
  }

  function definirSenha(nova) {
    var salt = db.uuid();
    db.segredo('salt', salt);
    db.segredo('senhaHash', db.hash(salt + nova));
  }

  function abrirSessao() {
    var agora = Date.now(), sessoes = lerJSON('sessoes', {});
    Object.keys(sessoes).forEach(function (k) { if (sessoes[k] < agora) delete sessoes[k]; });
    var chaves = Object.keys(sessoes).sort(function (a, b) { return sessoes[a] - sessoes[b]; });
    while (chaves.length >= 8) delete sessoes[chaves.shift()];
    var token = (db.uuid() + db.uuid()).replace(/-/g, '');
    sessoes[token] = agora + SESSAO_DIAS * 864e5;
    db.segredo('sessoes', JSON.stringify(sessoes));
    return token;
  }

  function autenticar(token) {
    var sessoes = lerJSON('sessoes', {});
    if (!token || !sessoes[token] || sessoes[token] < Date.now()) throw falha('Sua sessão expirou. Entre de novo.', 'auth');
  }

  function conferirChaveApi(chave) {
    var agora = Date.now(), falhas = lerJSON('falhasApi', { n: 0, t: 0 });
    if (falhas.n >= 20 && agora - falhas.t < 15 * 6e4) throw falha('Muitas tentativas com chave errada. Aguarde 15 minutos.', 'auth');
    if (!iguais(chave, db.segredo('chaveApi'))) {
      db.segredo('falhasApi', JSON.stringify({ n: agora - falhas.t > 15 * 6e4 ? 1 : falhas.n + 1, t: agora }));
      throw falha('Chave de API inválida.', 'auth');
    }
  }

  // ---------- ações públicas ----------
  var publicas = {
    // Usado pela tela "Ligar o sistema" para conferir se o endereço colado é deste sistema.
    estado: function () {
      var c = config();
      return { app: 'agenda-studio', versao: VERSAO_APP, temSenha: temSenha(), nome: c.nome, tipo: c.tipo, configurado: !!c.whatsapp };
    },

    // Só funciona uma vez: enquanto o painel não tem senha. Depois disso, a troca é pelo painel ou pela planilha.
    criarSenha: function (p) {
      var senha = String(p.senha || '');
      if (senha.length < 6) throw falha('A senha precisa ter pelo menos 6 caracteres.');
      return db.comTrava(function () {
        if (temSenha()) throw falha('Este sistema já tem senha. Entre com ela, ou redefina pela planilha (menu Agenda do Studio).');
        definirSenha(senha);
        return { token: abrirSessao() };
      });
    },

    vitrine: function () {
      var c = config();
      return {
        studio: configPublica(c),
        servicos: servicos().filter(function (s) { return s.ativo; })
          .map(function (s) { return { id: s.id, categoria: s.categoria, nome: s.nome, descricao: s.descricao, preco: c.modoOrcamento ? 0 : s.preco, duracao: s.duracao, complementos: s.complementos, maxComplementos: s.maxComplementos }; }),
        fotos: fotos().filter(function (f) { return f.ativo; }).slice(0, 60).map(fotoPublica),
        hoje: db.relogio().data
      };
    },

    agenda: function (p) {
      var escolha = escolherServicos(p.servicoIds, false), c = config();
      return { duracao: escolha.duracao, total: c.modoOrcamento ? 0 : escolha.total, dias: diasDisponiveis(escolha.duracao, false) };
    },

    reservar: function (p) { return criarReserva(p, false); },

    consultar: function (p) {
      var itens = (Array.isArray(p.itens) ? p.itens : []).slice(0, 20).map(function (i) {
        return { codigo: normalizarCodigo(i.codigo), whatsapp: fone(i.whatsapp) };
      }).filter(function (i) { return i.codigo && i.whatsapp; });
      if (!itens.length) return [];
      return reservas().filter(function (r) {
        return itens.some(function (i) { return i.codigo === r.codigo && i.whatsapp === r.whatsapp; });
      }).map(publica);
    },

    cancelar: function (p) {
      var codigo = normalizarCodigo(p.codigo), whats = fone(p.whatsapp);
      var r = db.comTrava(function () {
        var x = reservas().filter(function (y) { return y.codigo === codigo && y.whatsapp === whats; })[0];
        if (!x) throw falha('Reserva não encontrada.');
        if (x.status !== 'aguardando' && x.status !== 'confirmado') throw falha('Essa reserva não pode mais ser cancelada pelo app.');
        var rel = db.relogio();
        if (x.data < rel.data || (x.data === rel.data && minutos(x.hora) <= rel.minutos)) throw falha('O horário dessa reserva já passou.');
        var obs = (x.obs ? x.obs + ' | ' : '') + 'Cancelada pela cliente em ' + rel.iso.slice(0, 16).replace('T', ' ');
        db.atualizar('agendamentos', 'codigo', codigo, { status: 'cancelado', obs: obs, atualizadoEm: rel.iso });
        x.status = 'cancelado'; x.obs = obs;
        return x;
      });
      disparar('reserva.cancelada', reservaExterna(r));
      return publica(r);
    },

    entrar: function (p) {
      var agora = Date.now(), falhas = lerJSON('falhas', { n: 0, t: 0 });
      if (falhas.n >= 6 && agora - falhas.t < 15 * 6e4) throw falha('Muitas tentativas seguidas. Aguarde 15 minutos e tente de novo.');
      if (!conferirSenha(p.senha)) {
        falhas = { n: agora - falhas.t > 15 * 6e4 ? 1 : falhas.n + 1, t: agora };
        db.segredo('falhas', JSON.stringify(falhas));
        throw falha('Senha incorreta.');
      }
      db.apagarSegredo('falhas');
      return { token: abrirSessao() };
    },

    // Registra um clique no link (o app conta uma vez por aparelho).
    visita: function (p) {
      var codigo = txt(p.codigo, 20).toUpperCase();
      if (!codigo) return { valido: false };
      return db.comTrava(function () {
        var d = divulgadores().filter(function (x) { return x.codigo === codigo && x.ativo; })[0];
        if (!d) return { valido: false };
        db.atualizar('divulgadores', 'id', d.id, { visitas: d.visitas + 1 });
        return { valido: true, nome: d.nome.split(' ')[0] };
      });
    },

    divCadastrar: function (p) {
      var nome = txt(p.nome, 60), whats = fone(p.whatsapp), senha = String(p.senha || '');
      if (nome.length < 2) throw falha('Informe o seu nome.');
      if (!whats) throw falha('Informe um WhatsApp válido com DDD.');
      if (senha.length < 6) throw falha('A senha precisa ter pelo menos 6 caracteres.');
      return db.comTrava(function () {
        var todos = divulgadores(), existe = todos.filter(function (x) { return x.whatsapp === whats; })[0];
        if (existe && existe.tipo === 'influenciadora') throw falha('Esse WhatsApp já tem conta. Entre com a sua senha.');
        if (existe) throw falha('Esse WhatsApp já divulga como cliente. Fale com o studio para virar parceira.');
        var salt = db.uuid();
        var d = {
          id: db.uuid(), codigo: novoCodigoDiv(nome, todos), tipo: 'influenciadora', nome: nome, whatsapp: whats,
          instagram: limparInsta(p.instagram), senhaHash: db.hash(salt + senha), salt: salt, ativo: 'sim',
          visitas: 0, descontosUsados: 0, criadoEm: db.relogio().iso
        };
        db.inserir('divulgadores', d);
        d.ativo = true;
        return { token: tokenDiv(d), painel: painelDiv(d) };
      });
    },

    divEntrar: function (p) {
      var whats = fone(p.whatsapp), agora = Date.now(), falhas = lerJSON('falhasDiv', {}), f = falhas[whats] || { n: 0, t: 0 };
      if (f.n >= 6 && agora - f.t < 15 * 6e4) throw falha('Muitas tentativas seguidas. Aguarde 15 minutos e tente de novo.');
      var d = divulgadores().filter(function (x) { return x.whatsapp === whats && x.tipo === 'influenciadora'; })[0];
      if (!whats || !d || !d.senhaHash || db.hash(d.salt + String(p.senha || '')) !== d.senhaHash) {
        if (whats) {
          falhas[whats] = { n: agora - f.t > 15 * 6e4 ? 1 : f.n + 1, t: agora };
          var chaves = Object.keys(falhas).sort(function (a, b) { return falhas[a].t - falhas[b].t; });
          while (chaves.length > 150) delete falhas[chaves.shift()];
          db.segredo('falhasDiv', JSON.stringify(falhas));
        }
        throw falha('WhatsApp ou senha não conferem.');
      }
      if (!d.ativo) throw falha('Sua conta de parceira está pausada. Fale com o studio.');
      if (falhas[whats]) { delete falhas[whats]; db.segredo('falhasDiv', JSON.stringify(falhas)); }
      return { token: tokenDiv(d), painel: painelDiv(d) };
    },

    // Cliente que já reservou entra com o WhatsApp e o código de uma reserva sua.
    divCliente: function (p) {
      var codigo = normalizarCodigo(p.codigo), whats = fone(p.whatsapp);
      var r = reservas().filter(function (x) { return x.codigo === codigo && x.whatsapp === whats; })[0];
      if (!r) throw falha('Não encontramos uma reserva com esse código e esse WhatsApp.');
      return db.comTrava(function () {
        var todos = divulgadores(), d = todos.filter(function (x) { return x.whatsapp === whats; })[0];
        if (d && d.tipo === 'influenciadora') throw falha('Esse WhatsApp tem conta de parceira. Entre pela Área de parceiras.');
        if (!d) {
          d = {
            id: db.uuid(), codigo: novoCodigoDiv(r.cliente, todos), tipo: 'cliente', nome: r.cliente, whatsapp: whats,
            instagram: '', senhaHash: '', salt: '', ativo: 'sim', visitas: 0, descontosUsados: 0, criadoEm: db.relogio().iso
          };
          db.inserir('divulgadores', d);
          d.ativo = true;
        }
        if (!d.ativo) throw falha('Seu link de indicação está pausado. Fale com o studio.');
        return { token: tokenDiv(d), painel: painelDiv(d) };
      });
    },

    divPainel: function (p) { return painelDiv(lerTokenDiv(p.token)); },

    parceriaAgenda: function (p) {
      exigirParceira(lerTokenDiv(p.token));
      var escolha = escolherServicos(p.servicoIds, false);
      return { duracao: escolha.duracao, dias: diasDisponiveis(escolha.duracao, true) };
    },

    parceriaReservar: function (p) {
      var d = exigirParceira(lerTokenDiv(p.token));
      var r = criarReserva(p, false, d);
      return r;
    },

    parceriaCancelar: function (p) {
      var d = exigirParceira(lerTokenDiv(p.token)), codigo = normalizarCodigo(p.codigo);
      return db.comTrava(function () {
        var r = reservas().filter(function (x) { return x.codigo === codigo && x.whatsapp === d.whatsapp && x.origem === 'parceria'; })[0];
        if (!r) throw falha('Horário não encontrado.');
        var rel = db.relogio();
        if (r.status === 'cancelado') throw falha('Esse horário já foi cancelado.');
        if (r.data < rel.data || (r.data === rel.data && minutos(r.hora) <= rel.minutos)) throw falha('Esse horário já passou.');
        db.atualizar('agendamentos', 'codigo', codigo, { status: 'cancelado', atualizadoEm: rel.iso });
        r.status = 'cancelado';
        return publica(r);
      });
    }
  };

  // ---------- ações do painel ----------
  function validarStatus(s) {
    if (STATUS_RESERVA.indexOf(s) < 0) throw falha('Status inválido.');
    return s;
  }

  function limparAjustes(entrada) {
    var novo = {};
    CHAVES_CONFIG.forEach(function (k) {
      if (entrada[k] === undefined) return;
      if (k === 'logo') { novo.logo = String(entrada.logo || ''); return; }
      novo[k] = k === 'politica' || k === 'boasVindas' ? texto(entrada[k], 1200) : txt(entrada[k], 160);
    });
    if (novo.nome !== undefined && novo.nome.length < 2) throw falha('Informe o nome do studio.');
    if (novo.whatsapp !== undefined) { novo.whatsapp = fone(novo.whatsapp); if (!novo.whatsapp) throw falha('Informe o WhatsApp do studio com DDD.'); }
    if (novo.logo !== undefined && novo.logo && (novo.logo.length > 48000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(novo.logo))) {
      throw falha('A logo precisa ser uma imagem PNG, JPG ou WEBP pequena. Tente outra imagem.');
    }
    if (novo.tipo !== undefined && !TIPOS_STUDIO[novo.tipo]) throw falha('Tipo de studio inválido.');
    ['corFundo', 'corDestaque', 'corApoio'].forEach(function (k) { if (novo[k] !== undefined && !corValida(novo[k])) throw falha('Cor inválida. Use o seletor de cores.'); });
    if (novo.estiloLetra !== undefined) novo.estiloLetra = novo.estiloLetra === 'moderno' ? 'moderno' : 'elegante';
    if (novo.brilhos !== undefined) novo.brilhos = sim(novo.brilhos) ? 'sim' : 'não';
    if (novo.modoPagamento !== undefined && MODOS_PAGAMENTO.indexOf(novo.modoPagamento) < 0) throw falha('Forma de pagamento inválida.');
    if (novo.confirmarAuto !== undefined) novo.confirmarAuto = sim(novo.confirmarAuto) ? 'sim' : 'não';
    if (novo.pixTipo !== undefined && ['telefone', 'cpf', 'cnpj', 'email', 'aleatoria'].indexOf(novo.pixTipo) < 0) throw falha('Tipo de chave Pix inválido.');
    if (novo.sinalPct !== undefined) { novo.sinalPct = num(novo.sinalPct); if (novo.sinalPct < 0 || novo.sinalPct > 100) throw falha('O sinal precisa ficar entre 0% e 100%.'); }
    if (novo.intervalo !== undefined) { novo.intervalo = Math.round(num(novo.intervalo)); if (novo.intervalo < 10 || novo.intervalo > 120) throw falha('O intervalo da agenda precisa ficar entre 10 e 120 minutos.'); }
    if (novo.antecedenciaHoras !== undefined) novo.antecedenciaHoras = Math.min(72, Math.max(0, num(novo.antecedenciaHoras)));
    ['parceriaInicio', 'parceriaFim'].forEach(function (k) { if (novo[k] !== undefined && !horaValida(novo[k])) throw falha('Confira o horário das parcerias.'); });
    if (novo.parceriaInicio && novo.parceriaFim && minutos(novo.parceriaFim) <= minutos(novo.parceriaInicio)) throw falha('O fim do horário das parcerias precisa ser depois do início.');
    if (novo.parceriaDias !== undefined) novo.parceriaDias = String(novo.parceriaDias).split(',').filter(function (d) { return d !== ''; }).map(Number).filter(function (d) { return d >= 0 && d <= 6; }).join(',');
    if (novo.parceriaAntecedenciaHoras !== undefined) novo.parceriaAntecedenciaHoras = Math.min(168, Math.max(0, num(novo.parceriaAntecedenciaHoras)));
    if (novo.diasAgenda !== undefined) novo.diasAgenda = Math.min(120, Math.max(7, Math.round(num(novo.diasAgenda))));
    if (novo.prazoSinalHoras !== undefined) novo.prazoSinalHoras = Math.min(168, Math.max(1, num(novo.prazoSinalHoras)));
    if (novo.inicioAtendimento !== undefined && !dataValida(novo.inicioAtendimento)) novo.inicioAtendimento = '';
    if (novo.descontoIndicacao !== undefined) novo.descontoIndicacao = Math.min(100, Math.max(0, num(novo.descontoIndicacao)));
    if (novo.maxPorDia !== undefined) novo.maxPorDia = Math.min(20, Math.max(0, Math.round(num(novo.maxPorDia))));
    if (novo.fuso !== undefined && FUSOS.indexOf(novo.fuso) < 0) novo.fuso = CONFIG_PADRAO.fuso;
    if (novo.instagram) novo.instagram = limparInsta(novo.instagram);
    if (novo.mapa && !/^https:\/\//i.test(novo.mapa)) novo.mapa = '';
    if (novo.pixNome !== undefined) novo.pixNome = novo.pixNome.slice(0, 25);
    if (novo.pixCidade !== undefined) novo.pixCidade = novo.pixCidade.slice(0, 15);
    // Com sinal, o Pix é obrigatório (vale o que vem agora ou o que já está salvo).
    var modo = novo.modoPagamento !== undefined ? novo.modoPagamento : db.lerConfig().modoPagamento;
    var pct = novo.sinalPct !== undefined ? novo.sinalPct : num(db.lerConfig().sinalPct || CONFIG_PADRAO.sinalPct);
    if (modo === 'sinal') {
      if (pct <= 0) throw falha('Com sinal por Pix, o percentual precisa ser maior que 0%. Para não cobrar sinal, escolha "Sem sinal".');
      var chave = novo.pixChave !== undefined ? novo.pixChave : db.lerConfig().pixChave;
      if (!chave) throw falha('Informe a chave Pix para receber o sinal.');
    }
    return novo;
  }

  var privadas = {
    painel: function () {
      return { studio: config(), servicos: servicos(), horarios: horarios(), bloqueios: bloqueios(), hoje: db.relogio().data, tipos: resumoTipos(), versao: VERSAO_APP };
    },

    // Primeira configuração (tela "Ligar o sistema") ou troca de tipo: aplica o modelo do tipo escolhido.
    instalar: function (p) {
      var tipo = TIPOS_STUDIO[p.tipo] ? p.tipo : 'unhas', t = TIPOS_STUDIO[tipo];
      var modo = MODOS_PAGAMENTO.indexOf(p.modoPagamento) >= 0 ? p.modoPagamento : 'sinal';
      var pct = modo === 'sinal' ? Math.min(100, Math.max(1, num(p.sinalPct) || 20)) : 0;
      var entrada = {
        nome: p.nome, tipo: tipo, whatsapp: p.whatsapp, modoPagamento: modo,
        slogan: t.slogan, manchete: t.manchete, boasVindas: t.boasVindas,
        corFundo: t.cores.fundo, corDestaque: t.cores.destaque, corApoio: t.cores.apoio, estiloLetra: t.estilo,
        politica: politicaPadrao(modo, pct), confirmarAuto: p.confirmarAuto ? 'sim' : 'não'
      };
      if (modo === 'sinal') {
        entrada.sinalPct = pct;
        entrada.pixChave = p.pixChave; entrada.pixTipo = p.pixTipo || 'telefone';
        entrada.pixNome = p.pixNome || ''; entrada.pixCidade = p.pixCidade || '';
      }
      if (p.fuso) entrada.fuso = p.fuso;
      var novo = limparAjustes(entrada);
      db.comTrava(function () {
        db.salvarConfig(novo);
        if (p.trocarServicos !== false) db.substituirTudo('servicos', servicosDoTipo(tipo));
        if (!db.listar('horarios').length) {
          db.substituirTudo('horarios', HORARIOS_PADRAO.map(function (h) {
            return { dia: h[0], nome: NOMES_DIAS[h[0]], aberto: h[1] ? 'sim' : 'não', inicio: h[2], fim: h[3], pausaInicio: h[4], pausaFim: h[5] };
          }));
        }
      });
      return privadas.painel();
    },

    agendaStudio: function (p) {
      var de = dataValida(p.de) ? p.de : db.relogio().data, ate = dataValida(p.ate) ? p.ate : somarDias(de, 6);
      var nasc = {};
      db.listar('clientes').forEach(function (c) { nasc[digitos(c.whatsapp)] = txt(c.nascimento, 10); });
      var todasDiv = reservas(), divs = divulgadores(), porCodigo = {}, porFone = {};
      divs.forEach(function (d) {
        porCodigo[d.codigo] = d.nome;
        var m = metricas(d, todasDiv);
        if (m.descontos > 0) porFone[d.whatsapp] = { id: d.id, qtd: m.descontos };
      });
      return todasDiv.filter(function (r) { return r.data >= de && r.data <= ate; })
        .map(function (r) {
          if (!r.nascimento) r.nascimento = nasc[r.whatsapp] || '';
          r.indicadaPor = r.indicacao ? (porCodigo[r.indicacao] || r.indicacao) : '';
          r.desconto = porFone[r.whatsapp] || null;
          return r;
        })
        .sort(function (a, b) { return (a.data + a.hora) < (b.data + b.hora) ? -1 : 1; });
    },

    pendentes: function () {
      var hoje = db.relogio().data;
      return reservas().filter(function (r) { return r.status === 'aguardando' && r.data >= hoje; })
        .sort(function (a, b) { return a.criadoEm < b.criadoEm ? -1 : 1; });
    },

    grade: function (p) {
      return grade(txt(p.data, 10), Math.max(15, Math.round(num(p.duracao))), normalizarCodigo(p.ignorar));
    },

    status: function (p) {
      var codigo = normalizarCodigo(p.codigo), status = validarStatus(String(p.status));
      var r = db.comTrava(function () {
        var x = reservas().filter(function (y) { return y.codigo === codigo; })[0];
        if (!x) throw falha('Reserva não encontrada.');
        if (STATUS_OCUPAM.indexOf(status) >= 0 && STATUS_OCUPAM.indexOf(x.status) < 0) {
          var g = grade(x.data, x.duracao, x.codigo);
          var rel = db.relogio();
          if (x.data >= rel.data && g.livres.indexOf(x.hora) < 0 && !sim(p.forcar)) {
            throw falha('Esse horário já foi ocupado por outra reserva. Remarque antes de reativar.');
          }
        }
        var agora = db.relogio().iso, mudou = x.status !== status;
        db.atualizar('agendamentos', 'codigo', codigo, { status: status, atualizadoEm: agora });
        x.status = status; x.atualizadoEm = agora; x._mudou = mudou;
        return x;
      });
      if (r._mudou) disparar(EVENTO_DO_STATUS[status], reservaExterna(r));
      delete r._mudou;
      return r;
    },

    remarcar: function (p) {
      var codigo = normalizarCodigo(p.codigo), data = txt(p.data, 10), hora = txt(p.hora, 5);
      if (!dataValida(data) || !horaValida(hora)) throw falha('Escolha o novo dia e horário.');
      var r = db.comTrava(function () {
        var x = reservas().filter(function (y) { return y.codigo === codigo; })[0];
        if (!x) throw falha('Reserva não encontrada.');
        if (!sim(p.encaixe)) {
          var g = grade(data, x.duracao, x.codigo);
          if (g.livres.indexOf(hora) < 0) throw falha('Esse horário não está livre.');
        }
        var agora = db.relogio().iso;
        var obs = (x.obs ? x.obs + ' | ' : '') + 'Remarcada de ' + x.data.split('-').reverse().join('/') + ' ' + x.hora;
        db.atualizar('agendamentos', 'codigo', codigo, { data: data, hora: hora, obs: obs, atualizadoEm: agora });
        x.data = data; x.hora = hora; x.obs = obs; x.atualizadoEm = agora;
        return x;
      });
      disparar('reserva.remarcada', reservaExterna(r));
      return r;
    },

    reservarStudio: function (p) { return criarReserva(p, true); },

    valor: function (p) {
      var codigo = normalizarCodigo(p.codigo), total = arred(num(p.total));
      if (total < 0 || total > 100000) throw falha('Valor inválido.');
      if (!db.atualizar('agendamentos', 'codigo', codigo, { total: total, atualizadoEm: db.relogio().iso })) throw falha('Reserva não encontrada.');
      return { codigo: codigo, total: total };
    },

    observacao: function (p) {
      var codigo = normalizarCodigo(p.codigo), obs = texto(p.obs, 400);
      if (!db.atualizar('agendamentos', 'codigo', codigo, { obs: obs, atualizadoEm: db.relogio().iso })) throw falha('Reserva não encontrada.');
      return { codigo: codigo, obs: obs };
    },

    salvarServicos: function (p) {
      var lista = Array.isArray(p.lista) ? p.lista.slice(0, 120) : [];
      var ids = {};
      var linhas = lista.map(function (s, i) {
        var nome = txt(s.nome, 80);
        if (!nome) throw falha('Todo serviço precisa de um nome.');
        var id = txt(s.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || ('s' + db.uuid().replace(/-/g, '').slice(0, 8));
        if (ids[id]) id = 's' + db.uuid().replace(/-/g, '').slice(0, 8);
        ids[id] = true;
        var duracao = Math.round(num(s.duracao));
        if (duracao < 5 || duracao > 600) throw falha('A duração de "' + nome + '" precisa ficar entre 5 e 600 minutos.');
        var preco = arred(num(s.preco));
        if (preco < 0) throw falha('O valor de "' + nome + '" não pode ser negativo.');
        return {
          id: id, categoria: txt(s.categoria, 40) || 'Serviços', nome: nome, descricao: txt(s.descricao, 240),
          preco: preco, duracao: duracao, ativo: sim(s.ativo) ? 'sim' : 'não', ordem: i + 1,
          complementos: listaComplementos(s.complementos).join('\n'),
          maxComplementos: Math.min(30, Math.max(0, Math.round(num(s.maxComplementos))))
        };
      });
      db.comTrava(function () { db.substituirTudo('servicos', linhas); });
      return servicos();
    },

    salvarAjustes: function (p) {
      var novo = limparAjustes(p.studio || {});

      var linhasHorario = null;
      if (Array.isArray(p.horarios)) {
        linhasHorario = p.horarios.slice(0, 7).map(function (h) {
          var d = Math.round(num(h.dia));
          if (d < 0 || d > 6) throw falha('Dia da semana inválido.');
          var aberto = sim(h.aberto);
          if (aberto && (!horaValida(h.inicio) || !horaValida(h.fim) || minutos(h.fim) <= minutos(h.inicio))) {
            throw falha('Confira o horário de ' + NOMES_DIAS[d] + ': o fim precisa ser depois do início.');
          }
          var pi = horaValida(h.pausaInicio) ? h.pausaInicio : '', pf = horaValida(h.pausaFim) ? h.pausaFim : '';
          if ((pi && !pf) || (!pi && pf) || (pi && minutos(pf) <= minutos(pi))) throw falha('Confira a pausa de ' + NOMES_DIAS[d] + '.');
          return { dia: d, nome: NOMES_DIAS[d], aberto: aberto ? 'sim' : 'não', inicio: h.inicio || '', fim: h.fim || '', pausaInicio: pi, pausaFim: pf };
        });
      }
      var linhasBloqueio = null;
      if (Array.isArray(p.bloqueios)) {
        linhasBloqueio = p.bloqueios.slice(0, 200).filter(function (b) { return dataValida(b.data); })
          .map(function (b) { return { data: b.data, motivo: txt(b.motivo, 80) }; });
      }
      db.comTrava(function () {
        db.salvarConfig(novo);
        if (linhasHorario) db.substituirTudo('horarios', linhasHorario);
        if (linhasBloqueio) db.substituirTudo('bloqueios', linhasBloqueio);
      });
      return privadas.painel();
    },

    resumo: function (p) {
      var mes = /^\d{4}-\d{2}$/.test(p.mes) ? p.mes : db.relogio().data.slice(0, 7);
      var doMes = reservas().filter(function (r) { return r.data.slice(0, 7) === mes; });
      var porStatus = {};
      STATUS_RESERVA.forEach(function (s) { porStatus[s] = 0; });
      var realizado = 0, previsto = 0, sinais = 0, contagem = {}, porDia = [0, 0, 0, 0, 0, 0, 0];
      doMes.forEach(function (r) {
        porStatus[r.status]++;
        if (r.status === 'concluido') realizado += r.total;
        if (r.status === 'confirmado' || r.status === 'aguardando') previsto += r.total;
        if (r.status === 'confirmado' || r.status === 'concluido' || r.status === 'faltou') sinais += r.sinal;
        if (STATUS_OCUPAM.indexOf(r.status) >= 0) {
          porDia[diaSemana(r.data)]++;
          r.servicos.split(' + ').forEach(function (n) { if (n) contagem[n] = (contagem[n] || 0) + 1; });
        }
      });
      var top = Object.keys(contagem).map(function (n) { return { nome: n, qtd: contagem[n] }; })
        .sort(function (a, b) { return b.qtd - a.qtd; }).slice(0, 6);
      var aniversariantes = db.listar('clientes').filter(function (c) {
        return dataValida(c.nascimento) && String(c.nascimento).slice(5, 7) === mes.slice(5, 7);
      }).map(function (c) { return { nome: txt(c.nome, 60), whatsapp: digitos(c.whatsapp), nascimento: c.nascimento }; })
        .sort(function (a, b) { return a.nascimento.slice(8) < b.nascimento.slice(8) ? -1 : 1; });
      return {
        mes: mes, porStatus: porStatus, realizado: arred(realizado), previsto: arred(previsto), sinais: arred(sinais),
        ticket: porStatus.concluido ? arred(realizado / porStatus.concluido) : 0,
        topServicos: top, porDia: porDia, aniversariantes: aniversariantes
      };
    },

    clientes: function () {
      var mapa = {};
      db.listar('clientes').forEach(function (c) {
        var w = digitos(c.whatsapp);
        if (w) mapa[w] = { whatsapp: w, nome: txt(c.nome, 60), nascimento: txt(c.nascimento, 10), reservas: 0, visitas: 0, faltas: 0, gasto: 0, ultima: '' };
      });
      reservas().forEach(function (r) {
        var c = mapa[r.whatsapp] || (mapa[r.whatsapp] = { whatsapp: r.whatsapp, nome: r.cliente, nascimento: '', reservas: 0, visitas: 0, faltas: 0, gasto: 0, ultima: '' });
        c.reservas++;
        if (r.status === 'concluido') { c.visitas++; c.gasto = arred(c.gasto + r.total); if (r.data > c.ultima) c.ultima = r.data; }
        if (r.status === 'faltou') c.faltas++;
      });
      return Object.keys(mapa).map(function (k) { return mapa[k]; })
        .sort(function (a, b) { return b.gasto - a.gasto || (a.nome < b.nome ? -1 : 1); });
    },

    divulgacao: function () {
      var todas = reservas(), totais = { visitas: 0, reservas: 0, atendimentos: 0, valor: 0 };
      var lista = divulgadores().map(function (d) {
        var m = metricas(d, todas);
        ['visitas', 'reservas', 'atendimentos', 'valor'].forEach(function (k) { totais[k] += m[k]; });
        return { id: d.id, codigo: d.codigo, tipo: d.tipo, nome: d.nome, whatsapp: d.whatsapp, instagram: d.instagram, ativo: d.ativo, criadoEm: d.criadoEm, metricas: m };
      }).sort(function (a, b) {
        return b.metricas.atendimentos - a.metricas.atendimentos || b.metricas.reservas - a.metricas.reservas || b.metricas.visitas - a.metricas.visitas;
      });
      totais.valor = arred(totais.valor);
      return { lista: lista, totais: totais, desconto: config().descontoIndicacao };
    },

    divAtivo: function (p) {
      var id = txt(p.id, 40);
      if (!db.atualizar('divulgadores', 'id', id, { ativo: sim(p.ativo) ? 'sim' : 'não' })) throw falha('Divulgadora não encontrada.');
      return privadas.divulgacao();
    },

    divUsarDesconto: function (p) {
      var id = txt(p.id, 40);
      return db.comTrava(function () {
        var d = divulgadores().filter(function (x) { return x.id === id; })[0];
        if (!d) throw falha('Divulgadora não encontrada.');
        if (metricas(d, reservas()).descontos <= 0) throw falha('Essa cliente não tem desconto disponível.');
        db.atualizar('divulgadores', 'id', id, { descontosUsados: d.descontosUsados + 1 });
        d.descontosUsados++;
        return metricas(d, reservas());
      });
    },

    // ---------- integrações ----------
    fotos: function () { return fotos(); },

    fotoEnviar: function (p) {
      var m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(p.imagem || ''));
      if (!m) throw falha('Envie uma foto em JPG, PNG ou WEBP.');
      if (m[2].length > 6 * 1024 * 1024) throw falha('A foto está grande demais. Tente outra.');
      var procedimento = txt(p.procedimento, 80);
      if (!procedimento) throw falha('Informe o procedimento da foto.');
      if (fotos().length >= 120) throw falha('O feed já tem 120 fotos. Apague algumas antigas antes de enviar mais.');
      var id = 'f' + db.uuid().replace(/-/g, '').slice(0, 10);
      var salvo = db.salvarImagem(m[2], m[1], 'foto-' + id + (m[1] === 'image/png' ? '.png' : m[1] === 'image/webp' ? '.webp' : '.jpg'));
      var foto = {
        id: id, arquivo: salvo.arquivo, url: salvo.url, procedimento: procedimento,
        detalhes: listaComplementos(p.detalhes).join('\n'), ativo: 'sim', criadoEm: db.relogio().iso
      };
      db.comTrava(function () { db.inserir('fotos', foto); });
      return fotos().filter(function (f) { return f.id === id; })[0];
    },

    fotoAtualizar: function (p) {
      var id = txt(p.id, 40), patch = {};
      if (p.procedimento !== undefined) { patch.procedimento = txt(p.procedimento, 80); if (!patch.procedimento) throw falha('Informe o procedimento da foto.'); }
      if (p.detalhes !== undefined) patch.detalhes = listaComplementos(p.detalhes).join('\n');
      if (p.ativo !== undefined) patch.ativo = sim(p.ativo) ? 'sim' : 'não';
      if (!db.atualizar('fotos', 'id', id, patch)) throw falha('Foto não encontrada.');
      return fotos();
    },

    fotoExcluir: function (p) {
      var id = txt(p.id, 40);
      return db.comTrava(function () {
        var todas = db.listar('fotos'), alvo = todas.filter(function (f) { return f.id === id; })[0];
        if (!alvo) throw falha('Foto não encontrada.');
        db.substituirTudo('fotos', todas.filter(function (f) { return f.id !== id; }));
        db.apagarImagem(txt(alvo.arquivo, 120));
        return fotos();
      });
    },

    integracoes: function () {
      return {
        webhooks: webhooks(), eventos: EVENTOS_WEBHOOK, log: lerJSON('webhookLog', []),
        chaveApi: db.segredo('chaveApi') || '', segredoAssinatura: chaveAssinatura(), acoesApi: ACOES_API
      };
    },

    salvarWebhooks: function (p) {
      var lista = (Array.isArray(p.lista) ? p.lista : []).slice(0, 10).map(function (w) {
        var url = txt(w.url, 500);
        if (!/^https:\/\/[^\s]+$/i.test(url)) throw falha('O endereço do webhook precisa começar com https://');
        var eventos = (Array.isArray(w.eventos) ? w.eventos : []).filter(function (e) { return EVENTOS_WEBHOOK[e]; });
        if (!eventos.length) throw falha('Escolha pelo menos um evento para ' + url.replace(/^https:\/\//i, '').slice(0, 40) + '.');
        return { id: txt(w.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || db.uuid().slice(0, 8), url: url, eventos: eventos, ativo: w.ativo !== false, nome: txt(w.nome, 40) };
      });
      db.segredo('webhooks', JSON.stringify(lista));
      return privadas.integracoes();
    },

    testarWebhook: function (p) {
      var w = webhooks().filter(function (x) { return x.id === txt(p.id, 40); })[0];
      if (!w) throw falha('Salve o webhook antes de testar.');
      var hoje = db.relogio().data;
      var itens = disparar('teste', {
        codigo: PREFIXO + 'TEST', data: hoje, hora: '10:00', duracao: 60, cliente: 'Cliente de teste', whatsapp: '11999999999',
        servicos: 'Serviço de teste', complementos: '', total: 100, sinal: 20, status: 'aguardando', criadoEm: db.relogio().iso, obs: '', origem: 'teste', indicacao: ''
      }, w.id);
      return { resultado: itens[0] || null, integracoes: privadas.integracoes() };
    },

    gerarChaveApi: function () {
      db.segredo('chaveApi', 'ak_' + (db.uuid() + db.uuid()).replace(/-/g, '').slice(0, 40));
      db.apagarSegredo('falhasApi');
      return privadas.integracoes();
    },

    apagarChaveApi: function () {
      db.apagarSegredo('chaveApi');
      return privadas.integracoes();
    },

    trocarSenha: function (p) {
      if (!conferirSenha(p.atual)) throw falha('A senha atual não confere.');
      var nova = String(p.nova || '');
      if (nova.length < 6) throw falha('A nova senha precisa ter pelo menos 6 caracteres.');
      definirSenha(nova);
      db.segredo('sessoes', '{}');
      return { token: abrirSessao() };
    },

    sair: function (p, token) {
      var sessoes = lerJSON('sessoes', {});
      delete sessoes[token];
      db.segredo('sessoes', JSON.stringify(sessoes));
      return true;
    }
  };

  function resumoTipos() {
    var r = {};
    Object.keys(TIPOS_STUDIO).forEach(function (k) {
      var t = TIPOS_STUDIO[k];
      r[k] = { nome: t.nome, rotulo: t.rotulo, cores: t.cores, estilo: t.estilo, manchete: t.manchete, slogan: t.slogan };
    });
    return r;
  }

  // dona = true quando quem chama já conferiu a dona do studio (o motor central, com o login do Brasa).
  function processar(req, dona) {
    req = req || {};
    try {
      var acao = String(req.acao || ''), dados = req.dados || {};
      if (Object.prototype.hasOwnProperty.call(publicas, acao)) return { ok: true, dados: publicas[acao](dados) };
      if (Object.prototype.hasOwnProperty.call(privadas, acao)) {
        if (req.chaveApi) {
          if (ACOES_API.indexOf(acao) < 0) throw falha('Essa ação não está liberada pela chave de API.', 'auth');
          conferirChaveApi(String(req.chaveApi));
          return { ok: true, dados: privadas[acao](dados, '') };
        }
        if (!dona) autenticar(String(req.token || ''));
        return { ok: true, dados: privadas[acao](dados, String(req.token || '')) };
      }
      throw falha('Ação desconhecida.');
    } catch (e) {
      if (!e || !e.publico) db.log(e);
      return {
        ok: false,
        erro: e && e.publico ? e.message : 'Não foi possível concluir agora. Tente de novo em instantes.',
        codigo: e && e.codigo ? e.codigo : ''
      };
    }
  }

  return { processar: processar, definirSenha: definirSenha, config: config };
}

if (typeof module !== 'undefined') module.exports = { criarServidorAgenda: criarServidorAgenda, TIPOS_STUDIO: TIPOS_STUDIO, CONFIG_PADRAO: CONFIG_PADRAO, servicosDoTipo: servicosDoTipo };
