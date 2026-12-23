# Integralização do BI-C&T (UFBA)

Calculadora **não oficial** de integralização curricular do Bacharelado Interdisciplinar em Ciência e Tecnologia da UFBA.
Você envia o histórico escolar (PDF do SIGAA ou texto copiado) e o site mostra quanto já foi cumprido e quanto falta em cada bloco da matriz.

O site é estático (HTML, CSS e JavaScript puro, sem build) e roda inteiro no navegador: **o histórico nunca é enviado para servidor nenhum**.

## O que ele faz

- Lê o PDF do histórico do SIGAA (e o formato antigo do SIAC), ou o texto colado.
- Distribui cada componente aprovado/dispensado entre os blocos da matriz:

  | Bloco | Currículo atual (G20251, 60h) | Quadro de 2010 (68h) | Regra |
  |---|---|---|---|
  | Componentes obrigatórios | 420 h | 476 h | HACA01, HACA02, HACA09, HACA34, HACA38, LETE43, LETE45 |
  | Cultura Humanística | 120 h | 136 h | prefixos ADM, COM, DIR, ECO, EDC, FCC, FCH, ICI, IPS + lista HAC |
  | Cultura Artística | 120 h | 136 h | prefixos DAN, EBA, LET, MUS, TEA (menos LETE43/LETE45) + lista HAC |
  | Optativas da Grande Área (C&T) | 720 h | 816 h | prefixos ARQ, BIO, ENF, ENG, FAR, FIS, FOF, GEO, ICS, ISC, MAT, MED, MEV, NUT, QUI + lista HAC |
  | Demais optativas e livres | 660 h | 476 h | qualquer código; recebe também o que exceder os outros blocos |
  | Atividades complementares | 360 h | 360 h | horas informadas por você |
  | **Total** | **2.400 h** | **2.400 h** | |

- Usa a marcação do próprio SIGAA: componente **LV** (livre) só conta em "Demais optativas e livres", **OB/EB** contam como obrigatório e **EC** como atividade complementar.
- Reconhece os códigos novos do SIGAA (`GHAC0007`, `GMUS0054`...) pela unidade e pelo nome (ex.: `GHAC0007` = Ação e Mediação Cultural através das Artes).
- Compara o resultado com o quadro "Carga Horária Integralizados/Pendentes" do histórico e com os grupos de optativas pendentes (ex.: "Optativa da Grande Área, CH mínima 720 h"), separando o que conta para a matriz do que você **fez a mais** (optativas além do limite dos blocos, em laranja nos gráficos).
- Sugere o que cursar nos **próximos semestres**: obrigatórios pendentes, Grande Área, Culturas e livres, nessa ordem, com a quantidade de componentes por semestre que você escolher e um botão para trocar cada sugestão. Não sugere o que já foi feito ou está em curso (compara código, equivalência e nome) e aproveita o que foi trancado ou reprovado.
- Deixa reprovadas e trancadas fora do quadro de componentes (dá para mostrar com um clique).
- As listas usadas nas sugestões vêm em boa parte do quadro de 2010: confira oferta, horário e pré-requisitos no SIGAA.
- Mostra o total integralizado, a projeção com as disciplinas em curso, o CR e quantos componentes ainda faltam.
- Acompanha o percurso por **Área de Concentração** (os componentes da AC contam como Optativas da Grande Área).
- Avisa sobre componentes HAC fora das listas oficiais (que devem ser consultados no Colegiado).
- Deixa corrigir tudo: situação, carga horária, bloco onde conta ("Contar em"), equivalências ("Equivale a").
- Salva os dados só no navegador (localStorage), com exportação/importação em JSON e impressão em PDF.

A matriz padrão segue o quadro "Exigido" do histórico do SIGAA (currículo G20251): **420 h obrigatórias + 1.620 h de optativos + 360 h complementares = 2.400 h**, com mínimo de **720 h** no grupo "Optativa da Grande Área".
O histórico não mostra como os 1.620 h de optativos se dividem entre as Culturas; o site usa 2 componentes de Cultura Humanística e 2 de Cultura Artística, como no **Quadro Curricular do BI C&T** (Projeto Pedagógico de maio de 2010, componentes de 68h), que também pode ser escolhido em **"Ajustar matriz curricular"**.
Se o seu currículo for outro, ajuste os blocos no próprio site. Quando o histórico traz o quadro "Exigido", o site avisa se o total for diferente do total da matriz.
Confira o seu no SIGAA: *Ensino → Consultas Gerais → Consultar Estrutura Curricular*.

## Publicar no GitHub Pages

1. Crie um repositório novo no GitHub (por exemplo, `integralizacao-bict`), público.
2. Envie os arquivos desta pasta para a raiz do repositório. Pelo navegador: **Add file → Upload files**, arraste `index.html`, `README.md`, `.nojekyll` e a pasta `assets`, e clique em **Commit changes**.
   Pelo terminal:

   ```powershell
   git init
   git add .
   git commit -m "Calculadora de integralização do BI-C&T"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/integralizacao-bict.git
   git push -u origin main
   ```

3. No repositório, abra **Settings → Pages**. Em **Build and deployment**, escolha **Source: Deploy from a branch**, branch **main** e pasta **/ (root)**, e clique em **Save**.
4. Em um ou dois minutos o site estará em `https://SEU-USUARIO.github.io/integralizacao-bict/`.

## Testar no computador

Abra o `index.html` no navegador. Se o seu navegador bloquear algo ao abrir direto do disco, sirva a pasta localmente (por exemplo, `npx serve .` ou `python -m http.server`) e acesse o endereço que aparecer.

A leitura de PDF usa a biblioteca [pdf.js](https://mozilla.github.io/pdf.js/) carregada do jsDelivr (só a biblioteca é baixada; o seu PDF continua no navegador), então precisa de internet. Sem internet, use **"Colar texto do histórico"**.

## Arquivos

```
index.html          página
assets/style.css    visual (claro/escuro, celular, impressão)
assets/curriculo.js matriz curricular padrão e Áreas de Concentração (edite aqui para mudar o padrão)
assets/parser.js    leitura do histórico (PDF/texto)
assets/calculo.js   distribuição dos componentes pelos blocos
assets/exemplo.js   histórico fictício do botão "Ver com um histórico de exemplo"
assets/app.js       interface
.nojekyll           faz o GitHub Pages servir os arquivos como estão
```

## Aviso

Ferramenta não oficial, sem vínculo com a UFBA ou o IHAC. O resultado é uma estimativa: a integralização válida é a do SIGAA e do Colegiado do curso.
