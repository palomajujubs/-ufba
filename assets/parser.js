/*
 * Leitura do histórico escolar (PDF do SIGAA/SIAC ou texto colado).
 * Tudo roda no navegador: o arquivo nunca sai do seu computador.
 */
window.Parser = (function () {
  "use strict";

  var PDFJS_VERSAO = "4.10.38";
  var PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@" + PDFJS_VERSAO + "/build/";
  var pdfjsPromessa = null;

  function carregarPdfJs() {
    if (!pdfjsPromessa) {
      pdfjsPromessa = import(PDFJS_BASE + "pdf.min.mjs").then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + "pdf.worker.min.mjs";
        return lib;
      });
      pdfjsPromessa.catch(function () { pdfjsPromessa = null; });
    }
    return pdfjsPromessa;
  }

  /* Reconstrói as linhas visuais de cada página agrupando os trechos de texto pela altura (y). */
  async function textoDoPDF(arquivo) {
    var pdfjs = await carregarPdfJs();
    var dados = new Uint8Array(await arquivo.arrayBuffer());
    var pdf = await pdfjs.getDocument({ data: dados }).promise;
    var linhas = [];
    for (var p = 1; p <= pdf.numPages; p++) {
      var pagina = await pdf.getPage(p);
      var conteudo = await pagina.getTextContent();
      var itens = conteudo.items
        .filter(function (it) { return it.str && it.str.trim(); })
        .map(function (it) {
          return {
            x: it.transform[4],
            y: it.transform[5],
            w: it.width || 0,
            h: Math.abs(it.transform[3]) || it.height || 8,
            s: it.str
          };
        });
      itens.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var fileiras = [];
      itens.forEach(function (it) {
        var tolerancia = Math.max(2, it.h * 0.45);
        var alvo = null;
        for (var i = fileiras.length - 1; i >= 0 && i >= fileiras.length - 4; i--) {
          if (Math.abs(fileiras[i].y - it.y) <= tolerancia) { alvo = fileiras[i]; break; }
        }
        if (!alvo) { alvo = { y: it.y, itens: [] }; fileiras.push(alvo); }
        alvo.itens.push(it);
      });
      fileiras.forEach(function (f) {
        f.itens.sort(function (a, b) { return a.x - b.x; });
        var texto = "";
        var fim = null;
        f.itens.forEach(function (it) {
          if (fim !== null) {
            var vao = it.x - fim;
            texto += vao > it.h * 1.2 ? "   " : (vao > 0.6 ? " " : "");
          }
          texto += it.s;
          fim = it.x + it.w;
        });
        linhas.push(texto);
      });
      linhas.push("");
    }
    return linhas.join("\n");
  }

  async function textoDeArquivoTexto(arquivo) {
    var bytes = new Uint8Array(await arquivo.arrayBuffer());
    var texto = new TextDecoder("utf-8").decode(bytes);
    if ((texto.match(/\uFFFD/g) || []).length > 3) {
      texto = new TextDecoder("iso-8859-1").decode(bytes);
    }
    return texto;
  }

  /* ---------- análise do texto ---------- */

  var SITUACOES = {
    // aprovações
    APR: "aprovado", APRN: "aprovado", APROVADO: "aprovado", APROVADA: "aprovado",
    // dispensas / aproveitamentos (contam para a integralização)
    DISP: "dispensado", DISPENSADO: "dispensado", DISPENSADA: "dispensado", DISPENSA: "dispensado",
    CUMP: "dispensado", CUMPRIU: "dispensado", CUMPRIDO: "dispensado", CUMPRIDA: "dispensado",
    INCORP: "dispensado", INCORPORADO: "dispensado", INCORPORADA: "dispensado",
    APROVEITAMENTO: "dispensado", APROVEITADO: "dispensado", APROVEITADA: "dispensado",
    // reprovações
    REP: "reprovado", REPF: "reprovado", REPMF: "reprovado", REPN: "reprovado", REPNF: "reprovado",
    REPROVADO: "reprovado", REPROVADA: "reprovado",
    // trancamentos / cancelamentos
    TRANC: "trancado", TRANCADO: "trancado", TRANCADA: "trancado", TRANCAMENTO: "trancado",
    CANC: "trancado", CANCELADO: "trancado", CANCELADA: "trancado", DESISTENCIA: "trancado",
    EXCLUIDO: "trancado", EXCLUIDA: "trancado", INDEFERIDO: "trancado",
    // em curso
    MATR: "matriculado", MATRICULADO: "matriculado", MATRICULADA: "matriculado", CURSANDO: "matriculado"
  };
  // Siglas de 2 letras do antigo SIAC. Só valem na própria linha do componente.
  var SITUACOES_CURTAS = { AP: "aprovado", DI: "dispensado", RR: "reprovado", RF: "reprovado", RN: "reprovado", TR: "trancado" };
  var NATUREZAS = { OB: 1, OP: 1, OX: 1, LV: 1, EL: 1, NT: 1, CO: 1, EP: 1, EB: 1, EC: 1 };
  // Natureza do componente no currículo, como o SIGAA marca na coluna antes do código:
  // OB obrigatório, OP optativo, LV livre, EP equivalente a optativo, EB equivalente a obrigatório,
  // EC equivalente a complementar.
  var NATUREZAS_SIGAA = { OB: 1, OP: 1, LV: 1, EP: 1, EB: 1, EC: 1 };

  /* Ordem das colunas do quadro "Carga Horária ... Integralizados/Pendentes". */
  function colunasDoQuadro(norm) {
    var chaves = [["OBRIGATORI", "obrig"], ["OPTATIV", "opt"], ["COMPLEMENTAR", "comp"], ["EXTENS", "ext"], ["LIVRE", "livre"], ["TOTAL", "total"]];
    return chaves
      .map(function (c) { return { pos: norm.indexOf(c[0]), chave: c[1] }; })
      .filter(function (c) { return c.pos >= 0; })
      .sort(function (a, b) { return a.pos - b.pos; })
      .map(function (c) { return c.chave; });
  }

  var RE_CODIGO = /(^|[^A-Z0-9])([A-Z]{3}[A-Z0-9]\d{2,4})(?![A-Z0-9])/;
  var RE_PERIODO = /(^|[^0-9])((?:19|20)\d{2})\s*[.\/-]\s*([1-4])(?![0-9])/;
  var RE_CH_EXPLICITA = /(?:^|[^0-9.,])(\d{2,3})\s*(?:h|hs|horas)\b/i;

  function semAcento(s) {
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function normalizarLinha(s) {
    return semAcento(s).toUpperCase()
      .replace(/\b([A-Z]{3})-([A-Z]\d{2})\b/g, "$1$2"); // LET-E45 -> LETE45
  }

  function situacaoDe(tokenNorm, permitirCurta) {
    var t = tokenNorm.replace(/[^A-Z]/g, "");
    if (!t || t !== tokenNorm.replace(/[().,;:*]/g, "")) return null;
    if (SITUACOES[t]) return { codigo: t, status: SITUACOES[t] };
    if (permitirCurta && SITUACOES_CURTAS[t]) return { codigo: t, status: SITUACOES_CURTAS[t] };
    return null;
  }

  function procurarSituacao(tokensNorm, permitirCurta) {
    var achado = null, achadoCurto = null;
    var primeiroNumero = -1;
    for (var n = 0; n < tokensNorm.length; n++) {
      if (/^\(?\d/.test(tokensNorm[n])) { primeiroNumero = n; break; }
    }
    for (var i = 0; i < tokensNorm.length; i++) {
      var s = situacaoDe(tokensNorm[i], false);
      if (s) { achado = s; achado.indice = i; }
      else if (permitirCurta && primeiroNumero >= 0 && i > primeiroNumero) {
        var c = situacaoDe(tokensNorm[i], true);
        if (c) { achadoCurto = c; achadoCurto.indice = i; }
      }
    }
    var texto = tokensNorm.join(" ");
    if (!achado && /\bEM CURSO\b/.test(texto)) achado = { codigo: "EM CURSO", status: "matriculado", indice: tokensNorm.length };
    return achado || achadoCurto;
  }

  function numero(token) {
    var t = token.replace(/[()]/g, "");
    if (!/^\d{1,3}([.,]\d{1,2})?$/.test(t)) return null;
    return parseFloat(t.replace(",", "."));
  }

  function escolherCH(tokens) {
    var candidatos = [];
    tokens.forEach(function (t) {
      var limpo = t.replace(/[()]/g, "");
      if (/^[1-9]\d{1,2}$/.test(limpo)) {
        var v = parseInt(limpo, 10);
        if (v >= 15 && v <= 600) candidatos.push(v);
      }
    });
    // Cargas horárias usuais: múltiplos de 15 (60h, 90h, 30h...) ou de 17 (68h, 102h, 34h, do calendário antigo).
    var usuais = candidatos.filter(function (v) { return v % 15 === 0 || v % 17 === 0; });
    if (usuais.length) return usuais[0];
    return candidatos.length ? candidatos[0] : null;
  }

  function escolherNota(tokens) {
    var nota = null;
    tokens.forEach(function (t) {
      var limpo = t.replace(/[()]/g, "");
      if (/^\d{1,2}[.,]\d{1,2}$/.test(limpo)) {
        var v = parseFloat(limpo.replace(",", "."));
        if (v >= 0 && v <= 10) nota = v;
      }
    });
    return nota;
  }

  function linhaDeRodape(norm) {
    return /PAGINA \d|SIGAA|EMITIDO|AUTENTICIDADE|UNIVERSIDADE FEDERAL|SUPERINTENDENCIA|HTTPS?:/.test(norm);
  }

  /*
   * Recebe o texto do histórico e devolve:
   *  disciplinas: [{periodo, codigo, nome, ch, nota, situacao, status}]
   *  pendentes:   códigos listados pelo próprio histórico como pendentes
   *  naoReconhecidas: linhas com código de componente mas sem situação reconhecida
   *  resumo: linhas de totais (exigido/integralizado/pendente) para conferência
   *  quadro: { colunas, exigido, integralizado, pendente } do quadro de carga horária do SIGAA
   *  grupos: grupos de optativas pendentes [{nome, minimo, pendente}]
   *  cr: coeficiente de rendimento informado no histórico
   */
  function analisar(texto) {
    var brutas = texto.replace(/\r/g, "").split("\n");
    var disciplinas = [], pendentes = [], naoReconhecidas = [], resumo = [];
    var periodoAtual = "";
    var secaoPendentes = false;
    var grupos = [], cr = null;
    var quadro = { colunas: null, exigido: null, integralizado: null, pendente: null };

    for (var i = 0; i < brutas.length; i++) {
      // NFC e LET-E45 -> LETE45 já no texto original, para as posições baterem com a versão normalizada.
      var original = brutas[i].normalize("NFC").replace(/\u00A0/g, " ").trim()
        .replace(/\b([A-Za-z]{3})-([A-Za-z]\d{2})\b/g, "$1$2");
      if (!original) continue;
      var norm = normalizarLinha(original);

      if (/\d/.test(norm) && /^PENDENTE\b|INTEGRALIZAD|EXIGID|CARGA HORARIA (TOTAL|OBRIGATORIA|OPTATIVA|COMPLEMENTAR|LIVRE|MINIMA)|INGRESSO|CURRICULO\s*:/.test(norm) && resumo.length < 25) {
        resumo.push(original.replace(/\s{2,}/g, "   "));
      }
      var mCR = norm.match(/(?:^|[^A-Z])CR\s*:?\s*(\d{1,2}[.,]\d{1,4})/);
      if (mCR && cr === null) cr = parseFloat(mCR[1].replace(",", "."));
      if (/OBRIGATORI/.test(norm) && /TOTAL/.test(norm) && !/\d/.test(norm)) quadro.colunas = colunasDoQuadro(norm);
      var mQuadro = norm.match(/^(EXIGIDO|INTEGRALIZADO|PENDENTE)\b(.*)$/);
      if (mQuadro) {
        var valores = (mQuadro[2].match(/\d[\d.]*(?=\s*H\b)/g) || []).map(function (n) { return parseInt(n.replace(/\./g, ""), 10); });
        if (valores.length >= 2) quadro[mQuadro[1].toLowerCase()] = valores;
      }
      var mGrupo = original.match(/GRUPO DE OPTATIVAS\s*-\s*(.+?)\s*\(\s*CH\s+M[ÍI]NIMA\s*:?\s*(\d+)\s*h\s*\)\s*(\d+)\s*h/i);
      if (mGrupo) grupos.push({ nome: mGrupo[1].trim(), minimo: parseInt(mGrupo[2], 10), pendente: parseInt(mGrupo[3], 10) });

      if (/PENDENTE/.test(norm) && !RE_CODIGO.test(norm)) secaoPendentes = true;
      if (/COMPONENTES CURRICULARES CURSADOS|ANO\s*\/\s*PERIODO|DISCIPLINAS CURSADAS/.test(norm)) secaoPendentes = false;

      var mPer = norm.match(RE_PERIODO);
      if (mPer) periodoAtual = mPer[2] + "." + mPer[3];

      var mCod = norm.match(RE_CODIGO);
      if (!mCod) continue;
      var codigo = mCod[2];
      var antesDoCodigo = norm.slice(0, mCod.index + mCod[1].length).trim().split(/\s+/);
      var natureza = NATUREZAS_SIGAA[antesDoCodigo[antesDoCodigo.length - 1]] ? antesDoCodigo[antesDoCodigo.length - 1] : "";

      // Trechos depois do código, na linha original (para manter acentos no nome).
      var posCodigo = mCod.index + mCod[1].length + codigo.length;
      var restoOriginal = original.slice(Math.min(posCodigo, original.length));
      var restoNorm = norm.slice(posCodigo);
      var tokensOrig = restoOriginal.replace(/\s+[-–—]\s+/g, " ").replace(/^\s*[-–—:]\s*/, "").split(/\s+/).filter(Boolean);
      var tokensNorm = tokensOrig.map(function (t) { return normalizarLinha(t); });

      var situacao = procurarSituacao(tokensNorm, true);
      var continuacao = [];
      // Situação ou carga horária podem estar na(s) linha(s) seguinte(s) (ex.: linha do docente "(60h)").
      for (var j = i + 1; j < brutas.length && j <= i + 2; j++) {
        var prox = brutas[j].trim();
        if (!prox) continue;
        var proxNorm = normalizarLinha(prox);
        if (RE_CODIGO.test(proxNorm) || RE_PERIODO.test(proxNorm) || linhaDeRodape(proxNorm)) break;
        continuacao.push(proxNorm);
      }
      if (!situacao && continuacao.length) {
        situacao = procurarSituacao(continuacao.join(" ").split(/\s+/), false);
        if (situacao) situacao.indice = tokensNorm.length;
      }

      // Nome: palavras logo após o código, até o primeiro número / situação / turma.
      var nomeTokens = [];
      for (var k = 0; k < tokensOrig.length; k++) {
        var tn = tokensNorm[k];
        if (/^\(?\d/.test(tn) || /^T\d+$/.test(tn) || tn === "--" || situacaoDe(tn, false)) break;
        if (situacao && situacao.indice === k) break;
        nomeTokens.push(tokensOrig[k]);
      }
      while (nomeTokens.length && NATUREZAS[normalizarLinha(nomeTokens[nomeTokens.length - 1])]) {
        var natFinal = normalizarLinha(nomeTokens.pop());
        if (!natureza && NATUREZAS_SIGAA[natFinal]) natureza = natFinal;
      }
      var nome = nomeTokens.join(" ").replace(/^[*#@&§\s-]+|[\s;:,-]+$/g, "");
      // No PDF do SIGAA o nome fica na linha de cima (acima da linha do código) e o docente na de baixo.
      var nomeNaLinhaDoCodigo = !!nome;
      if (!nome) {
        for (var p = i - 1; p >= 0 && p >= i - 2; p--) {
          var anterior = brutas[p].normalize("NFC").replace(/\u00A0/g, " ").trim();
          if (!anterior) continue;
          var anteriorNorm = normalizarLinha(anterior);
          if (!RE_CODIGO.test(anteriorNorm) && !/\(\s*\d+\s*H\)/.test(anteriorNorm) && !linhaDeRodape(anteriorNorm) &&
              !/COMPONENTE CURRICULAR|SEMESTRE|SITUACAO|LEGENDA|CURSADOS|PENDENTE/.test(anteriorNorm) &&
              /[A-Z]{3}/.test(anteriorNorm) && anterior.length <= 140) {
            nome = anterior.replace(/^(?:19|20)\d{2}\s*[.\/-]\s*[1-4]\s+/, "").replace(/\s{2,}/g, " ");
          }
          break;
        }
      }
      // Nome longo quebrado em duas linhas: a linha seguinte só tem letras (sem números nem situação).
      // (No layout do SIGAA, com o nome acima do código, a linha de baixo é o docente ou o próximo componente.)
      if (nomeNaLinhaDoCodigo && continuacao.length && continuacao[0].length <= 60 &&
          /^[A-Z][A-Z ,.'\/()-]*$/.test(continuacao[0]) &&
          !/COMPONENTE|CURRICULAR|PENDENT|LEGENDA|TOTA(L|IS)|CARGA|HORARIA|OBSERVAC|EQUIVALENC|DOCENTE|PROF\b|DR\b|DRA\b|SITUACAO|PERIODO/.test(continuacao[0]) &&
          !procurarSituacao(continuacao[0].split(/\s+/), false)) {
        var proxOriginal = brutas.slice(i + 1).map(function (l) { return l.trim(); }).filter(Boolean)[0] || "";
        nome += " " + proxOriginal.replace(/\s{2,}/g, " ");
      }

      var limite = situacao && situacao.indice <= tokensNorm.length ? situacao.indice : tokensNorm.length;
      var numericos = tokensNorm.slice(nomeTokens.length, limite);
      var ch = null;
      var mExp = restoNorm.match(RE_CH_EXPLICITA);
      if (mExp) ch = parseInt(mExp[1], 10);
      if (!ch) ch = escolherCH(numericos);
      if (!ch && continuacao.length) {
        var mCont = continuacao.join(" ").match(RE_CH_EXPLICITA);
        if (mCont) ch = parseInt(mCont[1], 10);
      }
      var nota = escolherNota(numericos);
      var periodo = mPer ? mPer[2] + "." + mPer[3] : periodoAtual;

      // Na lista de pendências do SIGAA a linha não tem período (ex.: "HACA38 ... Matriculado 60 h").
      if (situacao && (!secaoPendentes || mPer)) {
        disciplinas.push({
          periodo: periodo,
          codigo: codigo,
          nome: nome,
          ch: ch,
          nota: nota,
          situacao: situacao.codigo,
          status: situacao.status,
          natureza: natureza
        });
      } else if (secaoPendentes) {
        if (!pendentes.some(function (x) { return x.codigo === codigo; })) {
          pendentes.push({ codigo: codigo, nome: nome, ch: ch, status: situacao ? situacao.status : "" });
        }
      } else if (!linhaDeRodape(norm)) {
        naoReconhecidas.push(original.replace(/\s{2,}/g, "   "));
      }
    }

    return {
      disciplinas: disciplinas,
      pendentes: pendentes,
      naoReconhecidas: naoReconhecidas,
      resumo: resumo,
      quadro: quadro,
      grupos: grupos,
      cr: cr
    };
  }

  async function lerArquivo(arquivo) {
    var ehPdf = /\.pdf$/i.test(arquivo.name) || arquivo.type === "application/pdf";
    var texto = ehPdf ? await textoDoPDF(arquivo) : await textoDeArquivoTexto(arquivo);
    var resultado = analisar(texto);
    resultado.texto = texto;
    return resultado;
  }

  return { lerArquivo: lerArquivo, analisar: analisar, carregarPdfJs: carregarPdfJs };
})();
