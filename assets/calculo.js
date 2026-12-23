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

  /* Chave para saber se dois nomes são o mesmo componente: ignora ligações (de, da, e, em...), trata
     1/2/3 como I/II/III e considera "X I" igual a "X" (o nome muda entre o quadro de 2010 e o SIGAA). */
  var LIGACOES = { a: 1, o: 1, e: 1, as: 1, os: 1, de: 1, da: 1, do: 1, das: 1, dos: 1, em: 1, na: 1, no: 1, nas: 1, nos: 1, ao: 1, aos: 1 };
  var ROMANOS = { "1": "i", "2": "ii", "3": "iii", "4": "iv", "5": "v" };
  function chaveNome(s) {
    var p = normNome(s, false).split(" ").filter(Boolean);
    var ultimo = p.pop() || "";
    ultimo = ROMANOS[ultimo] || ultimo;
    p = p.filter(function (x) { return !LIGACOES[x]; });
    if (ultimo && !(ultimo === "i" && p.length)) p.push(ultimo);
    return p.join(" ");
  }

  /* Códigos novos do SIGAA: "G" + unidade + 4 dígitos (GHAC0007, GMUS0054). */
  function semPrefixoNovo(codigo) {
    return /^G[A-Z]{3}\d{3,4}$/.test(codigo) ? codigo.slice(1) : codigo;
  }

  function aceita(bloco, codigo, extra, nome) {
    if (bloco.tipo === "livre") return true;
    if (bloco.tipo === "lista") {
      var alvoNome = nome ? chaveNome(nome) : "";
      return (bloco.componentes || []).some(function (c) {
        return normCodigo(c.codigo) === codigo || (alvoNome && chaveNome(c.nome) === alvoNome);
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
        var nomeObrig = chaveNome(c.nome);
        disciplinas.forEach(function (d) {
          if (d.bloco === "ignorar") return;
          var mesmoCodigo = normCodigo(d.equivale || d.codigo) === cod;
          var mesmoNome = !d.equivale && d.nome && chaveNome(d.nome) === nomeObrig;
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

  /* Semestre seguinte ao último do histórico (nunca antes da próxima matrícula do calendário). */
  function proximoSemestre(disciplinas, hoje) {
    var ultimo = 0;
    disciplinas.forEach(function (d) {
      var c = chavePeriodo(d.periodo);
      if (c !== 99999 && c > ultimo) ultimo = c;
    });
    var ano = Math.floor(ultimo / 10), sem = ultimo % 10;
    var seguinte = !ultimo ? 0 : sem >= 2 ? (ano + 1) * 10 + 1 : ano * 10 + 2;
    // Matrícula aproximada: jan–mar -> .1; abr–set -> .2; out–dez -> .1 do ano seguinte.
    var mes = hoje.getMonth() + 1, a = hoje.getFullYear();
    var atual = mes <= 3 ? a * 10 + 1 : mes <= 9 ? a * 10 + 2 : (a + 1) * 10 + 1;
    return Math.max(seguinte, atual);
  }

  /*
   * Sugere o que cursar para completar a matriz, contando como cumprido o que está em curso.
   * Ordem: obrigatórios pendentes -> Grande Área -> Culturas -> demais optativas/livres. Em cada bloco de
   * optativas vêm primeiro as obrigatórias da AC, depois componentes em que a pessoa já se matriculou e não
   * concluiu, e depois as listas da matriz. Quando a lista acaba, fica uma vaga "à sua escolha".
   * Nunca sugere o que já foi cumprido ou está em curso, comparando o código, a equivalência e o nome.
   *
   * pref = { nomes: {codigo: nome}, porSemestre: n, recusadas: [codigos], acObrigatorias: texto, hoje: Date,
   *          emDuvida: [codigos do histórico que não foi possível interpretar],
   *          pendentesSigaa: [codigos que o histórico lista como obrigatórios pendentes] }
   * Devolve { semestres: [{ periodo, ch, itens: [{codigo, nome, ch, bloco, motivo, tentativa}] }], total, manual }
   */
  function sugerir(disciplinas, config, opcoes, pref) {
    var ac = opcoes.ac || null;
    var res = calcular(disciplinas, config, { incluirMatriculadas: true, horasManuais: opcoes.horasManuais, ac: ac });
    var chPadrao = Number(config.chComponente) || 60;
    var porSemestre = Math.max(1, Number(pref.porSemestre) || 5);
    var nomes = pref.nomes || {};
    var usados = {}, nomesUsados = {}, tentativas = {};
    listaDeTexto(pref.recusadas || []).concat(listaDeTexto(pref.emDuvida || [])).forEach(function (c) { usados[c] = true; });
    function marcarNome(nome) { if (nome) nomesUsados[chaveNome(nome)] = true; }
    function nomeUsado(nome) { return !!nome && !!nomesUsados[chaveNome(nome)]; }

    disciplinas.forEach(function (d) {
      var cod = normCodigo(d.equivale || d.codigo);
      var original = normCodigo(d.codigo);
      if (CONTAM[d.status] || d.status === "matriculado" || d.status === "desconhecido") {
        // "A revisar" também fica de fora: a pessoa pode já ter passado.
        usados[cod] = usados[original] = true;
        [d.nome, nomes[cod], nomes[original]].forEach(marcarNome);
      } else if (d.status === "reprovado" || d.status === "trancado") {
        if (!tentativas[cod] || chavePeriodo(d.periodo) >= chavePeriodo(tentativas[cod].periodo)) tentativas[cod] = d;
      }
    });

    var fila = [];
    function incluir(codigo, nome, ch, bloco, motivo) {
      if (codigo) usados[codigo] = true;
      if (codigo) marcarNome(nome);
      fila.push({ codigo: codigo, nome: nome, ch: ch, bloco: bloco.id, motivo: motivo, tentativa: codigo ? tentativas[codigo] || null : null });
    }

    // Obrigatórios: só até completar o bloco. Se uma foi feita com outro código (marcada OB/EB pelo SIGAA),
    // as horas já estão lá; na dúvida, valem primeiro as que o próprio histórico lista como pendentes.
    var pendentesSigaa = listaDeTexto(pref.pendentesSigaa || []);
    config.blocos.filter(function (b) { return b.tipo === "lista"; }).forEach(function (b) {
      var faltaObrig = res.blocos[b.id].exigido - res.blocos[b.id].contado;
      var pendentes = res.obrigatorias.filter(function (o) { return o.bloco === b.id && !o.cumpridaPor && !o.emCurso; });
      function listada(o) { return pendentesSigaa.indexOf(normCodigo(o.componente.codigo)) >= 0 ? 0 : 1; }
      var escolhidas = pendentes.map(function (o, i) { return { o: o, i: i }; })
        .sort(function (x, y) { return listada(x.o) - listada(y.o) || x.i - y.i; })
        .filter(function (x) {
          if (faltaObrig <= 0) return false;
          faltaObrig -= Number(x.o.componente.ch) || chPadrao;
          return true;
        })
        .sort(function (x, y) { return x.i - y.i; });
      escolhidas.forEach(function (x) {
        var c = x.o.componente;
        incluir(normCodigo(c.codigo), c.nome, Number(c.ch) || chPadrao, b, "obrigatorio");
      });
    });
    var ordemTentativas = Object.keys(tentativas).sort(function (x, y) { return chavePeriodo(tentativas[x].periodo) - chavePeriodo(tentativas[y].periodo); });
    /* Tenta incluir um candidato; devolve a carga horária dele, ou 0 se já foi feito, recusado ou sugerido. */
    function tentar(codigo, bloco, motivo) {
      if (!codigo || usados[codigo]) return 0;
      var t = tentativas[codigo];
      if (nomeUsado(nomes[codigo]) || (t && nomeUsado(t.nome))) return 0;
      var ch = (t && Number(t.ch)) || chPadrao;
      incluir(codigo, nomes[codigo] || (t && t.nome) || "", ch, bloco, motivo);
      return ch;
    }

    var sobra = 0;
    var regras = config.blocos.filter(function (b) { return b.tipo === "regra"; })
      .sort(function (a, b) { return (a.id === "ct" ? 0 : 1) - (b.id === "ct" ? 0 : 1); });
    regras.forEach(function (b) {
      var r = res.blocos[b.id];
      var falta = r.exigido - r.contado;
      if (falta <= 0) return;
      var extra = b.id === "ct" && ac ? { codigos: listaDeTexto(ac.codigos), prefixos: listaDeTexto(ac.prefixos) } : null;
      var candidatos = [];
      if (extra) listaDeTexto(pref.acObrigatorias).forEach(function (c) { candidatos.push({ codigo: c, motivo: "ac" }); });
      ordemTentativas.forEach(function (c) {
        var t = tentativas[c];
        if (t.natureza !== "LV" && aceita(b, c, extra, t.nome)) candidatos.push({ codigo: c, motivo: "tentativa" });
      });
      if (extra) extra.codigos.forEach(function (c) { candidatos.push({ codigo: c, motivo: "lista" }); });
      (b.codigos || []).forEach(function (c) { candidatos.push({ codigo: normCodigo(c), motivo: "lista" }); });
      candidatos.forEach(function (c) {
        if (falta > 0) falta -= tentar(c.codigo, b, c.motivo);
      });
      while (falta > 0) { incluir("", "", chPadrao, b, "escolha"); falta -= chPadrao; }
      sobra += -falta;
    });

    // O que passar da carga dos blocos acima conta como livre.
    config.blocos.filter(function (b) { return b.tipo === "livre"; }).forEach(function (b) {
      var r = res.blocos[b.id];
      var falta = r.exigido - r.contado - sobra;
      // Qualquer componente vale aqui: aproveita os que a pessoa trancou ou em que não passou.
      ordemTentativas.forEach(function (c) { if (falta > 0) falta -= tentar(c, b, "tentativa"); });
      while (falta > 0) { incluir("", "", chPadrao, b, "escolha"); falta -= chPadrao; }
    });

    // Distribui nos semestres sem juntar partes da mesma sequência (ex.: "I" e "II").
    var semestres = [], periodo = proximoSemestre(disciplinas, pref.hoje || new Date());
    var totalItens = fila.length;
    while (fila.length) {
      var sem = { periodo: Math.floor(periodo / 10) + "." + (periodo % 10), ch: 0, itens: [] }, bases = {};
      for (var i = 0; i < fila.length && sem.itens.length < porSemestre;) {
        var base = fila[i].nome ? normNome(fila[i].nome, true) : "";
        if (base && bases[base]) { i++; continue; }
        if (base) bases[base] = true;
        sem.ch += fila[i].ch;
        sem.itens.push(fila.splice(i, 1)[0]);
      }
      semestres.push(sem);
      periodo = periodo % 10 === 1 ? periodo + 1 : periodo + 9;
    }

    var manual = config.blocos.filter(function (b) { return b.tipo === "manual"; })
      .reduce(function (t, b) { return t + Math.max(0, res.blocos[b.id].exigido - res.blocos[b.id].contado); }, 0);
    return { semestres: semestres, total: totalItens, manual: manual };
  }

  return { calcular: calcular, sugerir: sugerir, coeficiente: coeficiente, progressoAC: progressoAC, normCodigo: normCodigo, listaDeTexto: listaDeTexto, aceita: aceita, normNome: normNome };
})();
