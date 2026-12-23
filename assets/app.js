(function () {
  "use strict";

  var CHAVE = "integralizacao-bict-v1";
  var STATUS = [
    { id: "aprovado", nome: "Aprovado" },
    { id: "dispensado", nome: "Dispensado / aproveitado" },
    { id: "matriculado", nome: "Em curso" },
    { id: "reprovado", nome: "Reprovado" },
    { id: "trancado", nome: "Trancado / cancelado" },
    { id: "desconhecido", nome: "A revisar" }
  ];
  var CONTA = { aprovado: true, dispensado: true };
  var NATUREZA_NOME = { OB: "Obrigatório", OP: "Optativo", LV: "Livre", EP: "Equivalente a optativo", EB: "Equivalente a obrigatório", EC: "Equivalente a complementar" };

  function $(id) { return document.getElementById(id); }
  /* Carga horária de um componente "padrão" na matriz (60h hoje na UFBA; 68h no quadro de 2010). */
  function chComp() { return Number(estado && estado.config && estado.config.chComponente) || 60; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function h(n) { return Math.round(n).toLocaleString("pt-BR") + "\u00A0h"; }
  function pct(a, b) { return b ? Math.min(100, (a / b) * 100) : 0; }
  function pctTexto(a, b) { return Math.floor(pct(a, b)).toLocaleString("pt-BR") + "%"; }
  var contadorId = 0;
  function novoId() { contadorId += 1; return "d" + Date.now().toString(36) + contadorId; }
  function chavePeriodo(p) {
    var m = String(p || "").match(/(\d{4})\D*(\d)?/);
    return m ? parseInt(m[1], 10) * 10 + parseInt(m[2] || "0", 10) : 99999;
  }
  function lerNota(v) {
    var t = String(v === null || v === undefined ? "" : v).trim().replace(",", ".");
    if (!t || t === "-" || t === "--") return null;
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }
  function notaTexto(n) {
    return n === null || n === undefined || n === "" ? "" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  }

  /* ---------- estado ---------- */

  function novoEstado() {
    return {
      disciplinas: [],
      config: clone(window.CURRICULO_PADRAO),
      matrizId: "atual",
      configPersonalizada: false,
      percurso: { tipo: "grande", area: "", prefixos: "", codigos: "", obrigatorias: "", ch: 544 },
      horas: { ac: 0, ext: 0 },
      incluirCursando: true,
      sugestao: { porSemestre: 5, recusadas: [] },
      leitura: null
    };
  }

  /* Versão do leitor de histórico: dados lidos por um leitor mais antigo devem ser lidos de novo. */
  var VERSAO_LEITOR = 2;
  var avisoAtualizacao = "";

  function carregar() {
    try {
      var bruto = localStorage.getItem(CHAVE);
      if (!bruto) return null;
      var e = JSON.parse(bruto);
      var base = novoEstado();
      Object.keys(base).forEach(function (k) { if (e[k] === undefined) e[k] = base[k]; });
      if (!window.MATRIZES[e.matrizId]) e.matrizId = "atual";
      var matrizAntiga = e.config && (e.config.versao || 0) < window.CURRICULO_PADRAO.versao;
      if (matrizAntiga) {
        // A estrutura da matriz mudou: a salva (mesmo alterada) é de uma versão anterior do site.
        e.matrizId = "atual";
        e.configPersonalizada = false;
      }
      if (!e.configPersonalizada || !e.config || !Array.isArray(e.config.blocos)) e.config = clone(window.MATRIZES[e.matrizId]);
      var leituraAntiga = e.disciplinas && e.disciplinas.length && e.leitura && (e.leitura.versaoLeitor || 0) < VERSAO_LEITOR;
      if (leituraAntiga) {
        avisoAtualizacao = "O site foi atualizado e esta tabela foi lida pela versão anterior. Envie o histórico de novo para ler os nomes, a natureza (OB/OP/LV) e o quadro do SIGAA.";
      } else if (matrizAntiga) {
        avisoAtualizacao = "O site foi atualizado: a matriz agora segue o currículo atual do SIGAA (2.400 h).";
      }
      return e;
    } catch (err) {
      return null;
    }
  }

  var salvarTimer = null;
  function salvar() {
    clearTimeout(salvarTimer);
    salvarTimer = setTimeout(function () {
      try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (err) { /* modo privado */ }
    }, 150);
  }

  var estado = carregar() || novoEstado();

  function nomesConhecidos() {
    var mapa = {};
    estado.config.blocos.forEach(function (b) {
      (b.componentes || []).forEach(function (c) { mapa[Calculo.normCodigo(c.codigo)] = c; });
    });
    return mapa;
  }

  function blocoPorId(id) {
    return estado.config.blocos.filter(function (b) { return b.id === id; })[0];
  }

  function opcoesCalculo(incluirCursando) {
    return {
      incluirMatriculadas: incluirCursando,
      horasManuais: { ac: estado.horas.ac, ext: estado.horas.ext },
      ac: estado.percurso.tipo === "ac" ? { codigos: estado.percurso.codigos + " " + estado.percurso.obrigatorias, prefixos: estado.percurso.prefixos } : null
    };
  }

  /* ---------- leitura do histórico ---------- */

  function mensagem(texto, tipo) {
    var el = $("mensagem");
    el.textContent = texto || "";
    el.className = "mensagem" + (tipo ? " " + tipo : "");
  }

  function aplicarLeitura(r, origem) {
    if (!r.disciplinas.length) {
      mensagem("Não encontrei componentes curriculares em " + origem + ". Se o PDF for uma imagem escaneada, abra o histórico no SIGAA, copie o texto e use “Colar texto do histórico”.", "erro");
      $("area-colar").hidden = false;
      return;
    }
    if (estado.disciplinas.length && !confirm("Substituir os " + estado.disciplinas.length + " componentes que já estão na tabela pelos do novo histórico?")) {
      mensagem("");
      return;
    }
    var conhecidos = nomesConhecidos();
    estado.disciplinas = r.disciplinas.map(function (d) {
      var conhecido = conhecidos[d.codigo];
      return {
        id: novoId(),
        periodo: d.periodo || "",
        codigo: d.codigo,
        nome: d.nome || (conhecido ? conhecido.nome : ""),
        ch: d.ch || (conhecido ? conhecido.ch : null),
        nota: d.nota,
        situacao: d.situacao,
        status: d.status,
        natureza: d.natureza || "",
        bloco: "auto",
        equivale: ""
      };
    });
    estado.leitura = {
      origem: origem,
      pendentes: r.pendentes || [],
      naoReconhecidas: r.naoReconhecidas || [],
      resumo: r.resumo || [],
      quadro: r.quadro || null,
      grupos: r.grupos || [],
      cr: typeof r.cr === "number" ? r.cr : null,
      versaoLeitor: VERSAO_LEITOR
    };
    salvar();
    renderTudo();
    var semCH = estado.disciplinas.filter(function (d) { return !d.ch; }).length;
    var fora = estado.disciplinas.filter(function (d) { return NAO_CONCLUIU[d.status]; }).length;
    mensagem("Li " + estado.disciplinas.length + " componentes de " + origem + (fora ? " (" + fora + " entre reprovadas e trancadas ficam fora do quadro)" : "") + "." +
      (semCH ? " " + semCH + " estão sem carga horária: preencha na tabela." : " Confira a tabela abaixo."), "ok");
    $("resultado").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function processarArquivo(arquivo) {
    if (!arquivo) return;
    mensagem("Lendo " + arquivo.name + "…");
    Parser.lerArquivo(arquivo).then(function (r) {
      aplicarLeitura(r, arquivo.name);
    }).catch(function (err) {
      console.error(err);
      var rede = /import|fetch|module|network|Failed/i.test(String(err && err.message));
      mensagem(rede
        ? "Não consegui carregar o leitor de PDF (é preciso estar on-line). Você pode colar o texto do histórico."
        : "Não consegui ler este arquivo (" + (err && err.message ? err.message : "erro desconhecido") + "). Tente colar o texto do histórico.", "erro");
      $("area-colar").hidden = false;
    });
  }

  /* ---------- resultado ---------- */

  /* aMais: horas feitas além do limite, desenhadas depois do fim da barra (na mesma escala). */
  function medidor(feito, emCurso, exigido, rotulo, grande, aMais) {
    var pf = pct(feito, exigido);
    var pc = Math.max(0, Math.min(100 - pf, pct(emCurso, exigido)));
    var descricao = rotulo + ": " + h(feito) + " de " + h(exigido) + (emCurso > 0 ? ", mais " + h(emCurso) + " em curso" : "") + (aMais > 0 ? ". Fez " + h(aMais) + " a mais, além do limite" : "");
    var classe = grande ? " grande" : "";
    return '<div class="medidor-linha" role="img" aria-label="' + esc(descricao) + '" title="' + esc(descricao) + '">' +
      '<div class="medidor' + classe + '" style="flex-grow:' + (Number(exigido) || 1) + '">' +
      '<span class="m-feito" style="width:' + pf.toFixed(2) + '%"></span>' +
      (pc > 0 ? '<span class="m-curso" style="width:' + pc.toFixed(2) + '%"></span>' : "") +
      "</div>" +
      (aMais > 0 ? '<div class="m-mais' + classe + '" style="flex-grow:' + aMais + '"></div>' : "") +
      "</div>";
  }

  var ICONE_OK = '<svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M6.2 11.4 2.8 8l-1.1 1.1 4.5 4.5 8.1-8.1-1.1-1.1z"/></svg>';
  var ICONE_CURSO = '<svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 12.5A5.5 5.5 0 1 1 8 2.5a5.5 5.5 0 0 1 0 11ZM8.75 4h-1.5v4.6l3.4 2 .75-1.3-2.65-1.55z"/></svg>';
  var ICONE_PENDENTE = '<svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  var ICONE_ALERTA = '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path fill="currentColor" d="M8 1 0.5 14.5h15L8 1Zm.75 11.5h-1.5V11h1.5v1.5Zm0-3h-1.5V6h1.5v3.5Z"/></svg>';

  function renderTotal(res, proj) {
    var temCursando = estado.incluirCursando && proj.total > res.total;
    var componentesAprovados = estado.disciplinas.filter(function (d) { return CONTA[d.status]; }).length;
    var crHistorico = estado.leitura && typeof estado.leitura.cr === "number" ? estado.leitura.cr : null;
    var cr = crHistorico !== null ? crHistorico : Calculo.coeficiente(estado.disciplinas);

    var base = temCursando ? proj : res;
    var faltaDisciplinas = 0, faltaManual = 0;
    estado.config.blocos.forEach(function (b) {
      var r = base.blocos[b.id];
      var falta = Math.max(0, r.exigido - r.contado);
      if (b.tipo === "manual") faltaManual += falta; else faltaDisciplinas += falta;
    });
    var nComp = Math.ceil(faltaDisciplinas / chComp());
    var nSem = Math.ceil(nComp / estado.sugestao.porSemestre);
    var estimativa;
    if (faltaDisciplinas <= 0 && faltaManual <= 0) {
      estimativa = temCursando
        ? "Se você for aprovado(a) nos componentes em curso, a carga horária da matriz estará completa."
        : "Pela matriz configurada, a carga horária está completa. Confirme a integralização no SIGAA e no Colegiado.";
    } else {
      var partes = [];
      if (faltaDisciplinas > 0) {
        partes.push("cerca de <strong>" + nComp + " componente" + (nComp > 1 ? "s" : "") + " de " + chComp() + "\u00A0h</strong> (≈ " + nSem + " semestre" + (nSem > 1 ? "s" : "") + " com " + estado.sugestao.porSemestre + " por semestre)");
      }
      if (faltaManual > 0) partes.push("<strong>" + h(faltaManual) + "</strong> de atividades complementares/extensão");
      estimativa = (temCursando ? "Depois dos componentes em curso, ainda faltarão " : "Faltam ") + partes.join(" e ") + ".";
    }

    $("painel-total").innerHTML =
      '<div class="total-grade">' +
        '<div class="total-numero">' +
          '<p class="rotulo-hero">Carga horária integralizada</p>' +
          '<p class="valor-hero">' + Math.round(res.total).toLocaleString("pt-BR") + '<span> h</span></p>' +
          '<p class="de">de ' + h(res.exigido) + " · <strong>" + pctTexto(res.total, res.exigido) + "</strong></p>" +
          (res.excedente > 0 ? '<p class="fez-a-mais"><span class="chave mais"></span>fez <strong>' + h(res.excedente) + "</strong> a mais</p>" : "") +
        "</div>" +
        '<div class="total-barra">' +
          medidor(res.total, temCursando ? proj.total - res.total : 0, res.exigido, "Carga horária total", true, res.excedente) +
          '<ul class="legenda">' +
            '<li><span class="chave feito"></span>Integralizado</li>' +
            (temCursando ? '<li><span class="chave curso"></span>Em curso</li>' : "") +
            '<li><span class="chave trilha"></span>A cumprir</li>' +
            (res.excedente > 0 ? '<li><span class="chave mais"></span>Fez a mais (não diminui o que falta)</li>' : "") +
          "</ul>" +
          '<p class="estimativa">' + estimativa + "</p>" +
        "</div>" +
        '<dl class="estatisticas">' +
          "<div><dt>Faltam</dt><dd>" + h(res.pendente) + "</dd></div>" +
          (temCursando ? "<div><dt>Com os em curso</dt><dd>" + h(proj.total) + " <small>(" + pctTexto(proj.total, proj.exigido) + ")</small></dd></div>" : "") +
          "<div><dt>" + (crHistorico !== null ? "CR (histórico)" : "CR estimado") + "</dt><dd>" + (cr === null ? "—" : cr.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + "</dd></div>" +
          "<div><dt>Componentes aprovados</dt><dd>" + componentesAprovados + "</dd></div>" +
        "</dl>" +
      "</div>";
  }

  function renderBlocos(res, proj) {
    var html = '<h2>Por bloco da matriz</h2><ul class="lista-blocos">';
    estado.config.blocos.forEach(function (b) {
      var r = res.blocos[b.id];
      if (!r.exigido) return;
      var rp = proj.blocos[b.id];
      var emCurso = estado.incluirCursando ? Math.max(0, rp.contado - r.contado) : 0;
      var falta = Math.max(0, r.exigido - r.contado);
      var rodape;
      if (falta <= 0) {
        rodape = '<span class="selo ok">' + ICONE_OK + "Concluído</span>";
      } else {
        var nComp = Math.ceil(falta / chComp());
        rodape = '<span class="falta">Faltam ' + h(falta) +
          (b.tipo === "manual" ? "" : " · ~" + nComp + " componente" + (nComp > 1 ? "s" : "") + " de " + chComp() + "\u00A0h") + "</span>" +
          (emCurso > 0 ? '<span class="selo curso">' + ICONE_CURSO + h(emCurso) + " em curso</span>" : "");
      }
      var extra = "", aMais = b.tipo === "livre" ? res.excedente : 0;
      if (aMais > 0) rodape += '<span class="selo mais"><span class="chave mais"></span>Fez ' + h(aMais) + " a mais</span>";
      if (b.tipo === "livre" && r.recebido > 0) {
        extra = '<p class="dica">Inclui ' + h(Math.min(r.recebido, r.contado)) + " que excederam outros blocos.</p>";
      }
      if (b.tipo === "livre" && estado.incluirCursando && proj.excedente > res.excedente) {
        extra += '<p class="dica">Das que você está cursando, ' + h(proj.excedente - res.excedente) + " também vão passar do limite.</p>";
      }
      if (b.tipo === "manual") {
        extra = '<p class="dica">Horas informadas no passo 2' + (b.id === "ac" ? " (e componentes marcados em <em>Contar em</em>)" : "") + ".</p>";
      }
      html += '<li class="bloco">' +
        '<div class="bloco-topo"><span class="bloco-nome">' + esc(b.nome) + '</span><span class="bloco-valor"><strong>' +
          Math.round(r.contado).toLocaleString("pt-BR") + "</strong> / " + h(r.exigido) + "</span></div>" +
        medidor(r.contado, emCurso, r.exigido, b.nome, false, aMais) +
        '<div class="bloco-rodape">' + rodape + "</div>" + extra +
        "</li>";
    });
    html += "</ul>";
    if (res.excedente > 0) {
      html += '<p class="dica excedente">Você fez <strong>' + h(res.excedente) + "</strong> a mais do que o limite, e elas não diminuem o que falta. Até 120\u00A0h de componentes cursados além da carga mínima podem valer como Atividades Complementares (Res. 01/2009 da Congregação do IHAC): marque-os em <em>Contar em → Atividades complementares</em>.</p>";
    }
    $("painel-blocos").innerHTML = html;
  }

  /* Códigos de linhas do histórico que o leitor não conseguiu interpretar: podem ser de matérias já feitas. */
  function codigosEmDuvida() {
    return ((estado.leitura || {}).naoReconhecidas || []).reduce(function (lista, linha) {
      return lista.concat(String(linha).toUpperCase().match(/\b[A-Z]{3}[A-Z0-9]\d{2,4}\b/g) || []);
    }, []);
  }

  /* Sugestão do que cursar nos próximos semestres (Calculo.sugerir). */
  function renderSugestoes() {
    var pref = estado.sugestao;
    var s = Calculo.sugerir(estado.disciplinas, estado.config, opcoesCalculo(true), {
      nomes: window.NOMES_COMPONENTES || {},
      porSemestre: pref.porSemestre,
      recusadas: pref.recusadas,
      acObrigatorias: estado.percurso.obrigatorias,
      emDuvida: codigosEmDuvida(),
      pendentesSigaa: ((estado.leitura || {}).pendentes || []).map(function (p) { return p.codigo; })
    });
    var ct = blocoPorId("ct");
    var temEmCurso = estado.disciplinas.some(function (d) { return d.status === "matriculado"; });
    var opcoes = [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) {
      return '<option value="' + n + '"' + (n === Number(pref.porSemestre) ? " selected" : "") + ">" + n + "</option>";
    }).join("");

    var html = '<div class="cabecalho-sugestoes"><h2>Sugestão para os próximos semestres</h2>' +
      (s.total ? '<label class="por-semestre">Componentes por semestre <select id="sug-por-semestre">' + opcoes + "</select></label>" : "") + "</div>";
    if (!s.total) {
      html += "<p>" + (temEmCurso ? "Passando no que está em curso, não falta" : "Não falta") + " nenhum componente da matriz." +
        (s.manual > 0 ? " Restam <strong>" + h(s.manual) + "</strong> de atividades complementares/extensão." : "") + "</p>";
      $("painel-sugestoes").innerHTML = html;
      return;
    }

    html += '<p class="dica intro-sugestoes">' + (temEmCurso ? "Considera que você vai passar no que está cursando. " : "") +
      "Primeiro os obrigatórios, depois a Grande Área, as Culturas e as livres. O que você já fez ou está cursando não entra na lista." +
      (s.manual > 0 ? " Em paralelo, faltam <strong>" + h(s.manual) + "</strong> de atividades complementares/extensão." : "") + "</p>";
    html += '<div class="semestres">' + s.semestres.map(function (sem) {
      return '<section class="semestre"><h3>' + esc(sem.periodo) + ' <span class="contagem">' + h(sem.ch) + "</span></h3><ul>" +
        sem.itens.map(function (it) {
          var bloco = blocoPorId(it.bloco);
          var nome = it.nome || (it.codigo ? "Componente " + it.codigo : bloco.tipo === "livre" ? "Optativa ou livre à sua escolha" : bloco.curto + " à sua escolha");
          var info = it.motivo === "ac" ? "Obrigatória da sua AC" : it.motivo === "escolha" ? "" : bloco.curto;
          if (it.tentativa) {
            info += " · " + (it.tentativa.status === "trancado" ? "você trancou" : "você não passou") + (it.tentativa.periodo ? " em " + esc(it.tentativa.periodo) : "");
          }
          var trocavel = it.motivo === "lista" || it.motivo === "tentativa";
          return '<li><span class="cod">' + (it.codigo ? esc(it.codigo) : "—") + '</span><span class="nome">' + esc(nome) + "</span>" +
            '<span class="info">' + (info ? info + " · " : "") + h(it.ch) + "</span>" +
            (trocavel ? '<button type="button" class="botao-texto trocar" data-trocar="' + esc(it.codigo) + '" aria-label="Trocar ' + esc(it.codigo) + ' por outra sugestão">Trocar</button>' : "") + "</li>";
        }).join("") + "</ul></section>";
    }).join("") + "</div>";
    html += '<p class="dica">São só sugestões: muitos códigos HAC vêm do Quadro Curricular de 2010 e podem não ser mais ofertados. Confira oferta, horário e pré-requisitos no SIGAA; se não houver, clique em <em>Trocar</em>.' +
      (ct && (ct.prefixos || []).length ? " Também valem na Grande Área componentes com código " + esc(ct.prefixos.join(", ")) + "." : "") + "</p>";
    if (pref.recusadas.length) html += '<button type="button" class="botao-texto" id="sug-restaurar">Voltar às sugestões iniciais</button>';
    $("painel-sugestoes").innerHTML = html;
  }

  function renderObrigatorias(res) {
    var cumpridas = res.obrigatorias.filter(function (o) { return o.cumpridaPor; }).length;
    var html = '<h2>Obrigatórios <span class="contagem">' + cumpridas + "/" + res.obrigatorias.length + "</span></h2><ul class=\"checklist\">";
    res.obrigatorias.forEach(function (o) {
      var classe, icone, info;
      if (o.cumpridaPor) {
        classe = "ok"; icone = ICONE_OK;
        info = (o.cumpridaPor.status === "dispensado" ? "Dispensado" : "Aprovado") + (o.cumpridaPor.periodo ? " em " + esc(o.cumpridaPor.periodo) : "");
      } else if (o.emCurso) {
        classe = "curso"; icone = ICONE_CURSO; info = "Em curso" + (o.emCurso.periodo ? " (" + esc(o.emCurso.periodo) + ")" : "");
      } else {
        classe = "pendente"; icone = ICONE_PENDENTE; info = "Pendente";
      }
      html += '<li class="' + classe + '"><span class="icone">' + icone + '</span><span class="cod">' + esc(o.componente.codigo) +
        '</span><span class="nome">' + esc(o.componente.nome) + '</span><span class="info">' + info + "</span></li>";
    });
    html += "</ul>";
    $("painel-obrigatorias").innerHTML = html;
  }

  function renderAC() {
    var painel = $("painel-ac");
    var p = estado.percurso;
    if (p.tipo !== "ac") { painel.hidden = true; return; }
    painel.hidden = false;
    var area = (window.AREAS_CONCENTRACAO.filter(function (a) { return a.id === p.area; })[0] || {}).nome || "Área de Concentração";
    var prog = Calculo.progressoAC(estado.disciplinas, p);
    var exigido = Number(p.ch) || 0;
    var html = "<h2>" + esc(area) + "</h2>";
    if (exigido > 0) {
      html += '<div class="bloco-topo"><span class="bloco-nome">Componentes da AC</span><span class="bloco-valor"><strong>' +
        Math.round(Math.min(prog.horas, exigido)).toLocaleString("pt-BR") + "</strong> / " + h(exigido) + "</span></div>" +
        medidor(Math.min(prog.horas, exigido), estado.incluirCursando ? prog.emCurso : 0, exigido, "Área de Concentração", false);
    } else {
      html += "<p>" + h(prog.horas) + " em componentes da AC.</p>";
    }
    var obrig = Calculo.listaDeTexto(p.obrigatorias);
    if (obrig.length) {
      html += prog.obrigatoriasPendentes.length
        ? '<p class="dica">Obrigatórios da AC pendentes: <strong>' + prog.obrigatoriasPendentes.map(esc).join(", ") + "</strong></p>"
        : '<p class="dica"><span class="selo ok">' + ICONE_OK + "Obrigatórios da AC cumpridos</span></p>";
    } else {
      html += '<p class="dica">Informe os obrigatórios da AC no passo 2 para acompanhar o que falta.</p>';
    }
    html += '<p class="dica">Conta as horas aprovadas em componentes que casam com os códigos e prefixos informados. Eles entram na integralização como Optativas de C&amp;T.</p>';
    painel.innerHTML = html;
  }

  /* Valor de uma célula do quadro do SIGAA (linha exigido/integralizado/pendente x coluna). */
  function valorDoQuadro(quadro, linha, coluna) {
    if (!quadro || !quadro[linha]) return null;
    var colunas = quadro.colunas && quadro.colunas.length === quadro[linha].length ? quadro.colunas : ["obrig", "opt", "comp", "total"];
    var i = colunas.indexOf(coluna);
    return i >= 0 && i < quadro[linha].length ? quadro[linha][i] : null;
  }

  /* Conferência com o quadro de carga horária do próprio histórico (SIGAA). */
  function renderSigaa(res) {
    var painel = $("painel-sigaa");
    var leitura = estado.leitura || {};
    var q = leitura.quadro;
    if (!q || !q.integralizado) { painel.hidden = true; return; }
    var blocos = estado.config.blocos;
    function soma(filtro) {
      return blocos.filter(filtro).reduce(function (t, b) { return t + res.blocos[b.id].contado; }, 0);
    }
    var site = {
      obrig: soma(function (b) { return b.tipo === "lista"; }),
      opt: soma(function (b) { return b.tipo === "regra" || b.tipo === "livre"; }),
      comp: soma(function (b) { return b.id === "ac"; }),
      ext: soma(function (b) { return b.id === "ext"; }),
      total: res.total
    };
    var rotulos = { obrig: "Obrigatórias", opt: "Optativos", comp: "Complementares", ext: "Extensão", livre: "Livres", total: "Total" };
    var colunas = q.colunas && q.colunas.length === q.integralizado.length ? q.colunas : ["obrig", "opt", "comp", "total"];
    function n(v) { return Math.round(v).toLocaleString("pt-BR"); }
    // Horas de componentes que a pessoa marcou aqui como Atividades Complementares: saem dos optativos.
    var movidas = (res.blocos.ac ? res.blocos.ac.itens : []).reduce(function (t, d) { return t + (d.natureza === "EC" ? 0 : Number(d.ch) || 0); }, 0);
    var pendencias = [];
    var linhas = colunas.map(function (c) {
      var sigaa = valorDoQuadro(q, "integralizado", c);
      var exigido = valorDoQuadro(q, "exigido", c);
      var nosso = site[c];
      var aMais = c === "opt" || c === "total" ? res.excedente : 0;
      if (nosso !== undefined && c !== "total") {
        var resto = sigaa - nosso - aMais - (c === "opt" ? movidas : 0);
        if (resto < 0 && c === "comp") {
          pendencias.push("O SIGAA ainda não mostra " + h(-resto) + " de atividades complementares que você informou ou marcou aqui.");
        } else if (resto) {
          pendencias.push("<strong>" + rotulos[c] + ":</strong> " + (resto > 0
            ? h(resto) + " do SIGAA não apareceram na tabela."
            : "a tabela tem " + h(-resto) + " que o SIGAA não soma.") + " Confira a carga horária, a situação e o bloco das disciplinas.");
        }
      }
      return "<tr><th scope=\"row\">" + (rotulos[c] || c) + "</th>" +
        '<td class="num">' + (exigido === null ? "—" : n(exigido)) + "</td>" +
        '<td class="num">' + (nosso === undefined ? "—" : n(nosso)) + "</td>" +
        '<td class="num">' + (aMais > 0 ? '<span class="chave mais"></span> <strong>' + n(aMais) + "</strong>" : nosso === undefined ? "—" : "0") + "</td>" +
        '<td class="num">' + n(sigaa) + "</td></tr>";
    }).join("");
    var notas = "";
    if (res.excedente > 0) {
      var faltando = blocos.filter(function (b) { return b.tipo === "regra" && res.blocos[b.id].contado < res.blocos[b.id].exigido; })
        .map(function (b) { return "<strong>" + esc(b.nome) + "</strong> (faltam " + h(res.blocos[b.id].exigido - res.blocos[b.id].contado) + ")"; });
      notas += '<p class="nota-sigaa"><strong>Você fez ' + h(res.excedente) + " a mais.</strong> São optativas além do limite. O SIGAA soma todas" +
        (faltando.length ? ", mas elas não substituem o que falta em " + faltando.join(" e ") : "") + ".</p>";
    }
    pendencias.forEach(function (p) { notas += '<p class="nota-sigaa">' + p + "</p>"; });
    var grupos = (leitura.grupos || []).map(function (g) {
      var feito = Math.max(0, g.minimo - g.pendente);
      return "<li><strong>" + esc(g.nome) + "</strong>: " + h(feito) + " de " + h(g.minimo) + " (faltam " + h(g.pendente) + ")</li>";
    }).join("");
    painel.hidden = false;
    painel.innerHTML = "<h2>Conferência com o SIGAA</h2>" +
      '<div class="tabela-rolagem"><table class="tabela-sigaa"><thead><tr><th scope="col">Horas</th><th scope="col" class="num">Exigido</th><th scope="col" class="num">Contam</th><th scope="col" class="num">Fez a mais</th><th scope="col" class="num">SIGAA</th></tr></thead><tbody>' +
      linhas + "</tbody></table></div>" + notas +
      (grupos ? '<p class="rotulo">Grupos de optativas pendentes no SIGAA</p><ul class="grupos">' + grupos + "</ul>" : "") +
      '<p class="dica">“SIGAA” é o integralizado que está no seu histórico: o que conta para a matriz mais o que você fez a mais. As disciplinas em curso não entram.</p>';
  }

  /* Maior número da linha "Exigido" do quadro de carga horária do histórico (o total). */
  function totalExigidoNoHistorico(resumo) {
    var maior = 0;
    (resumo || []).forEach(function (linha) {
      var norm = linha.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
      if (!/^(CH\s+|CARGA HORARIA\s+)?EXIGID/.test(norm)) return;
      (norm.match(/\d[\d.]*/g) || []).forEach(function (n) {
        var v = parseInt(n.replace(/\./g, ""), 10);
        if (v > maior && v < 10000) maior = v;
      });
    });
    return maior >= 1000 ? maior : 0;
  }

  function renderAlertas(res, proj) {
    var itens = [];
    var leitura = estado.leitura || {};

    var revisar = estado.disciplinas.filter(function (d) { return d.status === "desconhecido"; });
    if (revisar.length) itens.push("<strong>" + revisar.length + " componente(s)</strong> com situação “A revisar” não estão sendo contados.");

    var semCH = estado.disciplinas.filter(function (d) { return (CONTA[d.status] || d.status === "matriculado") && !(Number(d.ch) > 0); });
    if (semCH.length) itens.push("Sem carga horária: <strong>" + semCH.map(function (d) { return esc(d.codigo); }).join(", ") + "</strong>. Preencha a CH na tabela.");

    var hacLivre = estado.disciplinas.filter(function (d) {
      var dest = proj.destinos[d.id];
      var cod = Calculo.normCodigo(d.equivale || d.codigo);
      if (dest !== "livre" || d.bloco !== "auto" || d.natureza === "LV" || !/^G?HAC/.test(cod)) return false;
      return !estado.config.blocos.some(function (b) {
        return b.tipo !== "livre" && b.tipo !== "manual" && Calculo.aceita(b, cod, null, d.nome);
      });
    });
    var hacOptativos = hacLivre.filter(function (d) { return d.natureza === "OP" || d.natureza === "EP"; });
    var hacSemMarca = hacLivre.filter(function (d) { return hacOptativos.indexOf(d) < 0; });
    function codigosDe(lista) { return lista.map(function (d) { return esc(d.codigo); }).join(", "); }
    if (hacOptativos.length) {
      itens.push("<strong>" + codigosDe(hacOptativos) + "</strong>: o SIGAA marca como optativo (OP), mas não sei de qual grupo. Contei em “Demais optativas”. Se " +
        (hacOptativos.length > 1 ? "algum for" : "for") + " da Grande Área ou de uma Cultura, mude em <em>Contar em</em>.");
    }
    if (hacSemMarca.length) {
      itens.push("<strong>" + codigosDe(hacSemMarca) + "</strong> " + (hacSemMarca.length > 1 ? "foram contados" : "foi contado") +
        " como livre: componentes HAC fora das listas oficiais devem ser consultados no Colegiado. Se ele classificar de outro jeito, mude em <em>Contar em</em>.");
    }

    var repetidas = estado.disciplinas.filter(function (d) { return res.destinos[d.id] === "repetida"; });
    if (repetidas.length) {
      itens.push("Aprovado(s) mais de uma vez, contado(s) só uma: <strong>" + repetidas.map(function (d) { return esc(d.codigo); }).join(", ") + "</strong>.");
    }

    var exigidoHistorico = valorDoQuadro(leitura.quadro, "exigido", "total") || totalExigidoNoHistorico(leitura.resumo);
    if (exigidoHistorico && exigidoHistorico !== res.exigido) {
      itens.push("Seu histórico informa <strong>" + h(exigidoHistorico) + "</strong> exigidas no total, mas a matriz configurada soma <strong>" + h(res.exigido) +
        "</strong>. Confira os blocos no quadro “Exigido” do histórico e ajuste em <em>Ajustar matriz curricular</em> (por exemplo, horas de extensão).");
    }

    if (leitura.pendentes && leitura.pendentes.length) {
      itens.push("O próprio histórico lista como obrigatório(s) pendente(s): <strong>" + leitura.pendentes.map(function (p) { return esc(p.codigo); }).join(", ") + "</strong>.");
    }

    var detalhes = "";
    if (leitura.resumo && leitura.resumo.length) {
      detalhes += '<details><summary>Totais que aparecem no histórico (para conferir)</summary><pre>' + leitura.resumo.map(esc).join("\n") + "</pre></details>";
    }
    if (leitura.naoReconhecidas && leitura.naoReconhecidas.length) {
      detalhes += "<details><summary>" + leitura.naoReconhecidas.length + " linha(s) com código de componente que não consegui interpretar</summary><pre>" +
        leitura.naoReconhecidas.map(esc).join("\n") + "</pre><p class=\"dica\">Se alguma for um componente cursado, adicione-o pela última linha da tabela.</p></details>";
    }

    var painel = $("painel-alertas");
    if (!itens.length && !detalhes) { painel.hidden = true; return; }
    painel.hidden = false;
    painel.innerHTML = "<h2>Pontos de atenção</h2>" +
      (itens.length ? '<ul class="alertas">' + itens.map(function (t) { return '<li><span class="icone">' + ICONE_ALERTA + "</span><span>" + t + "</span></li>"; }).join("") + "</ul>" : "") +
      detalhes;
  }

  /* ---------- tabela ---------- */

  function opcoesStatus(sel) {
    return STATUS.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === sel ? " selected" : "") + ">" + s.nome + "</option>";
    }).join("");
  }

  function opcoesBloco(sel) {
    var html = '<option value="auto"' + (sel === "auto" || !sel ? " selected" : "") + ">Automático</option>";
    estado.config.blocos.forEach(function (b) {
      if (b.tipo === "manual" && b.id !== "ac" && !(Number(b.ch) > 0)) return;
      html += '<option value="' + esc(b.id) + '"' + (sel === b.id ? " selected" : "") + ">" + esc(b.curto || b.nome) + "</option>";
    });
    html += '<option value="ignorar"' + (sel === "ignorar" ? " selected" : "") + ">Não contar</option>";
    return html;
  }

  function descricaoDestino(d, res, proj) {
    if (d.bloco === "ignorar") return "não conta";
    if (!CONTA[d.status] && d.status !== "matriculado") return "não conta";
    var destino = CONTA[d.status] ? res.destinos[d.id] : proj.destinos[d.id];
    var sufixo = d.status === "matriculado" ? " (em curso)" : "";
    if (!destino) return d.status === "matriculado" ? "em curso" : "não conta";
    if (destino === "repetida") return "repetida, não conta";
    if (destino === "excedente") return "excedente";
    var b = blocoPorId(destino);
    return (b ? b.curto || b.nome : destino) + sufixo;
  }

  function linhaTabela(d) {
    return '<tr data-id="' + esc(d.id) + '" class="st-' + esc(d.status) + '">' +
      '<td><input type="text" data-campo="periodo" value="' + esc(d.periodo) + '" aria-label="Período" size="6"></td>' +
      '<td class="col-codigo"><input type="text" data-campo="codigo" value="' + esc(d.codigo) + '" aria-label="Código" size="7" class="mono">' +
        (d.natureza ? '<span class="nat" title="' + esc(NATUREZA_NOME[d.natureza] || d.natureza) + ' (marcação do SIGAA)">' + esc(d.natureza) + "</span>" : "") + "</td>" +
      '<td class="col-nome" title="' + esc(d.nome) + '">' + (esc(d.nome) || '<span class="sem-nome">—</span>') + '</td>' +
      '<td class="num"><input type="number" data-campo="ch" value="' + esc(d.ch === null ? "" : d.ch) + '" min="0" aria-label="Carga horária"></td>' +
      '<td class="num"><input type="text" data-campo="nota" value="' + esc(notaTexto(d.nota)) + '" aria-label="Nota" size="4" inputmode="decimal"></td>' +
      '<td><select data-campo="status" aria-label="Situação">' + opcoesStatus(d.status) + "</select></td>" +
      '<td><select data-campo="bloco" aria-label="Contar em">' + opcoesBloco(d.bloco) + '</select></td>' +
      '<td><input type="text" data-campo="equivale" value="' + esc(d.equivale) + '" aria-label="Equivale a" size="7" class="mono" placeholder="—"></td>' +
      '<td><button type="button" class="remover" data-acao="remover" aria-label="Remover ' + esc(d.codigo) + '" title="Remover">×</button></td>' +
      "</tr>";
  }

  function renderTabela() {
    var ordenadas = estado.disciplinas
      .map(function (d, i) { return { d: d, i: i }; })
      .sort(function (a, b) { return chavePeriodo(a.d.periodo) - chavePeriodo(b.d.periodo) || a.i - b.i; });
    document.querySelector("#tabela tbody").innerHTML = ordenadas.map(function (x) { return linhaTabela(x.d); }).join("");
    aplicarFiltro();
  }

  function atualizarDestinos(res, proj) {
    var porId = {};
    estado.disciplinas.forEach(function (d) { porId[d.id] = d; });
    var linhas = document.querySelectorAll("#tabela tbody tr");
    for (var i = 0; i < linhas.length; i++) {
      var d = porId[linhas[i].getAttribute("data-id")];
      if (!d) continue;
      var texto = descricaoDestino(d, res, proj);
      var sel = linhas[i].querySelector('select[data-campo="bloco"]');
      sel.options[0].textContent = "Auto: " + texto;
      sel.title = d.bloco === "auto" ? "Automático: " + texto : "";
      linhas[i].className = "st-" + d.status + (/não conta|excedente/.test(texto) ? " nao-conta" : "");
    }
    var fora = estado.disciplinas.filter(function (d) { return NAO_CONCLUIU[d.status]; }).length;
    var total = estado.disciplinas.length - (mostrarNaoConcluidas ? 0 : fora);
    var botaoFora = $("ver-nao-concluidas");
    botaoFora.hidden = !fora;
    botaoFora.textContent = mostrarNaoConcluidas ? "Esconder reprovadas e trancadas" : "Mostrar " + fora + " reprovada" + (fora > 1 ? "s" : "") + " ou trancada" + (fora > 1 ? "s" : "");
    var contando = estado.disciplinas.filter(function (d) { return CONTA[d.status] && res.destinos[d.id] && ["repetida", "excedente", "ignorar"].indexOf(res.destinos[d.id]) < 0; }).length;
    $("resumo-tabela").textContent = total + " componente" + (total === 1 ? "" : "s") + " · " + contando + " contando para a integralização" +
      (estado.leitura && estado.leitura.origem ? " · lido de " + estado.leitura.origem : "");
  }

  /* Reprovadas e trancadas ficam fora do quadro (continuam valendo para o CR e para as sugestões).
     A linha só some ao redesenhar, para não desaparecer enquanto a pessoa muda a situação. */
  var NAO_CONCLUIU = { reprovado: true, trancado: true };
  var mostrarNaoConcluidas = false;

  function aplicarFiltro() {
    var termo = $("filtro").value.trim().toLowerCase();
    var porId = {};
    estado.disciplinas.forEach(function (d) { porId[d.id] = d; });
    var linhas = document.querySelectorAll("#tabela tbody tr");
    for (var i = 0; i < linhas.length; i++) {
      var d = porId[linhas[i].getAttribute("data-id")];
      var alvo = d ? (d.codigo + " " + d.nome + " " + d.periodo + " " + d.equivale).toLowerCase() : "";
      linhas[i].hidden = (!!termo && alvo.indexOf(termo) < 0) || (!mostrarNaoConcluidas && !!d && !!NAO_CONCLUIU[d.status]);
    }
  }

  /* ---------- matriz curricular (configuração) ---------- */

  function renderConfig() {
    $("cfg-matriz").value = estado.configPersonalizada ? "" : estado.matrizId;
    var html = "";
    estado.config.blocos.forEach(function (b, i) {
      html += '<fieldset class="config-bloco" data-indice="' + i + '"><legend>' + esc(b.nome) + "</legend>" +
        '<div class="grade-config">' +
          '<label><span class="rotulo">Nome</span><input type="text" data-cfg="nome" value="' + esc(b.nome) + '"></label>' +
          '<label><span class="rotulo">Carga horária exigida (h)</span><input type="number" min="0" data-cfg="ch" value="' + esc(b.ch) + '"></label>' +
        "</div>";
      if (b.descricao) html += '<p class="dica">' + esc(b.descricao) + "</p>";
      if (b.tipo === "lista") {
        html += '<label><span class="rotulo">Componentes (um por linha: CÓDIGO | Nome | CH)</span>' +
          '<textarea rows="7" data-cfg="componentes" spellcheck="false" class="mono">' +
          esc((b.componentes || []).map(function (c) { return c.codigo + " | " + c.nome + " | " + c.ch; }).join("\n")) + "</textarea></label>" +
          '<p class="dica">A carga horária exigida deste bloco é a soma das CH da lista.</p>';
      } else if (b.tipo === "regra") {
        html += '<div class="grade-config">' +
          '<label><span class="rotulo">Prefixos de código aceitos</span><textarea rows="2" data-cfg="prefixos" spellcheck="false" class="mono">' + esc((b.prefixos || []).join(", ")) + "</textarea></label>" +
          '<label><span class="rotulo">Códigos aceitos</span><textarea rows="2" data-cfg="codigos" spellcheck="false" class="mono">' + esc((b.codigos || []).join(", ")) + "</textarea></label>" +
          "</div>" +
          '<label><span class="rotulo">Códigos que não contam aqui</span><input type="text" data-cfg="excluir" class="mono" value="' + esc((b.excluir || []).join(", ")) + '"></label>';
      }
      html += "</fieldset>";
    });
    $("config-blocos").innerHTML = html;
  }

  function mudarConfig(evento) {
    var alvo = evento.target;
    var campo = alvo.getAttribute("data-cfg");
    if (!campo) return;
    var fs = alvo.closest(".config-bloco");
    var b = estado.config.blocos[Number(fs.getAttribute("data-indice"))];
    if (campo === "nome") b.nome = alvo.value.trim() || b.nome;
    else if (campo === "ch") b.ch = Math.max(0, Number(alvo.value) || 0);
    else if (campo === "prefixos" || campo === "codigos" || campo === "excluir") b[campo] = Calculo.listaDeTexto(alvo.value);
    else if (campo === "componentes") {
      b.componentes = alvo.value.split("\n").map(function (linha) {
        var partes = linha.split("|").map(function (s) { return s.trim(); });
        var cod = Calculo.normCodigo(partes[0]);
        if (!cod) return null;
        return { codigo: cod, nome: partes[1] || cod, ch: Number(partes[2]) || chComp() };
      }).filter(Boolean);
      b.ch = b.componentes.reduce(function (s, c) { return s + c.ch; }, 0);
      var campoCH = fs.querySelector('[data-cfg="ch"]');
      if (campoCH) campoCH.value = b.ch;
    }
    estado.configPersonalizada = true;
    if (campo === "nome") fs.querySelector("legend").textContent = b.nome;
    salvar();
    renderTabela();
    atualizar();
  }

  /* ---------- percurso ---------- */

  function renderPercurso() {
    var p = estado.percurso;
    var radios = document.querySelectorAll('input[name="percurso"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === p.tipo;
    $("campos-ac").hidden = p.tipo !== "ac";
    $("ac-area").innerHTML = '<option value="">Escolha a área…</option>' + window.AREAS_CONCENTRACAO.map(function (a) {
      return '<option value="' + a.id + '"' + (a.id === p.area ? " selected" : "") + ">" + esc(a.nome) + "</option>";
    }).join("");
    $("ac-prefixos").value = p.prefixos || "";
    $("ac-codigos").value = p.codigos || "";
    $("ac-obrigatorias").value = p.obrigatorias || "";
    $("ac-ch").value = p.ch || "";
    $("horas-ac").value = estado.horas.ac || 0;
    $("horas-ext").value = estado.horas.ext || 0;
    var ext = blocoPorId("ext");
    $("campo-ext").hidden = !(ext && Number(ext.ch) > 0);
    $("incluir-cursando").checked = !!estado.incluirCursando;
  }

  /* ---------- ciclo principal ---------- */

  function atualizar() {
    var temDados = estado.disciplinas.length > 0;
    $("resultado").hidden = !temDados;
    $("painel-disciplinas").hidden = !temDados;
    $("campo-ext").hidden = !(blocoPorId("ext") && Number(blocoPorId("ext").ch) > 0);
    if (!temDados) return;
    var res = Calculo.calcular(estado.disciplinas, estado.config, opcoesCalculo(false));
    var proj = Calculo.calcular(estado.disciplinas, estado.config, opcoesCalculo(true));
    renderTotal(res, proj);
    renderBlocos(res, proj);
    renderObrigatorias(res);
    renderAC();
    renderAlertas(res, proj);
    renderSigaa(res);
    renderSugestoes();
    atualizarDestinos(res, proj);
  }

  function renderTudo() {
    if (!$("novo-ch").dataset.mexido) $("novo-ch").value = chComp();
    renderPercurso();
    renderConfig();
    renderTabela();
    atualizar();
  }

  /* ---------- eventos ---------- */

  function ligarEventos() {
    $("arquivo").addEventListener("change", function (e) {
      processarArquivo(e.target.files[0]);
      e.target.value = "";
    });

    var zona = $("soltar");
    ["dragenter", "dragover"].forEach(function (tipo) {
      zona.addEventListener(tipo, function (e) { e.preventDefault(); zona.classList.add("ativa"); });
    });
    ["dragleave", "drop"].forEach(function (tipo) {
      zona.addEventListener(tipo, function (e) { e.preventDefault(); zona.classList.remove("ativa"); });
    });
    zona.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      processarArquivo(f);
    });
    // Evita que soltar o arquivo fora da área abra o PDF no lugar do site.
    window.addEventListener("dragover", function (e) { e.preventDefault(); });
    window.addEventListener("drop", function (e) { e.preventDefault(); });

    $("botao-colar").addEventListener("click", function () {
      var area = $("area-colar");
      area.hidden = !area.hidden;
      if (!area.hidden) $("texto-colado").focus();
    });
    $("botao-ler-texto").addEventListener("click", function () {
      var texto = $("texto-colado").value;
      if (!texto.trim()) { mensagem("Cole o texto do histórico antes.", "erro"); return; }
      aplicarLeitura(Parser.analisar(texto), "texto colado");
    });
    $("botao-exemplo").addEventListener("click", function () {
      aplicarLeitura(Parser.analisar(window.HISTORICO_EXEMPLO), "histórico de exemplo (fictício)");
    });

    // Sugestões (o painel é redesenhado a cada mudança; os eventos ficam no contêiner)
    $("painel-sugestoes").addEventListener("change", function (e) {
      if (e.target.id !== "sug-por-semestre") return;
      estado.sugestao.porSemestre = Number(e.target.value) || 5;
      salvar(); atualizar();
      $("sug-por-semestre").focus();
    });
    $("painel-sugestoes").addEventListener("click", function (e) {
      var botao = e.target.closest("button");
      if (!botao) return;
      if (botao.id === "sug-restaurar") {
        estado.sugestao.recusadas = [];
        salvar(); atualizar();
        $("sug-por-semestre").focus();
        return;
      }
      if (!botao.dataset.trocar) return;
      var indice = Array.prototype.indexOf.call(this.querySelectorAll("[data-trocar]"), botao);
      estado.sugestao.recusadas.push(botao.dataset.trocar);
      salvar(); atualizar();
      var botoes = this.querySelectorAll("[data-trocar]");
      (botoes[Math.min(indice, botoes.length - 1)] || $("sug-por-semestre")).focus();
    });

    // Percurso
    var radios = document.querySelectorAll('input[name="percurso"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].addEventListener("change", function (e) {
        estado.percurso.tipo = e.target.value;
        $("campos-ac").hidden = estado.percurso.tipo !== "ac";
        salvar(); atualizar();
      });
    }
    $("ac-area").addEventListener("change", function (e) {
      var area = window.AREAS_CONCENTRACAO.filter(function (a) { return a.id === e.target.value; })[0];
      estado.percurso.area = e.target.value;
      if (area) {
        estado.percurso.prefixos = area.prefixos.join(", ");
        estado.percurso.codigos = area.codigos.join(", ");
        $("ac-prefixos").value = estado.percurso.prefixos;
        $("ac-codigos").value = estado.percurso.codigos;
      }
      salvar(); atualizar();
    });
    [["ac-prefixos", "prefixos"], ["ac-codigos", "codigos"], ["ac-obrigatorias", "obrigatorias"], ["ac-ch", "ch"]].forEach(function (par) {
      $(par[0]).addEventListener("change", function (e) {
        estado.percurso[par[1]] = par[1] === "ch" ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
        salvar(); atualizar();
      });
    });
    [["horas-ac", "ac"], ["horas-ext", "ext"]].forEach(function (par) {
      $(par[0]).addEventListener("input", function (e) {
        estado.horas[par[1]] = Math.max(0, Number(e.target.value) || 0);
        salvar(); atualizar();
      });
    });
    $("incluir-cursando").addEventListener("change", function (e) {
      estado.incluirCursando = e.target.checked;
      salvar(); atualizar();
    });

    // Tabela
    var corpo = document.querySelector("#tabela tbody");
    corpo.addEventListener("change", function (e) {
      var alvo = e.target;
      var campo = alvo.getAttribute("data-campo");
      if (!campo) return;
      var id = alvo.closest("tr").getAttribute("data-id");
      var d = estado.disciplinas.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      if (campo === "ch") d.ch = alvo.value === "" ? null : Math.max(0, Number(alvo.value) || 0);
      else if (campo === "nota") { d.nota = lerNota(alvo.value); alvo.value = notaTexto(d.nota); }
      else if (campo === "codigo" || campo === "equivale") { d[campo] = Calculo.normCodigo(alvo.value); alvo.value = d[campo]; }
      else d[campo] = alvo.value;
      salvar(); atualizar();
    });
    corpo.addEventListener("click", function (e) {
      var botao = e.target.closest("[data-acao='remover']");
      if (!botao) return;
      var id = botao.closest("tr").getAttribute("data-id");
      estado.disciplinas = estado.disciplinas.filter(function (x) { return x.id !== id; });
      salvar(); renderTabela(); atualizar();
    });
    $("filtro").addEventListener("input", aplicarFiltro);
    $("ver-nao-concluidas").addEventListener("click", function () {
      mostrarNaoConcluidas = !mostrarNaoConcluidas;
      aplicarFiltro();
      atualizar();
    });

    $("novo-status").innerHTML = opcoesStatus("aprovado");
    $("botao-adicionar").addEventListener("click", function () {
      var codigo = Calculo.normCodigo($("novo-codigo").value);
      if (!codigo) { $("novo-codigo").focus(); return; }
      var conhecido = nomesConhecidos()[codigo];
      estado.disciplinas.push({
        id: novoId(),
        periodo: $("novo-periodo").value.trim(),
        codigo: codigo,
        nome: $("novo-nome").value.trim() || (conhecido ? conhecido.nome : ""),
        ch: Number($("novo-ch").value) || (conhecido ? conhecido.ch : chComp()),
        nota: lerNota($("novo-nota").value),
        situacao: "manual",
        status: $("novo-status").value,
        bloco: "auto",
        equivale: ""
      });
      $("novo-codigo").value = ""; $("novo-nome").value = ""; $("novo-nota").value = "";
      salvar(); renderTabela(); atualizar();
      $("novo-codigo").focus();
    });
    $("novo-ch").addEventListener("input", function (e) { e.target.dataset.mexido = "1"; });
    $("novo-codigo").addEventListener("keydown", function (e) { if (e.key === "Enter") $("botao-adicionar").click(); });

    // Matriz
    $("config-blocos").addEventListener("change", mudarConfig);
    $("cfg-matriz").addEventListener("change", function (e) {
      var id = e.target.value;
      if (!window.MATRIZES[id]) return;
      if (estado.configPersonalizada && !confirm("Trocar a matriz? Suas alterações na matriz atual serão perdidas.")) {
        e.target.value = "";
        return;
      }
      estado.matrizId = id;
      estado.config = clone(window.MATRIZES[id]);
      estado.configPersonalizada = false;
      salvar(); renderTudo();
    });
    $("botao-restaurar").addEventListener("click", function () {
      if (!confirm("Desfazer suas alterações e voltar à matriz escolhida?")) return;
      estado.config = clone(window.MATRIZES[estado.matrizId] || window.CURRICULO_PADRAO);
      estado.configPersonalizada = false;
      salvar(); renderTudo();
    });

    // Ações finais
    $("botao-imprimir").addEventListener("click", function () { window.print(); });
    $("botao-exportar").addEventListener("click", function () {
      var blob = new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "integralizacao-bict.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
    $("importar").addEventListener("change", function (e) {
      var f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      f.text().then(function (texto) {
        var dados = JSON.parse(texto);
        if (!dados || !Array.isArray(dados.disciplinas)) throw new Error("arquivo sem a lista de componentes");
        var base = novoEstado();
        Object.keys(base).forEach(function (k) { if (dados[k] === undefined) dados[k] = base[k]; });
        dados.disciplinas.forEach(function (d) { if (!d.id) d.id = novoId(); if (!d.bloco) d.bloco = "auto"; });
        estado = dados;
        salvar(); renderTudo();
        mensagem("Dados importados de " + f.name + ".", "ok");
      }).catch(function (err) {
        mensagem("Não consegui importar: " + err.message, "erro");
      });
    });
    $("botao-limpar").addEventListener("click", function () {
      if (!confirm("Apagar o histórico, as horas informadas e os ajustes salvos neste navegador?")) return;
      try { localStorage.removeItem(CHAVE); } catch (err) { /* ignora */ }
      estado = novoEstado();
      $("texto-colado").value = "";
      mensagem("Tudo apagado.", "ok");
      renderTudo();
    });
  }

  ligarEventos();
  renderTudo();
  if (avisoAtualizacao) {
    mensagem(avisoAtualizacao, "aviso");
  } else if (estado.disciplinas.length) {
    mensagem("Dados recuperados deste navegador" + (estado.leitura && estado.leitura.origem ? " (" + estado.leitura.origem + ")" : "") + ".", "ok");
  }
  // Pré-carrega o leitor de PDF em segundo plano para a leitura ser mais rápida.
  if ("requestIdleCallback" in window) requestIdleCallback(function () { Parser.carregarPdfJs().catch(function () {}); });
})();
