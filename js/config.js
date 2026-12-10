/*
 * Configuração opcional do Agenda Studio.
 *
 * Quem usa as telas hospedadas não precisa mexer aqui: basta colar o endereço do servidor
 * na tela "Ligar o sistema" do painel.
 *
 * Quem publicou uma cópia própria (no seu GitHub Pages, por exemplo) pode colar aqui o
 * endereço do App da Web do Apps Script (termina em /exec). Assim o link das clientes
 * fica curto, sem o "?s=..." no final.
 *
 * PLANILHA_MODELO: link "Fazer uma cópia" da planilha modelo, mostrado na tela "Ligar o sistema".
 * MOTOR_URL: o motor central do Brasa (assinatura). Com ele, o painel entra com a conta do Brasa
 *   e a página de cada studio fica em studio.obrasa.com.br/a/<endereco>. Vazio, só existe o modelo de planilha própria.
 * AJUDA_INSTALACAO: link do serviço "Instalamos para você" (checkout ou WhatsApp do suporte).
 * Vazio, o botão não aparece.
 */
window.AGENDA_CONFIG = {
  API_URL: '',
  PLANILHA_MODELO: 'https://docs.google.com/spreadsheets/d/1L8faW7AerLPk5ANpxPi9nYVW3hIQAUDolkzFB0lbe5Y/copy',
  AJUDA_INSTALACAO: '',
  MOTOR_URL: 'https://script.google.com/macros/s/AKfycbxor67VyeHrS7wVvuUPgMjl-O2EPRBi3Y4aZbVWt3r8-6rL_InMxqVBS8GGyrNT-Jyh/exec',
  CONTA_JS: 'https://obrasa.com.br/assets/js/conta.js'
};
