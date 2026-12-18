/*
 * Cálculo da integralização: distribui cada componente aprovado/dispensado entre os blocos
 * da matriz curricular e soma o que foi cumprido em cada um.
 *
 * Regras:
 *  - Um mesmo código só conta uma vez (a primeira aprovação).
 *  - "Equivale a" faz o componente ser tratado como outro código (equivalências do colegiado).
 *  - "Contar em" força o bloco; em "Automático" o componente vai para o primeiro bloco que o
 *    aceita e ainda tem carga horária a cumprir: Obrigatórios → Culturas → Optativas C&T → Livre.
 *  - A natureza marcada pelo SIGAA vale: LV (livre) só conta em Livre/demais optativas; EC conta como
 *    Atividade Complementar; OB/EB contam como obrigatório.
 *  - Componentes com código novo do SIGAA (ex.: GHAC0007) são reconhecidos pelo prefixo sem o "G"
 *    (GMUS0054 -> MUS) e pelo nome, comparado às listas do Quadro Curricular.
 *  - O que exceder a carga horária de um bloco é aproveitado como Livre Escolha;
 *    o que exceder a Livre Escolha fica como "excedente" (não conta para a integralização).
 */
window.Calculo = (function () {
  "use strict";

  var CONTAM = { aprovado: true, dispensado: true };

  function normCodigo(s) {
    return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function listaDeTexto(s) {
    if (Array.isArray(s)) return s.map(normCodigo).filter(Boolean);
    return String(s || "").split(/[\s,;]+/).map(normCodigo).filter(Boolean);
  }

  /* Nome comparável: sem acentos/pontuação, minúsculo, sem "s" final das palavras
     (Estudo/Estudos) e, se pedido, sem o numeral romano final (Ação Artística II -> ação artística). */
  function normNome(s, semNumeral) {
    var t = String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
    if (semNumeral) t = t.replace(/\s+(i{1,3}|iv|v|vi{0,3}|\d)$/, "");
    return t.split(" ").map(function (p) { return p.length > 3 ? p.replace(/s$/, "") : p; }).join(" ");
  }

  /* Códigos novos do SIGAA: "G" + unidade + 4 dígitos (GHAC0007, GMUS0054). */
  function semPrefixoNovo(codigo) {
    return /^G[A-Z]{3}\d{3,4}$/.test(codigo) ? codigo.slice(1) : codigo;
  }

  function aceita(bloco, codigo, extra, nome) {
    if (bloco.tipo === "livre") return true;
    if (bloco.tipo === "lista") {
      var alvoNome = nome ? normNome(nome, false) : "";
      return (bloco.componentes || []).some(function (c) {
        return normCodigo(c.codigo) === codigo || (alvoNome && normNome(c.nome, false) === alvoNome);
      });
    }
    if (bloco.tipo === "regra") {
      if ((bloco.excluir || []).map(normCodigo).indexOf(codigo) >= 0) return false;
      var codigos = (bloco.codigos || []).map(normCodigo);
      var prefixos = (bloco.prefixos || []).map(normCodigo);
      if (extra) { codigos = codigos.concat(extra.codigos); prefixos = prefixos.concat(extra.prefixos); }
      if (codigos.indexOf(codigo) >= 0) return true;
      var base = semPrefixoNovo(codigo);
      if (prefixos.some(function (p) { return p && (codigo.indexOf(p) === 0 || base.indexOf(p) === 0); })) return true;
      if (nome && bloco.nomes && bloco.nomes.length) {
        var n = normNome(nome, true);
        return bloco.nomes.some(function (x) { return normNome(x, true) === n; });
      }
    }
    return false;
  }

  function chavePeriodo(p) {
    var m = String(p || "").match(/(\d{4})\D*(\d)?/);
    return m ? parseInt(m[1], 10) * 10 + parseInt(m[2] || "0", 10) : 99999;
  }

  /*
   * opcoes = {
   *   incluirMatriculadas: bool,        // projeção: conta também o que está em curso
   *   horasManuais: { ac: n, ext: n },  // horas informadas para blocos "manual"
   *   ac: null | { codigos:[], prefixos:[] } // Área de Concentração: aceita no bloco C&T
   * }
   */
  function calcular(disciplinas, config, opcoes) {
    opcoes = opcoes || {};
    var blocos = config.blocos;
    var porId = {};
    var res = { blocos: {}, destinos: {}, total: 0, exigido: 0, excedente: 0, sobraParaLivre: 0 };

    blocos.forEach(function (b) {
      porId[b.id] = b;
      res.blocos[b.id] = { id: b.id, exigido: Number(b.ch) || 0, soma: 0, contado: 0, itens: [], emCurso: 0 };
    });

    var extraAC = opcoes.ac ? { codigos: listaDeTexto(opcoes.ac.codigos), prefixos: listaDeTexto(opcoes.ac.prefixos) } : null;
    var idCT = "ct";

    var candidatas = disciplinas
      .map(function (d, i) { return { d: d, i: i }; })
      .filter(function (x) {
        var st = x.d.status;
        return CONTAM[st] || (opcoes.incluirMatriculadas && st === "matriculado");
      })
      .sort(function (a, b) {
        var pa = chavePeriodo(a.d.periodo), pb = chavePeriodo(b.d.periodo);
        if (pa !== pb) return pa - pb;
        // aprovadas antes das que estão em curso
        return (CONTAM[a.d.status] ? 0 : 1) - (CONTAM[b.d.status] ? 0 : 1) || a.i - b.i;
      });

    var vistos = {};
    var alocaveis = blocos.filter(function (b) { return b.tipo === "lista" || b.tipo === "regra" || b.tipo === "livre"; });
    var livre = blocos.filter(function (b) { return b.tipo === "livre"; })[0];

    candidatas.forEach(function (x) {
      var d = x.d;
      if (d.bloco === "ignorar") { res.destinos[d.id] = "ignorar"; return; }
      var codigo = normCodigo(d.equivale || d.codigo);
      var ch = Number(d.ch) || 0;
      var forcado = d.bloco && d.bloco !== "auto" && porId[d.bloco];

      if (!forcado && codigo && vistos[codigo]) { res.destinos[d.id] = "repetida"; return; }
      if (codigo) vistos[codigo] = true;

      var destino = null;
      var natureza = d.natureza || "";
      if (forcado) {
        destino = d.bloco;
      } else if (natureza === "EC" && porId.ac) {
        destino = "ac";
      } else {
        var aceitam = alocaveis.filter(function (b) {
          if (natureza === "LV") return b.tipo === "livre";
          if ((natureza === "OB" || natureza === "EB") && b.tipo === "lista") return true;
          return aceita(b, codigo, b.id === idCT ? extraAC : null, d.nome);
        });
        for (var k = 0; k < aceitam.length; k++) {
          var r = res.blocos[aceitam[k].id];
          if (r.soma < r.exigido) { destino = aceitam[k].id; break; }
        }
        if (!destino) destino = livre ? livre.id : (aceitam[0] ? aceitam[0].id : null);
      }
      if (!destino) { res.destinos[d.id] = "excedente"; return; }

      var rb = res.blocos[destino];
      rb.soma += ch;
      rb.itens.push(d);
      if (!CONTAM[d.status]) rb.emCurso += ch;
      res.destinos[d.id] = destino;
    });

    // Horas informadas manualmente (Atividades Complementares, Extensão).
    blocos.forEach(function (b) {
      if (b.tipo === "manual") {
        res.blocos[b.id].soma += Number((opcoes.horasManuais || {})[b.id]) || 0;
      }
    });

    // Fecha cada bloco e manda as sobras para a Livre Escolha.
    var sobra = 0;
    blocos.forEach(function (b) {
      var r = res.blocos[b.id];
      if (b.tipo === "livre") return;
      r.contado = Math.min(r.soma, r.exigido);
      if (b.tipo !== "manual") sobra += Math.max(0, r.soma - r.exigido);
    });
    if (livre) {
      var rl = res.blocos[livre.id];
      rl.recebido = sobra;
      rl.contado = Math.min(rl.soma + sobra, rl.exigido);
      res.excedente = Math.max(0, rl.soma + sobra - rl.exigido);
    } else {
      res.excedente = sobra;
    }
    res.sobraParaLivre = sobra;

    blocos.forEach(function (b) {
      res.total += res.blocos[b.id].contado;
      res.exigido += res.blocos[b.id].exigido;
    });
    res.pendente = Math.max(0, res.exigido - res.total);

    // Obrigatórios: situação de cada componente da lista.
    var obrig = blocos.filter(function (b) { return b.tipo === "lista"; });
    res.obrigatorias = [];
    obrig.forEach(function (b) {
      (b.componentes || []).forEach(function (c) {
        var cod = normCodigo(c.codigo);
        var cumpridaPor = null, emCurso = null;
        var nomeObrig = normNome(c.nome, false);
        disciplinas.forEach(function (d) {
          if (d.bloco === "ignorar") return;
          var mesmoCodigo = normCodigo(d.equivale || d.codigo) === cod;
          var mesmoNome = !d.equivale && d.nome && normNome(d.nome, false) === nomeObrig;
          if (!mesmoCodigo && !mesmoNome) return;
          if (CONTAM[d.status] && !cumpridaPor) cumpridaPor = d;
          if (d.status === "matriculado" && !emCurso) emCurso = d;
        });
        res.obrigatorias.push({ componente: c, bloco: b.id, cumpridaPor: cumpridaPor, emCurso: cumpridaPor ? null : emCurso });
      });
    });

    return res;
  }

  /* Coeficiente de rendimento estimado: média das notas ponderada pela carga horária
     (aprovações e reprovações com nota; dispensas e trancamentos ficam de fora). */
  function coeficiente(disciplinas) {
    var soma = 0, peso = 0;
    disciplinas.forEach(function (d) {
      if ((d.status === "aprovado" || d.status === "reprovado") && d.nota !== null && d.nota !== "" && !isNaN(d.nota) && Number(d.ch) > 0) {
        soma += Number(d.nota) * Number(d.ch);
        peso += Number(d.ch);
      }
    });
    return peso ? soma / peso : null;
  }

  /* Horas cursadas que casam com os códigos/prefixos da Área de Concentração. */
  function progressoAC(disciplinas, ac) {
    var codigos = listaDeTexto(ac.codigos), prefixos = listaDeTexto(ac.prefixos);
    var obrigatorias = listaDeTexto(ac.obrigatorias);
    var vistos = {}, horas = 0, emCurso = 0;
    var cumpridas = {};
    disciplinas.forEach(function (d) {
      if (d.bloco === "ignorar") return;
      var cod = normCodigo(d.equivale || d.codigo);
      var casa = codigos.indexOf(cod) >= 0 || obrigatorias.indexOf(cod) >= 0 ||
        prefixos.some(function (p) { return cod.indexOf(p) === 0; });
      if (!casa || vistos[cod + d.status]) return;
      vistos[cod + d.status] = true;
      if (CONTAM[d.status]) { horas += Number(d.ch) || 0; cumpridas[cod] = true; }
      else if (d.status === "matriculado") emCurso += Number(d.ch) || 0;
    });
    return {
      horas: horas,
      emCurso: emCurso,
      obrigatoriasPendentes: obrigatorias.filter(function (c) { return !cumpridas[c]; })
    };
  }

  return { calcular: calcular, coeficiente: coeficiente, progressoAC: progressoAC, normCodigo: normCodigo, listaDeTexto: listaDeTexto, aceita: aceita, normNome: normNome };
})();
