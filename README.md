# Reserva TudoAzul

Bookmarklet que ajuda no resgate de hotéis do TudoAzul / Azul Viagens: monta os
dados dos passageiros e leva até a tela de confirmação — que é onde fica o campo
de cupom. Ou, se você preferir não pular nada, abre a página da reserva do
próprio site com os hóspedes já preenchidos.

**Instalação e instruções:** https://eduoct.github.io/reserva-tudoazul/

> Projeto independente. Sem qualquer vínculo com a Azul Linhas Aéreas ou com a
> Azul Viagens. Marcas citadas pertencem aos seus donos.

---

## Leia antes de usar

- **O uso é por sua conta e risco.** Sem garantia de funcionamento, de resultado
  ou de suporte.
- **Dois botões, dois caminhos.**
  - **Continuar para o cupom** vai direto à tela de confirmação e **pula** a
    página que, no fluxo normal, mostra as políticas do hotel: cancelamento,
    check-in/check-out e taxas cobradas no destino. **Confira essas condições na
    tela de confirmação antes de finalizar o resgate.**
  - **📝 Abrir a página da reserva preenchida** **não pula** essa página: abre a
    página da reserva do próprio site, numa aba nova, com os hóspedes já
    preenchidos. Você lê as políticas ali e segue pelo botão "Continuar" do site.
- **Ele não reserva nada.** O "Continuar para o cupom" para na tela de
  confirmação; o "📝 Abrir a página" só preenche e não envia nada. Aplicar o
  cupom e concluir é você quem faz.
- **Seus dados ficam no seu navegador.** O botão "Padrão" grava os passageiros no
  `localStorage` do próprio site, na sua máquina. O "📝 Abrir a página" também
  guarda os hóspedes ali por até **15 minutos** (para o caso de a aba nova ser
  bloqueada ou cair no login): apaga assim que preenche, ou quando não sobra o que
  preencher (aba fechada, "Cancelar", página de erro). Se o navegador for fechado
  antes, eles saem na próxima vez que o favorito rodar no site. O botão 🗑 apaga
  na hora o padrão e os hóspedes guardados. Nada é enviado para servidor nenhum —
  este projeto não tem back-end.
- **A aba nova precisa de pop-up liberado.** Se o navegador bloquear, o painel
  pergunta se pode abrir a página da reserva na mesma aba; lá, clique no
  favorito de novo e ele preenche na hora.
- **Pode parar de funcionar a qualquer momento**, sem aviso, se o site mudar.

## Como funciona

1. Lê o `results.ashx` da sua sessão de busca: tarifas (hotel, quarto, pontos,
   preço), a data de check-in e a composição de passageiros que a busca pediu.
2. Monta um painel na tela de resultados com a lista de tarifas na mesma ordem
   que você está vendo, e um campo por passageiro.
3. Consulta o documento em `/booking/handlers/getHolderInfo.ashx` — o mesmo
   request do link "Validar CPF" do site — e preenche nome, sobrenome, data de
   nascimento e número TudoAzul quando existe cadastro.
4. **Continuar para o cupom** faz a mesma sequência de dois POSTs que o site faz:
   um para selecionar a tarifa na sessão (ele devolve o formulário de
   passageiros do site), outro (`action=book`) que cria a reserva e navega para
   a tela de confirmação. O segundo é montado **a partir desse formulário**,
   preenchido e serializado do mesmo jeito que o site faz — os mesmos campos,
   linha por linha. Este caminho pula a página da reserva (a das políticas).
5. **📝 Abrir a página da reserva preenchida** faz só o primeiro POST, e como
   o site faz: um formulário comum (`UID` + `optionID`) enviado para uma aba
   nova, aberta no próprio clique (senão o bloqueador de pop-up barra). O painel
   espera o formulário de passageiros dessa aba carregar e preenche cada linha:
   tratamento, nome, sobrenome, nascimento, CPF, nº TudoAzul e, se a consulta
   do CPF trouxe, e-mail/telefone/nacionalidade. Cada criança vai para a linha
   com a idade dela na busca. O preenchimento usa o jQuery **da própria página**
   e dispara os eventos do site (tipo de documento, `change`/`blur` em nome,
   sobrenome e nascimento), para o "Continuar" do site aceitar os dados. Nada é
   enviado e nada do site é clicado: nem "Validar CPF", nem "Continuar". A aba
   mostra um aviso com o que foi preenchido e o que a página ainda pede.
   - Se a aba for bloqueada, ou se não der para preencher a partir da aba dos
     resultados, os hóspedes ficam guardados por 15 minutos: clique no favorito
     na página da reserva que abriu e ele preenche na hora, sem consultar nada.

