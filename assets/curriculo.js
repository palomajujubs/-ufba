/*
 * Matrizes curriculares do Bacharelado Interdisciplinar em Ciência e Tecnologia (UFBA).
 *
 * 1) "atual": currículo G20251 (2025.2) do SIGAA, com componentes de 60h. Totais conferidos no quadro
 *    "Carga Horária Integralizados/Pendentes" de um histórico real:
 *      Obrigatórias 420h + Optativos 1.620h + Complementares 360h = 2.400h,
 *    com o grupo "Optativa da Grande Área" exigindo no mínimo 720h.
 *    Os 1.620h de optativos foram divididos assim: Cultura Humanística 120h + Cultura Artística 120h
 *    (2 componentes cada, como no PPC) + Grande Área 720h + demais optativos/livres 660h.
 *    A divisão das culturas não aparece no histórico: confira no SIGAA (Consultar Estrutura Curricular).
 *
 * 2) "ppc2010": Quadro Curricular do Colegiado do BI C&T/IHAC conforme o Projeto Pedagógico aprovado
 *    em maio/2010, com componentes de 68h: 476h + 136h + 136h + 816h + 476h + 360h = 2.400h.
 *
 * As listas de componentes HAC (códigos e nomes) vêm do Quadro Curricular de 2010. Os nomes servem para
 * reconhecer componentes que ganharam código novo no SIGAA (ex.: GHAC0007 = Ação e Mediação Cultural
 * através das Artes, antigo HACA49).
 *
 * Tudo pode ser ajustado na própria interface ("Ajustar matriz curricular").
 */
