/*
 * Matriz curricular padrão do Bacharelado Interdisciplinar em Ciência e Tecnologia (UFBA).
 *
 * Fonte: "Quadro Curricular do Bacharelado Interdisciplinar em Ciência e Tecnologia",
 * Colegiado do BI C&T / IHAC, conforme o Projeto Pedagógico aprovado pela Câmara de
 * Graduação da UFBA em maio/2010 (elaboração: julho/2010).
 *
 * Grade de 6 semestres com 5 componentes de 68h por semestre + 360h de Atividades Complementares:
 *   7 obrigatórios (476h) + 4 culturas (272h) + 12 optativos C&T (816h) + 7 livres (476h) + 360h = 2.400h
 *
 * Tudo aqui pode ser ajustado pela própria interface ("Ajustar matriz curricular"),
 * caso o currículo do seu ano de ingresso no SIGAA seja diferente.
 */
window.CURRICULO_PADRAO = {
  versao: 2,
  nome: "BI-C&T — Quadro Curricular (PPC 2010)",
  blocos: [
    {
      id: "obrig",
      nome: "Componentes obrigatórios",
      curto: "Obrigatória",
      descricao: "Estudos sobre a Contemporaneidade, Língua Portuguesa e o módulo obrigatório de C&T.",
      tipo: "lista",
      ch: 476,
      componentes: [
        { codigo: "HACA01", nome: "Estudos sobre a Contemporaneidade I", ch: 68, semestre: 1 },
        { codigo: "LETE43", nome: "Língua Portuguesa, Poder e Diversidade Cultural", ch: 68, semestre: 1 },
        { codigo: "HACA02", nome: "Elementos Acadêmicos e Profissionais em Ciência e Tecnologia", ch: 68, semestre: 1 },
        { codigo: "HACA09", nome: "Ciência e Tecnologia I", ch: 68, semestre: 1 },
        { codigo: "HACA34", nome: "Estudos sobre a Contemporaneidade II", ch: 68, semestre: 2 },
        { codigo: "LETE45", nome: "Leitura e Produção de Textos em Língua Portuguesa", ch: 68, semestre: 2 },
        { codigo: "HACA38", nome: "Ciência e Tecnologia II", ch: 68, semestre: 2 }
      ]
    },
    {
      id: "hum",
      nome: "Cultura Humanística",
      curto: "Cultura Humanística",
      descricao: "Módulo das Culturas: 2 componentes de 68h (Área III — Filosofia e Ciências Humanas).",
      tipo: "regra",
      ch: 136,
      prefixos: ["ADM", "COM", "DIR", "ECO", "EDC", "FCC", "FCH", "ICI", "IPS"],
      codigos: [
        "HACA03", "HACA35", "HACA36", "HACA42", "HACA43", "HACA51", "HACA52",
        "HACA77", "HACA83", "HACB15", "HACB16"
      ],
      excluir: []
    },
    {
      id: "art",
      nome: "Cultura Artística",
      curto: "Cultura Artística",
      descricao: "Módulo das Culturas: 2 componentes de 68h (Áreas IV — Letras e V — Artes).",
      tipo: "regra",
      ch: 136,
      prefixos: ["DAN", "EBA", "LET", "MUS", "TEA"],
      codigos: [
        "HACA04", "HACA05", "HACA07", "HACA41", "HACA49", "HACA79", "HACA80",
        "HACA82", "HACB07", "HACB10", "HACB11", "HACB13", "HACB14"
      ],
      excluir: ["LETE43", "LETE45"]
    },
    {
      id: "ct",
      nome: "Optativas de C&T (Grande Área)",
      curto: "Optativa C&T",
      descricao: "Módulo Linguagens Matemáticas: 12 componentes de 68h das unidades de Ciências e Tecnologias (com HACA09 e HACA38 somam as 952h da Grande Área).",
      tipo: "regra",
      ch: 816,
      prefixos: ["ARQ", "BIO", "ENF", "ENG", "FAR", "FIS", "FOF", "GEO", "ICS", "ISC", "MAT", "MED", "MEV", "NUT", "QUI"],
      codigos: [
        "HACA39", "HACA46", "HACA47", "HACA53", "HACA88", "HACA89", "HACA90", "HACA91",
        "HACA92", "HACA93", "HACA94", "HACA95", "HACA96", "HACA97", "HACA98", "HACA99",
        "HACB01", "HACB02", "HACB03", "HACB04", "HACB05", "HACB06"
      ],
      excluir: []
    },
    {
      id: "livre",
      nome: "Livre escolha",
      curto: "Livre escolha",
      descricao: "7 componentes de 68h de qualquer unidade da UFBA. Recebe também o que exceder os outros blocos.",
      tipo: "livre",
      ch: 476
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
      nome: "Extensão (curricularização)",
      curto: "Extensão",
      descricao: "Use só se o currículo do seu ingresso exigir horas de extensão à parte (veja no SIGAA).",
      tipo: "manual",
      ch: 0
    }
  ]
};

/*
 * Áreas de Concentração (AC) do BI-C&T. Pelo Quadro Curricular, os componentes de uma AC aprovada
 * contam no bloco de Optativas de C&T, qualquer que seja o código. Os códigos e prefixos abaixo
 * são apenas sugestões de partida: confira no projeto pedagógico da sua AC e ajuste na tela.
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