Tudo roda na sua sessão logada, no seu navegador. Uma requisição por clique:
o painel nunca varre a busca nem dispara consultas em lote (a proteção do site
corta a sessão).

## Estrutura

    src/azul_paxes_page2.js    o script (fonte legível, comentado)
    build_bookmarklet.js       gera o bookmarklet + a página de instalação
    docs/index.html            a página publicada no GitHub Pages
    docs/bookmarklet.js        o código que o favorito (loader) baixa a cada uso
    test/                      teste offline (jsdom), fixtures sem dado pessoal
    CHANGELOG.md               o que mudou em cada versão
    KOFI.md                    textos de divulgação

## Build

    npm install
    npm run build          # = node build_bookmarklet.js

Gera `dist/azul-bookmarklet-v<versão>.html` (a página), o `.txt` com a URL
`javascript:` e `dist/bookmarklet.js`. Para publicar, copie
`dist/azul-bookmarklet-v<versão>.html` para `docs/index.html` e
`dist/bookmarklet.js` para `docs/bookmarklet.js`. O Pages publica `docs/` do
`main`: o merge é a publicação.

## Teste

    npm test

Roda o painel numa página de resultados de mentira (jsdom + jQuery 1.12.4), com
`fetch` simulado. Nenhuma requisição sai para o site. Cobre a leitura das idades
das crianças, as travas do POST 2, o POST 2 montado do formulário (fixture: o
formulário real da booking.aspx, sem dado pessoal), o botão "📝 Abrir a página
da reserva preenchida" (`test/test_pagina_preenchida.js`: aba nova falsa com
jQuery próprio, `window.open` no mesmo tique do clique, criança na linha da
idade, eventos do site, plano B) e o build minificado de `docs/`.

`test/test_celular.js` (no `npm test`) cobre o painel no celular: largura pela
tela, fonte de 16 px nos campos no toque, botões que quebram linha, arrastar com
Pointer Events, diagnóstico sem console e o aviso 📱 do "📝 Abrir a página".

### Teste no navegador de verdade, em viewport de celular

    npm i --no-save playwright && npx playwright install webkit chromium
    node test/e2e_celular.js

Roda no WebKit (motor do Safari, iPhone 13 e iPhone SE) e no Chromium (Chrome do
Android, Pixel 7), com a emulação de aparelho do Playwright. Toda URL é
respondida por `page.route` (nada sai para a internet). Confere painel dentro da
tela, sem rolagem horizontal, campos ≥ 16 px, zoom igual depois de tocar num
campo, a aba do "📝" preenchida e o diagnóstico para copiar; grava as telas em
`.github/screenshots/v1.8.0/`. Em distro onde o Playwright não tem WebKit (ex.:
Ubuntu 26.04), use o container oficial:

    npm i --no-save playwright@1.58.2           # fora do container, uma vez
    docker run --rm --network none --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp \
      -v "$PWD":/repo -w /repo mcr.microsoft.com/playwright:v1.58.2-noble \
      node test/e2e_celular.js

Fica fora do `npm test` porque precisa dos navegadores.

Se o JS do site estiver salvo localmente (`AZUL_SITE_JS=<dir>` com
`consultas/2026-11-10-booking-criancas/js_bookingPaxes.min.js` e
`spike/js_base.min.js`), o teste compara o POST 2 byte a byte com o serializer
do próprio site. Sem os arquivos, essa comparação é pulada. Com o
`js_bookingPaxes.min.js`, a aba nova do teste roda o JS real do site (sem ele, um
falso que imita o handler do tipo de documento).

A versão sai da constante `VERSION` no topo do script. O favorito normal da
página de instalação é um carregador: busca `docs/bookmarklet.js` a cada uso, então
recebe a versão nova assim que o Pages publica. Quem instalou a **versão fixa**
(ou um favorito anterior ao carregador) precisa **reinstalar o favorito**: nesse
caso o código mora dentro do próprio favorito.

Minificação usa [terser](https://terser.org) quando disponível; sem ele o build
usa o fonte, e funciona igual (só maior).

## Suporte

Deu problema? No rodapé do painel, clique em **🩺 Diagnóstico**: ele copia um relatório técnico
(versão, em que etapa parou, último erro) **sem nenhum dado pessoal**. Abra uma
issue com esse texto.

## Apoie

É de graça e vai continuar sendo. Mas se ele te poupou meia hora de formulário —
ou uns bons milheiros — me paga um cafezinho de aeroporto. Você sabe o preço.

☕ https://ko-fi.com/eduoct
