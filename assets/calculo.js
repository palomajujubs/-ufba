/*
 * Cálculo da integralização: distribui cada componente aprovado/dispensado entre os blocos
 * da matriz curricular e soma o que foi cumprido em cada um.
 *
 * Regras:
 *  - Um mesmo código só conta uma vez (a primeira aprovação).
 *  - "Equivale a" faz o componente ser tratado como outro código (equivalências do colegiado).
 *  - "Contar em" força o bloco; em "Automático" o componente vai para o primeiro bloco que o
 *    aceita e ainda tem carga horária a cumprir: Obrigatórios → Culturas → Optativas C&T → Livre.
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

  function aceita(bloco, codigo, extra) {
    if (bloco.tipo === "livre") return true;
    if (bloco.tipo === "lista") {
      return (bloco.componentes || []).some(function (c) { return normCodigo(c.codigo) === codigo; });
    }
    if (bloco.tipo === "regra") {
      if ((bloco.excluir || []).map(normCodigo).indexOf(codigo) >= 0) return false;
      var codigos = (bloco.codigos || []).map(normCodigo);
      var prefixos = (bloco.prefixos || []).map(normCodigo);
      if (extra) { codigos = codigos.concat(extra.codigos); prefixos = prefixos.concat(extra.prefixos); }
      if (codigos.indexOf(codigo) >= 0) return true;
      return prefixos.some(function (p) { return p && codigo.indexOf(p) === 0; });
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
      if (forcado) {
        destino = d.bloco;
      } else {
        var aceitam = alocaveis.filter(function (b) {
          return aceita(b, codigo, b.id === idCT ? extraAC : null);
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
        disciplinas.forEach(function (d) {
          if (normCodigo(d.equivale || d.codigo) !== cod || d.bloco === "ignorar") return;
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

  return { calcular: calcular, coeficiente: coeficiente, progressoAC: progressoAC, normCodigo: normCodigo, listaDeTexto: listaDeTexto, aceita: aceita };
})();
