// Comandos de voz instantâneos (sem IA): viram ações diretas no PC. Só frases completas e sem ambiguidade.
// Por segurança, a voz nunca APROVA uma confirmação (qualquer voz no ambiente poderia aprovar); só nega ou para.
(function (root) {
  "use strict";
  var K = function (k) { return { type: "key", key: k }; };
  var H = function () { return { type: "hotkey", keys: [].slice.call(arguments) }; };
  var times = function (a, n) { var o = []; for (var i = 0; i < n; i++) o.push(a); return o; };
  var RULES = [
    [/^(aumenta|aumente|sobe|suba)( o)? (volume|som)( (um )?(pouco|pouquinho))?$/, function () { return times(K("volumeup"), 5); }, "Volume aumentado"],
    [/^(abaixa|abaixe|diminui|diminua|baixa|baixe)( o)? (volume|som)( (um )?(pouco|pouquinho))?$/, function () { return times(K("volumedown"), 5); }, "Volume reduzido"],
    [/^(muta|mutar|silencia|silencie|desmuta|desmutar|tira o som|ativa o som)( o (pc|computador|volume|som))?$/, function () { return [K("volumemute")]; }, "Som alternado"],
    [/^(pausa|pause|pausar|d[aáê] play|despausa|play)( (a|o) (m[uú]sica|v[ií]deo))?$|^(continua|continue) (a m[uú]sica|o v[ií]deo)$/, function () { return [K("playpause")]; }, "Feito"],
    [/^(minimiza|minimize|minimizar)( (a|essa|esta) janela)?$/, function () { return [H("win", "down")]; }, "Janela minimizada"],
    [/^(maximiza|maximize|maximizar)( (a|essa|esta) janela)?$/, function () { return [H("win", "up")]; }, "Janela maximizada"],
    [/^(mostra|mostre|mostrar|ir para)( a| o)? ([aá]rea de trabalho|desktop)$/, function () { return [H("win", "d")]; }, "Área de trabalho"],
    [/^(troca|troque|trocar|muda|mude|alterna|alterne)( de)? janela$/, function () { return [H("alt", "tab")]; }, "Janela trocada"],
    [/^(abre|abra|abrir)( uma)? (nova aba|aba nova)$/, function () { return [H("ctrl", "t")]; }, "Aba aberta"],
    [/^(fecha|feche|fechar)( a| essa| esta)? aba$/, function () { return [H("ctrl", "w")]; }, "Aba fechada"],
    [/^(pr[oó]xima aba|(troca|muda) de aba)$/, function () { return [H("ctrl", "tab")]; }, "Próxima aba"],
    [/^(rola|role|desce|des[cç]a|rolar)( a (tela|p[aá]gina))?( (para|pra) baixo)?$/, function () { return [{ type: "scroll", amount: -6 }]; }, "Rolando"],
    [/^(sobe|suba)( a (tela|p[aá]gina))?$|^rola( a (tela|p[aá]gina))? (para|pra) cima$/, function () { return [{ type: "scroll", amount: 6 }]; }, "Subindo"],
    [/^(copia|copie|copiar)( isso)?$/, function () { return [H("ctrl", "c")]; }, "Copiado"],
    [/^(cola|cole|colar)( isso| aqui)?$/, function () { return [H("ctrl", "v")]; }, "Colado"],
    [/^(desfaz|desfa[cç]a|desfazer)( isso)?$/, function () { return [H("ctrl", "z")]; }, "Desfeito"],
  ];
  function norm(t) {
    return String(t || "").toLowerCase().replace(/[.!?,;]+/g, " ").replace(/(^| )(por favor|pfv|a[ií] pra mim|pra mim|para mim)(?= |$)/g, " ").replace(/\s+/g, " ").trim();
  }
  function quick(text) {
    var s = norm(text);
    for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(s)) return { actions: RULES[i][1](), say: RULES[i][2] };
    var m = /^(?:digita|digite)\s*[:,]?\s+(.+)$/i.exec(String(text || "").trim());
    if (m) return { actions: [{ type: "type", text: m[1].replace(/[.]$/, "") }], say: "Digitado" };
    return null;
  }
  // pedido falado que precisa mexer no PC (vai para o agente que vê a tela)
  function isPcCommand(text) {
    var s = norm(text).replace(/^(ei|oi|ent[aã]o|agora)\s+/, "");
    return /^(abr[aei]\w*|fech[ae]\w*|inici[ae]\w*|execut[ae]\w*|cli(c|qu)\w*|digit[ae]\w*|escrev[ae] (no|na|em)|arrast[ae]\w*|selecion[ae]\w*|minimiz\w*|maximiz\w*|rol[ae]\w*|apert[ae]\w*|pression[ae]\w*|salv[ae]\w*|renomei\w*|mov[ae]\w*|organiz[ae]\w*|instal[ae]\w*|deslig[ae]\w*|tir[ae] (um )?print|troc[ae]\w*|aument[ae]\w*|abaix[ae]\w*|diminu\w*|toc[ae]\w*|toque|entr[ae] (no|na|em))(?= |$)/.test(s);
  }
  // qualquer PEDIDO falado (gerar documento, pesquisar, mandar, mexer em algo…): vai para o Copiloto, que executa
  function isTask(text) {
    var s = norm(text).replace(/^((ei|oi|ent[aã]o|agora|jarvis|voc[eê]|pode|consegue|preciso que( voc[eê])?|quero que( voc[eê])?|me) )+/, "");
    if (/^(eu )?(quero|preciso)( de)?( um| uma| uns| umas)? .*(documento|pdf|word|planilha|excel|relat[oó]rio|arquivo|imagem|foto|logo|desenho|curr[ií]culo|contrato)/.test(s)) return true;
    return isPcCommand(s) || /^(gera|gerar|gere|cria|criar|crie|faz(?! sentido)|faça|faca|fazer|monta|montar|monte|escreve|escrever|escreva|redige|redigir|redija|elabora|elaborar|elabore|prepara|preparar|prepare|produz|produzir|produza|desenha|desenhar|desenhe|manda|mandar|mande|envia|enviar|envie|pesquisa|pesquisar|pesquise|procura|procurar|procure|busca|buscar|busque|acha|achar|ache|encontra|encontrar|encontre|baixa|baixar|baixe|salva|salvar|salve|mexe|mexer|mexa|edita|editar|edite|muda|mudar|mude|altera|alterar|altere|apaga|apagar|apague|exclui|excluir|exclua|organiza|organizar|organize|lembra|lembrar|lembre|agenda|agendar|agende|anota|anotar|anote|coloca|colocar|coloque|bota|botar|bote|acessa|acessar|acesse|liga|ligar|ligue|imprime|imprimir|imprima|converte|converter|converta|preenche|preencher|preencha|cadastra|cadastrar|cadastre|reserva|reservar|reserve|compra|comprar|compre)(?= |$)/.test(s);
  }
  var NO = /^(n[aã]o|n[aã]o pode|cancela|cancelar|negativo|deixa|deixa pra l[aá])$/;
  var STOP = /^(para|pare|parar|chega|cancela|cancelar|interrompe|interrompa)( (tudo|a tarefa|isso|agora))?$/;
  var api = { quick: quick, isPcCommand: isPcCommand, isTask: isTask, norm: norm, isNo: function (t) { return NO.test(norm(t)); }, isStop: function (t) { return STOP.test(norm(t)); } };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.JarvisCommands = api;
})(typeof window !== "undefined" ? window : this);
