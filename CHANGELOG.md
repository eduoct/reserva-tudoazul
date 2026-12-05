# Changelog

Versões anteriores à 1.6.2: ver `git log` (cada release é um commit `vX.Y.Z: …`).

## 1.8.0 (05/12/2026): funciona no celular (iPhone Safari / Chrome Android)

**Pedido:** Edu perguntou se dá para rodar no celular (MC #503). Até a 1.7.0 a página de
instalação dizia "em celular não funciona": o painel tinha 410 px fixos e saía da tela.

**O que mudou:**
- **Painel pela tela.** Abaixo de 440 px de largura (celular em pé) ocupa a largura toda, com
  8 px de margem, e a altura visível (`100dvh`: a barra do Safari/Chrome entra e sai); rola por
  dentro sem levar a página junto (`overscroll-behavior:contain`). Deitado ou no computador,
  continua com 410 px no canto direito. Girar o celular ou redimensionar a janela reposiciona.
  Minimizado: 260 px no canto.
- **Campos com 16 px no toque** (`pointer: coarse`): abaixo disso o Safari do iPhone dá zoom na
  página a cada campo tocado. Teclado numérico em CPF, nascimento e nº TudoAzul (`inputmode`).
- **Nada espremido:** `min-width:0` nos campos (sem ele o `<input>` não encolhe e a linha vaza);
  o nº TudoAzul desce de linha em tela estreita em vez de cortar a data; os botões
  "Continuar para o cupom" / "📝 Abrir a página" e Consultar/Salvar/Apagar quebram linha.
- **`color-scheme:dark` no painel:** sem ele o `<select>` nativo do celular sai claro, com o texto
  claro do painel por cima (ilegível no WebKit).
- **✕ e — com alvo de 36 px.**
- **Arrastar com Pointer Events** (mouse, dedo, caneta), também pelo título. No celular em pé
  não arrasta: o painel já ocupa a largura e o gesto tem que rolar.
- **📝 no celular:** o log avisa que o navegador pode pausar a aba de trás (o Safari do iPhone
  pausa quase na hora) e manda tocar no favorito na página que abriu (o plano B da 1.7.0: os
  hóspedes ficam guardados 15 min). O aviso na aba nova também ocupa a largura da tela.
- **🩺 Diagnóstico sem console:** se o clipboard não existir ou recusar (comum no Safari), o
  texto aparece num campo para selecionar e copiar. O diagnóstico ganhou a linha
  `tela: LxA · toque: sim/não · painel: celular/canto direito`.
- **Página de instalação:** seção "Instalar no celular" (iPhone Safari: favorito editado com o
  código; Chrome Android: favorito editado e rodado pela barra de endereço, porque o menu de
  favoritos não roda `javascript:`), botão "📋 Copiar o código do favorito", aviso de que no
  app da Azul e no Firefox do Android não roda.
- Testes: `test/test_celular.js` (jsdom, no `npm test`) e `test/e2e_celular.js` (Playwright,
  WebKit + Chromium em viewport de iPhone 13, iPhone SE e Pixel 7; fora do `npm test`).

**Falta:** o teste real, logado, no iPhone e num Android. A emulação não reproduz a pausa da aba
de trás nem o site de verdade no celular.

## 1.7.0 (02/12/2026): "📝 Abrir a página da reserva preenchida"

**Pedido:** quando não quiser pular a página da reserva (booking.aspx: cancelamento,
check-in/out, taxas no destino), ter outro botão que leve até ela com os hóspedes preenchidos.

**O que mudou:**
- Botão novo ao lado do "Continuar para o cupom" (que continua igual: POST 1 + POST 2, pula a
  página). O novo faz **só o POST 1**, como navegação de formulário (`UID` + `optionID`), numa
  **aba nova aberta no próprio clique** (`window.open` síncrono, sem `await` antes, para o
  bloqueador de pop-up não barrar). A aba dos resultados espera o formulário da aba nova
  renderizar (e o `$jbe.bookingPaxes` do site iniciar, porque o init dele limpa os inputs dos
  pax) e preenche cada linha: tratamento, nome, sobrenome, nascimento, CPF, nº TudoAzul e
  e-mail/telefone/nacionalidade da consulta, quando houver.
- Preenche com o **jQuery da aba nova**: só assim os handlers do site recebem os eventos.
  Tipo de documento com `change` + `[true]` (sem ele o handler do site apaga o número);
  `input`/`change`/`blur` em documento, nº TudoAzul, nome, sobrenome e nascimento; a linha
  extra (título/nome/nascimento) fica visível, senão o "Continuar" do site clica em "Validar
  CPF" de todo mundo em vez de seguir. Nada do site é clicado.
- Cada criança vai na linha com a idade dela (casa por tipo + idade). Se a página pedir idades
  diferentes das da busca, só preenche as que batem e avisa.
- Aviso na própria aba nova (preenchidos, o que a página ainda pede, nascimento que o site vai
  recusar) e no painel.
- **Plano B:** os hóspedes ficam no `localStorage` (`azulPaxPendente.v1`) por 15 min. Aba
  bloqueada → o painel pergunta e abre na mesma aba; o favorito clicado na booking.aspx preenche
  na hora, sem consulta, e apaga o pendente. Pendente vencido é apagado; de outra tarifa, ignorado.
- **Pendente é dado pessoal (review do PR #4):** o 🗑 apaga o padrão **e** o pendente; toda
  execução do favorito, em qualquer página do site, apaga o pendente vencido; "Cancelar" no
  plano B, aba fechada antes de preencher, página de erro e página sem formulário apagam o
  pendente na hora (só login, timeout e falha ao preencher o mantêm, porque aí o favorito na
  aba nova ainda precisa dele). O pendente guarda também o rótulo hotel · quarto; se a
  booking.aspx não mostrar a tarifa para conferir, o plano B preenche e diz de qual tarifa eram
  os hóspedes.
- **Confere depois de preencher:** 800 ms depois, relê nome e documento de cada linha
  preenchida na aba nova. Se o init do site rodou depois e apagou, preenche de novo uma vez; se
  apagar de novo, o aviso vira ⚠️ ("o site apagou depois de eu preencher") e o pendente fica
  para o favorito preencher lá.
- 🔴 Uma requisição por clique (a navegação do POST 1): nada de `results.ashx`, de consulta de
  CPF automática nem de POST 2.
- Na booking.aspx (modo formulário) o aviso do painel agora diz que as políticas estão na página.
- 🩺 Diagnóstico: resultado do preenchimento (contagens e rótulos) e se há hóspedes guardados.
- Testes: `test/test_pagina_preenchida.js` (aba nova falsa com jQuery próprio e o
  `bookingPaxes.min.js` real do site quando ele está salvo).

## 1.6.4 (10/11/2026): o POST 2 sai do formulário do site

**Problema:** Tauá Atibaia, 2 adultos + crianças de 2 e 7. Três tentativas (v1.6.1, v1.6.2,
v1.6.3) com HTTP 500 no POST 2, já com idades certas e o `comId` da criança sem cadastro fora.

**O que ainda era diferente do site** (no modo results, painel aberto na tela de resultados):
- O painel montava o `bookingPaxes` com um builder próprio: 16 campos fixos, `idTDC` sempre `4`,
  `tipoSocio` vazio sem número. O site serializa o **formulário** que o POST 1 devolve
  (`$jbe.bookingPaxes.getPaxesInfo`): manda cada campo que a linha tem, com o padrão de cada
  `<select>` daquela linha, e não manda o que a linha não tem. Desde agosto o serializer do site
  ganhou o campo `gender` (`pax-gender`); o JS do site também preenche, com CPF, os campos
  escondidos de expedição/validade do documento (`data-cpf-date`) — o painel nunca mandava nada disso.
- `comId` do topo: o site junta o `comId` de **todas** as linhas na ordem, vazios inclusive
  (`$jbe.getFormParams`): `cpf1,cpf2,cpf3,` quando a 4ª não tem cadastro. O painel mandava só os
  preenchidos (`cpf1,cpf2,cpf3` na v1.6.3; na v1.6.2, o CPF da criança sem cadastro no lugar do vazio).
  Com 2 adultos consultados as duas formas são iguais — por isso agosto funcionou.

**O que mudou:**
- Modo results: o HTML do POST 1 fica guardado; o POST 2 preenche as linhas **desse formulário**
  (fora da página, num `DOMParser`: nada roda, nada carrega) e serializa com uma cópia fiel do
  `getPaxesInfo` de 10/11/2026 e do `getFormParams` do site (`$jbe.getFormParams` da própria página
  quando existe). Parâmetros e limpeza de vazios iguais ao `Booking1.getParams`/`addToBasket`. O POST 2
  vai para a URL final do POST 1.
- Preenchimento igual ao do site: CPF só se a linha oferece CPF; com CPF, o efeito do handler do
  tipo de documento (`data-cpf-date`); "Validar CPF" com cadastro também põe e-mail, telefone e
  nacionalidade da consulta nos campos que existirem; `comId` da linha só para quem tem cadastro.
- Campo **obrigatório** do formulário que o painel não conhece (ex.: Sexo/`pax-gender`): o painel
  mostra o campo com as opções do próprio formulário e barra o POST 2 até ser preenchido.
- Linha sem campo de documento (ex.: criança): o painel não exige documento dela.
- POST 1 que volta a caixa de login (tudoazul sem sessão): para com mensagem, sem POST 2.
- Modo form (painel na booking.aspx): o `comId` do topo não é mais sobrescrito — vai o do formulário.
- POST 1 sem formulário ("pontos insuficientes"): builder próprio como antes, `comId` com uma
  posição por passageiro.
- 🩺 Diagnóstico ganha: o formulário do POST 1 por linha (nomes dos campos, padrões dos `<select>`,
  obrigatórios extras, hidden-fields) e a forma do POST 2 (chaves, `idTDC`, posições do `comId`).
  Nenhum valor digitado.
- Testes: `test/test_post2_formulario.js` com o formulário real do www (13/08) como fixture e
  comparação byte a byte com o serializer real do site quando o JS dele está salvo na workspace.

## 1.6.3 (10/11/2026)

- POST 2: `comId` só leva o CPF de quem a consulta confirmou como cliente Azul. Criança sem consulta (ou com "sem cadastro") não vai mais no `comId` — mandar o CPF dela derrubava a reserva com HTTP 500 mesmo com idades e dados certos. Adulto sem consulta continua indo, como antes.

## 1.6.2 (09/11/2026): idade das crianças e trava do POST 2

**Problema:** busca com 2 adultos + crianças de 7 e 4 (`paxs=22&ages=0704`). O POST 2
foi com crianças de **2 e 7**, uma delas sem nome/nascimento (consulta do CPF em erro,
a outra ainda rodando), e o site respondeu HTTP 500 ("Desculpe-nos, houve um erro").

**Causa:**
- Depois do POST 1, o painel trocava os passageiros pelas linhas da tela de reserva do
  site (`data-pax-age`) **sem conferir com as idades da busca**, e levava o que tinha
  sido digitado/consultado **por posição**. As idades da tela de reserva viravam o
  `paxAge` do POST 2, e os dados de uma criança iam parar na outra.
- Nada impedia o POST 2: criança sem idade, sem nome, sem nascimento, com a consulta
  do CPF em erro ou ainda rodando, e nascimento que não dá a idade da busca no
  check-in. Tudo isso era aviso dentro do `confirm()`. O formulário do site barra
  esses casos (`isValidAge` exige a idade exata no check-in), mas o atalho pula o formulário.
- Uma consulta de CPF que estivesse rodando quando a pessoa clicava em Continuar
  ficava em "…" para sempre (atualizava o objeto antigo).

**O que mudou:**
- Idades lidas de três fontes conferidas entre si: o JSON da barra de busca de hotéis
  (`data-room-selector-data`), o seletor de quartos do site (`roomSelector('val')`, ou os
  `<select>` lidos como o site lê) e `paxs`/`ages` na URL. O buscador de pacote
  (trip-searcher) é ignorado. Fontes divergentes deixam a idade em branco e o painel
  pede o valor. O fallback pelo resumo textual não chuta mais 5 anos.
- Depois do POST 1: se as idades das crianças na tela de reserva não forem as mesmas da
  busca, o POST 2 **não vai** e o painel mostra as duas listas. Se forem as mesmas em
  outra ordem, os dados casam pela idade.
- `problemas()` barra o envio, antes do POST 1 e de novo antes do POST 2, nestes casos:
  consulta de CPF rodando ou em erro, documento/nome/nascimento faltando, criança sem
  idade, nascimento que não dá a idade da busca no check-in (a regra do site), adulto
  abaixo da idade mínima, composição diferente do `distribution` do motor.
- O padrão salvo casa cada criança pela idade no check-in, não pela posição.
- Consulta de CPF com tempo-limite de 20 s. "Consultar CPFs" não roda em dobro.
- Erro no POST 2: a mensagem diz o que foi conferido e aponta a causa provável.
- 🩺 Diagnóstico ganha: idades da busca por fonte, linhas da tela de reserva
  (tipo/idade/data), o que foi no POST 2 (só tipo e idade) e o que bloqueou. Nenhum dado
  pessoal.
- `build_bookmarklet.js` acha o fonte em `src/`. `npm test` roda o teste offline (jsdom).