(function () {
  "use strict";

  var OBRIGATORIOS = [
    ["HACA01", "Estudos sobre a Contemporaneidade I", 1],
    ["LETE43", "Língua Portuguesa, Poder e Diversidade Cultural", 1],
    ["HACA02", "Elementos Acadêmicos e Profissionais em Ciência e Tecnologia", 1],
    ["HACA09", "Ciência e Tecnologia I", 1],
    ["HACA34", "Estudos sobre a Contemporaneidade II", 2],
    ["LETE45", "Leitura e Produção de Textos em Língua Portuguesa", 2],
    ["HACA38", "Ciência e Tecnologia II", 2]
  ];

  var HUMANISTICA = {
    prefixos: ["ADM", "COM", "DIR", "ECO", "EDC", "FCC", "FCH", "ICI", "IPS"],
    componentes: [
      ["HACA03", "Estudos das Humanidades"],
      ["HACA36", "Estudos das Culturas"],
      ["HACA35", "Estudos das Sociedades"],
      ["HACA51", "Estudos do Desenvolvimento"],
      ["HACA77", "Estudos das Subjetividades"],
      ["HACB15", "Marketing de Cidades"],
      ["HACA83", "Matemática, Natureza e Sociedade"],
      ["HACB16", "Ateliê do Empreendedor"],
      ["HACA43", "Tópicos Especiais em Humanidades I"],
      ["HACA52", "Tópicos Especiais em Humanidades II"],
      ["HACA42", "Temas Especiais em Cultura I"],
      ["", "Estudos dos Poderes"],
      ["", "Tópicos Especiais em Humanidades III"],
      ["", "Tópicos Especiais em Humanidades IV"]
    ]
  };

  var ARTISTICA = {
    prefixos: ["DAN", "EBA", "LET", "MUS", "TEA"],
    excluir: ["LETE43", "LETE45"],
    componentes: [
      ["HACA04", "Ação Artística"],
      ["HACA05", "Políticas Culturais"],
      ["HACA07", "Artes e Mundo Digital"],
      ["HACA49", "Ação e Mediação Cultural através das Artes"],
      ["HACA82", "Arte e Matemática"],
      ["HACA41", "Tecnologias Aplicadas às Artes"],
      ["HACB07", "Arqueologia das Artes e Tecnologias"],
      ["HACB10", "Linguagens e Ambientes de Programação em Artes"],
      ["HACB11", "Artes e Eletrônica"],
      ["HACB13", "Tópicos Especiais em Artes e Tecnologias Contemporâneas"],
      ["HACB14", "Sistemas Digitais em Artes"],
      ["HACA79", "Tópicos Especiais em Artes I"],
      ["HACA80", "Tópicos Especiais em Artes II"]
    ]
  };

  var GRANDE_AREA = {
    prefixos: ["ARQ", "BIO", "ENF", "ENG", "FAR", "FIS", "FOF", "GEO", "ICS", "ISC", "MAT", "MED", "MEV", "NUT", "QUI"],
    componentes: [
      ["HACA39", "Ciência e Tecnologia III"],
      ["HACA46", "Tópicos Especiais em Ciências I"],
      ["HACA47", "Tópicos Especiais em Tecnologias I"],
      ["HACA53", "Ciência e Tecnologia IV"],
      ["HACA88", "Desenvolvimento de Produto e Produção Industrial"],
      ["HACA89", "Concepção de Produtos Tecnológicos"],
      ["HACA90", "Sistemas de Inovação em Ciência e Tecnologia"],
      ["HACA91", "Fundamentos de Nanociência e Nanotecnologia"],
      ["HACA92", "Gestão de Projetos de Pesquisa e Desenvolvimento"],
      ["HACA93", "Dispositivos Tecnológicos Práticos I"],
      ["HACA94", "Dispositivos Tecnológicos Práticos II"],
      ["HACA95", "Fundamentos de Ciências dos Novos Materiais"],
      ["HACA96", "Laboratório de Ciência e Tecnologia"],
      ["HACA97", "Fundamentos de Espectroscopia"],
      ["HACA98", "Fundamentos de Engenharia Biomédica e Clínica"],
      ["HACA99", "Fundamentos de Biomateriais e Biotecnologia"],
      ["HACB01", "Fundamentos de Microscopia"],
      ["HACB02", "Gestão de Pequenas Empresas de Base Tecnológica"],
      ["HACB03", "Fundamentos de Cristalografia e Difração de Raios X"],
      ["HACB04", "Empreendedorismo e Inovação"],
      ["HACB05", "Tópicos Especiais em Ciências II"],
      ["HACB06", "Tópicos Especiais em Tecnologias II"]
    ]
  };

  function codigos(lista) { return lista.componentes.map(function (c) { return c[0]; }).filter(Boolean); }
  function nomes(lista) { return lista.componentes.map(function (c) { return c[1]; }); }

  /* Monta uma matriz com a mesma estrutura do PPC para uma carga horária de componente. */
  function montar(opcoes) {
    var ch = opcoes.chComponente;
    return {
      versao: 4,
      id: opcoes.id,
      nome: opcoes.nome,
      chComponente: ch,
      blocos: [
        {
          id: "obrig",
          nome: "Componentes obrigatórios",
          curto: "Obrigatória",
          descricao: "Estudos sobre a Contemporaneidade, Língua Portuguesa e o módulo obrigatório de C&T.",
          tipo: "lista",
          ch: 7 * ch,
          componentes: OBRIGATORIOS.map(function (c) { return { codigo: c[0], nome: c[1], ch: ch, semestre: c[2] }; })
        },
        {
          id: "hum",
          nome: "Cultura Humanística",
          curto: "Cultura Humanística",
          descricao: "Módulo das Culturas: 2 componentes (Área III — Filosofia e Ciências Humanas).",
          tipo: "regra",
          ch: 2 * ch,
          prefixos: HUMANISTICA.prefixos.slice(),
          codigos: codigos(HUMANISTICA),
          nomes: nomes(HUMANISTICA),
          excluir: []
        },
        {
          id: "art",
          nome: "Cultura Artística",
          curto: "Cultura Artística",
          descricao: "Módulo das Culturas: 2 componentes (Áreas IV — Letras e V — Artes).",
          tipo: "regra",
          ch: 2 * ch,
          prefixos: ARTISTICA.prefixos.slice(),
          codigos: codigos(ARTISTICA),
          nomes: nomes(ARTISTICA),
          excluir: ARTISTICA.excluir.slice()
        },
        {
          id: "ct",
          nome: "Optativas da Grande Área (C&T)",
          curto: "Optativa Grande Área",
          descricao: opcoes.descricaoCT,
          tipo: "regra",
          ch: 12 * ch,
          prefixos: GRANDE_AREA.prefixos.slice(),
          codigos: codigos(GRANDE_AREA),
          nomes: nomes(GRANDE_AREA),
          excluir: []
        },
        {
          id: "livre",
          nome: opcoes.nomeLivre,
          curto: "Livre / demais optativas",
          descricao: opcoes.descricaoLivre,
          tipo: "livre",
          ch: opcoes.livres * ch
        },
        {
          id: "ac",
          nome: "Atividades complementares",
          curto: "Ativ. complementares",
          descricao: "Eixo Integrador: pesquisa, extensão, estágio, eventos, cursos livres etc. Informe as horas já validadas.",
          tipo: "manual",
          ch: 360
        },
        {
          id: "ext",
          nome: "Extensão (à parte)",
          curto: "Extensão",
          descricao: "Use só se o seu currículo exigir horas de extensão fora dos blocos acima (veja o quadro \"Exigido\" do histórico).",
          tipo: "manual",
          ch: 0
        }
      ]
    };
  }

  window.MATRIZES = {
    atual: montar({
      id: "atual",
      nome: "Currículo atual do SIGAA (G20251, 2025.2) — componentes de 60h, 2.400h",
      chComponente: 60,
      livres: 11,
      nomeLivre: "Demais optativas e livres",
      descricaoCT: "Grupo \"Optativa da Grande Área\" do SIGAA: no mínimo 720h em componentes das unidades de Ciências e Tecnologias.",
      descricaoLivre: "O restante dos 1.620h de optativos do SIGAA: qualquer componente (OP ou LV). Recebe também o que exceder os outros blocos."
    }),
    ppc2010: montar({
      id: "ppc2010",
      nome: "Quadro Curricular de 2010 — componentes de 68h, 2.400h",
      chComponente: 68,
      livres: 7,
      nomeLivre: "Livre escolha",
      descricaoCT: "Módulo Linguagens Matemáticas: 12 componentes das unidades de Ciências e Tecnologias (com HACA09 e HACA38 somavam as 952h da Grande Área).",
      descricaoLivre: "7 componentes de qualquer unidade da UFBA. Recebe também o que exceder os outros blocos."
    })
  };

  window.CURRICULO_PADRAO = window.MATRIZES.atual;

  /* Código -> nome dos componentes das listas acima (usado nas sugestões de próximos semestres). */
  window.NOMES_COMPONENTES = {};
  [OBRIGATORIOS, HUMANISTICA.componentes, ARTISTICA.componentes, GRANDE_AREA.componentes].forEach(function (lista) {
    lista.forEach(function (c) { if (c[0]) window.NOMES_COMPONENTES[c[0]] = c[1]; });
  });

  /*
   * Áreas de Concentração (AC) do BI-C&T. Pelo Quadro Curricular, os componentes de uma AC aprovada
   * contam no bloco da Grande Área, qualquer que seja o código. Os códigos e prefixos abaixo são apenas
   * sugestões de partida: confira no projeto pedagógico da sua AC e ajuste na tela.
   */
  window.AREAS_CONCENTRACAO = [
    {
      id: "atc",
      nome: "Artes e Tecnologias Contemporâneas",
      prefixos: ["TEA", "EBA"],
      codigos: ["HACA41", "HACA46", "HACA47", "HACA48", "HACB07", "HACB10", "HACB11", "HACB13", "HACB14", "HACB38"]
    },
    { id: "ctm", nome: "Ciências da Terra e do Mar", prefixos: ["GEO"], codigos: [] },
    { id: "comp", nome: "Computação", prefixos: ["MAT"], codigos: [] },
    { id: "cpi", nome: "Concepção de Produto Industrial", prefixos: ["EBA"], codigos: ["HACA88", "HACA89"] },
    { id: "subj", nome: "Estudos da Subjetividade e do Comportamento Humano", prefixos: ["IPS", "FCH"], codigos: ["HACA77"] },
    { id: "outra", nome: "Outra área", prefixos: [], codigos: [] }
  ];
})();
