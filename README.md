# Integralização do BI-C&T (UFBA)

Calculadora **não oficial** de integralização curricular do Bacharelado Interdisciplinar em Ciência e Tecnologia da UFBA.
Você envia o histórico escolar (PDF do SIGAA ou texto copiado) e o site mostra quanto já foi cumprido e quanto falta em cada bloco da matriz.

O site é estático (HTML, CSS e JavaScript puro, sem build) e roda inteiro no navegador: **o histórico nunca é enviado para servidor nenhum**.

## O que ele faz

- Lê o PDF do histórico do SIGAA (e o formato antigo do SIAC), ou o texto colado.
- Distribui cada componente aprovado/dispensado entre os blocos da matriz:

  | Bloco | Carga horária | Regra |
  |---|---|---|
  | Componentes obrigatórios | 476 h | HACA01, HACA02, HACA09, HACA34, HACA38, LETE43, LETE45 |
  | Cultura Humanística | 136 h | prefixos ADM, COM, DIR, ECO, EDC, FCC, FCH, ICI, IPS + lista HAC |
  | Cultura Artística | 136 h | prefixos DAN, EBA, LET, MUS, TEA (menos LETE43/LETE45) + lista HAC |
  | Optativas de C&T (Grande Área) | 816 h | prefixos ARQ, BIO, ENF, ENG, FAR, FIS, FOF, GEO, ICS, ISC, MAT, MED, MEV, NUT, QUI + lista HAC |
  | Livre escolha | 476 h | qualquer código; recebe também o que exceder os outros blocos |
  | Atividades complementares | 360 h | horas informadas por você |
  | **Total** | **2.400 h** | |

- Mostra o total integralizado, a projeção com as disciplinas em curso, o CR estimado e quantos componentes ainda faltam.
- Acompanha o percurso por **Área de Concentração** (os componentes da AC contam como Optativas de C&T).
- Avisa sobre componentes HAC fora das listas oficiais (que devem ser consultados no Colegiado).
- Deixa corrigir tudo: situação, carga horária, bloco onde conta ("Contar em"), equivalências ("Equivale a").
- Salva os dados só no navegador (localStorage), com exportação/importação em JSON e impressão em PDF.

A matriz padrão vem do **Quadro Curricular do BI C&T** (Colegiado do BI C&T/IHAC), conforme o Projeto Pedagógico aprovado em maio de 2010.
Se o currículo do seu ano de ingresso for diferente, ajuste em **"Ajustar matriz curricular"** no próprio site.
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
