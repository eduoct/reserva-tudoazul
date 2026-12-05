#!/usr/bin/env node
/* "📝 Abrir a página da reserva preenchida" — v1.7.0.
 *
 *   npm test        (ou: node test/test_pagina_preenchida.js)
 *
 * Pedido (Edu, 02/12/2026): além do "Continuar para o cupom", que pula a
 * booking.aspx (a página das políticas do hotel), um botão que leva à booking.aspx
 * NORMAL do site com os hóspedes já preenchidos. Nada é enviado.
 *
 * Mecanismo testado aqui:
 *   A) window.open no MESMO tique do clique (sem await antes: bloqueador de
 *      pop-up), POST 1 como submissão de <form> com target = a aba nova, e o
 *      preenchimento feito pelo jQuery DA ABA (os handlers do site só disparam
 *      por ele). A aba é outro JSDOM, com o bookingPaxes.min.js real do site
 *      quando ele está salvo na workspace (senão, um falso com o mesmo
 *      comportamento no que importa: o change do tipo de documento sem o [true]
 *      apaga o número).
 *   B) plano B: hóspedes guardados 15 min no localStorage; o favorito clicado na
 *      booking.aspx preenche na hora, sem consulta, e apaga o pendente.
 * E sempre: nenhuma requisição além da navegação do POST 1 (nada de fetch, de
 * consulta de CPF, de POST 2), nenhum clique em "Validar CPF"/"Continuar".
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { montar, fixture, espera, PESSOAS, jsDoSite } = require('./harness');

const www = fixture('www_results_roomselector.json');
const vivo = fixture('tudoazul_roomselector_live.json');
const FX = fixture('www_taua_cache_item.json');
const BARRA = {
  dados: JSON.parse(www.roomSelectors[0].data),                     // [{children:[{age:7},{age:4}]}]
  vivos: { adults: 2, children: +vivo.step2.childVal, ages: vivo.step2.ageVals.map(Number) }
};
const igual = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);

function pessoa(cpf, tipo, ffp) {
  const p = PESSOAS[cpf];
  return { type: tipo, doc: cpf, docKind: 'cpf', name: p.Name, surname: p.LastName,
           birthday: p.BirthDate, treatment: tipo === '0' ? 'MR' : 'MSTR', ffp: ffp || '' };
}
// padrão salvo de propósito na ordem 4 e 7 (a busca é 7 e 4)
const PRESET = [pessoa('00000000001', '0', '1234567890'), pessoa('00000000002', '0'),
                pessoa('00000000004', '1'), pessoa('00000000003', '1')];
const SITE_REAL = !!jsDoSite();

const testes = [];
const teste = (nome, fn) => testes.push({ nome, fn });

async function pronto(o) {
  const t = montar(Object.assign({ barras: [BARRA], preset: PRESET, janela: 'ok' }, o || {}));
  await espera(0);
  t.escolher();
  return t;
}
// espera a aba nova ser preenchida (ou o painel desistir)
async function aguardarAba(t, ms) {
  const fim = Date.now() + (ms || 6000);
  while (Date.now() < fim) {
    if (!t.api.state.abrindo) return;
    await espera(100);
  }
  throw new Error('o painel não terminou de abrir a aba: ' + t.log());
}
function linhas(win) {
  return Array.prototype.map.call(win.document.querySelectorAll('.js-booking-paxes-pax-row'), (r) => {
    const v = (n) => { const e = r.querySelector('[name="' + n + '"]'); return e ? e.value : null; };
    const extra = r.querySelector('.booking-paxes__pax-fields-row--extra-fields');
    return {
      tipo: r.getAttribute('data-pax-type'), idade: +r.getAttribute('data-pax-age'),
      tdc: v('pax-idTDC'), doc: v('pax-document-number'), trat: v('pax-treatment'),
      nome: v('pax-name'), sobrenome: v('pax-surname'), nasc: v('pax-birthday'),
      socio: v('pax-numero-socio'), comId: v('comId'),
      extraVisivel: !!extra && extra.style.display !== 'none'
    };
  });
}
function t0Clique(t) { return t.__t0 || 0; }
function pendenteDe(t) { return JSON.parse(t.w.localStorage.getItem('azulPaxPendente.v1') || 'null'); }

// ----------------------------------------------------------------------
teste('painel: botão novo ao lado do "Continuar para o cupom", que continua igual', async () => {
  const t = await pronto();
  const env = t.panel.querySelector('[data-act=send]');
  const abr = t.panel.querySelector('[data-act=abrir-preenchida]');
  assert.ok(env && abr, 'faltou um dos botões');
  assert.strictEqual(env.parentNode, abr.parentNode, 'os dois botões ficam na mesma linha');
  assert.strictEqual(env.textContent, 'Continuar para o cupom →');
  assert.strictEqual(abr.textContent, '📝 Abrir a página da reserva preenchida');
  const nota = env.parentNode.previousSibling.textContent;
  assert.ok(/pula/.test(nota) && /políticas/.test(nota) && /Nada é reservado/.test(nota), nota);
  assert.ok(/min-height:\s*44px/.test(abr.getAttribute('style')), 'alvo de toque ≥ 44px');
});

teste('clique: aba aberta no mesmo tique (sem await antes), POST 1 por <form> com target nela, sem fetch', async () => {
  const t = await pronto();
  t.clicar('abrir-preenchida');
  // nada de await aqui: tem que ter acontecido dentro do clique
  assert.strictEqual(t.abertas.length, 1, 'window.open não saiu no clique');
  assert.strictEqual(t.submissoes.length, 1);
  const s = t.submissoes[0];
  assert.strictEqual(s.method, 'POST');
  assert.strictEqual(s.target, t.abertas[0].nome);
  assert.ok(/^https:\/\/www\.azulviagens\.com\.br\/hotels\/booking\.aspx\?searchSessionID=705907&hashParams=/.test(s.action), s.action);
  igual(s.campos, { UID: FX.uid, optionID: t.api.state.refs.optionID });
  // pendente guardado ANTES de abrir (plano B), por 15 min
  const pend = pendenteDe(t);
  assert.ok(pend, 'pendente não foi guardado');
  assert.strictEqual(pend.expira - pend.criado, 15 * 60 * 1000);
  igual(pend.refs, { UID: FX.uid, optionID: t.api.state.refs.optionID });
  assert.strictEqual(t.panel.querySelector('[data-act=abrir-preenchida]').disabled, true, 'botão travado enquanto abre');
  await aguardarAba(t);
  // 🔴 uma requisição por clique: a navegação do POST 1. Nenhum fetch (nem POST 1/2, nem consulta de CPF)
  igual(t.chamadas, []);
  assert.strictEqual(t.aba().carregamentos.length, 1);
});

teste('aba nova: cada criança na linha da sua idade, pelo jQuery da página (handlers do site)', async () => {
  // a página lista as crianças em outra ordem (4 antes do 7) e o padrão está 4/7
  const t = await pronto({ abaIdades: [4, 7] });
  t.clicar('abrir-preenchida');
  await aguardarAba(t);
  const pw = t.aba().win;
  const L = linhas(pw);
  igual(L.map((x) => x.tipo + '/' + x.idade + ' ' + x.nome + ' ' + x.sobrenome + ' ' + x.nasc), [
    '0/30 TESTE ADULTO UM 01/01/1980',
    '0/30 TESTE ADULTO DOIS 02/02/1982',
    '1/4 TESTE CRIANCA QUATRO 03/03/2022',
    '1/7 TESTE CRIANCA SETE 10/05/2019'
  ]);
  // o change do tipo de documento do site rodou com [true]: o número não foi apagado
  igual(L.map((x) => x.tdc + ' ' + x.doc), ['4 000.000.000-01', '4 000.000.000-02', '4 000.000.000-04', '4 000.000.000-03']);
  igual(L.map((x) => x.trat), ['MR', 'MR', 'MSTR', 'MSTR']);
  igual(L.map((x) => x.socio), ['1234567890', '', '', '']);
  // a linha extra (título/nome/nascimento) visível: sem isso o "Continuar" do site
  // clica em "Validar CPF" de todo mundo em vez de seguir
  igual(L.map((x) => x.extraVisivel), [true, true, true, true]);
  // eventos chegaram aos handlers do jQuery da página
  const ev = pw.__eventos;
  ['change:pax-name', 'blur:pax-name', 'change:pax-surname', 'blur:pax-surname', 'blur:pax-birthday'].forEach((e) => {
    assert.strictEqual(ev.filter((x) => x === e).length, 4, e + ' → ' + ev.join(' '));
  });
  assert.ok(!ev.some((x) => /^clique-proibido/.test(x)), 'clicou em Validar CPF/Continuar: ' + ev.join(' '));
  igual(pw.__fetch, []);                                     // a aba não consultou nada
  igual(t.chamadas, []);
  assert.strictEqual(t.post2().length, 0);
  // pendente apagado depois de preencher; aviso na aba; log no painel
  assert.strictEqual(pendenteDe(t), null);
  const aviso = pw.document.getElementById('azul-pax-aviso');
  assert.ok(aviso && /4 de 4 hóspede\(s\) preenchido\(s\)\. Nada foi enviado\./.test(aviso.textContent), aviso && aviso.textContent);
  assert.ok(/^✅ Página da reserva aberta numa aba nova, com 4 de 4/.test(t.log()), t.log());
  assert.ok(/clique em "Continuar" do próprio site/.test(t.log()), t.log());
  assert.strictEqual(t.api.state.abrindo, false);
  assert.ok(!t.panel.querySelector('[data-act=abrir-preenchida]').disabled);
});

teste('aba nova: o serializer DO SITE (o que o "Continuar" dele manda) lê os dados preenchidos', async () => {
  if (!SITE_REAL) { console.log('   (sem o JS do site na workspace — pulei)'); return; }
  const t = await pronto({ abaIdades: [7, 4] });
  t.clicar('abrir-preenchida');
  await aguardarAba(t);
  const pw = t.aba().win;
  assert.strictEqual(pw.__siteReal, true);
  const info = pw.$jbe.bookingPaxes.getPaxesInfo(pw.jQuery('.booking-paxes'));
  const paxes = JSON.parse(JSON.stringify(info))[0].paxes;
  igual(paxes.map((p) => p.paxType + '/' + p.paxAge + ' ' + p.name + ' ' + p.surname + ' ' + p.birthday + ' ' + p.documentNumber), [
    '0/30 TESTE ADULTO UM 01/01/1980 000.000.000-01',
    '0/30 TESTE ADULTO DOIS 02/02/1982 000.000.000-02',
    '1/7 TESTE CRIANCA SETE 10/05/2019 000.000.000-03',
    '1/4 TESTE CRIANCA QUATRO 03/03/2022 000.000.000-04'
  ]);
  igual(paxes.map((p) => p.comId), ['00000000001', '00000000002', '00000000003', '00000000004']);
});

teste('aba nova: página pediu crianças de 2 e 7 (busca 7 e 4) → preenche adultos e a de 7, avisa', async () => {
  const t = await pronto({ abaIdades: [2, 7] });
  t.clicar('abrir-preenchida');
  await aguardarAba(t);
  const L = linhas(t.aba().win);
  igual(L.map((x) => x.idade + ':' + x.nome + ' ' + x.sobrenome), [
    '30:TESTE ADULTO UM', '30:TESTE ADULTO DOIS', '2: ', '7:TESTE CRIANCA SETE'
  ]);
  assert.ok(/^⚠️ Página da reserva aberta numa aba nova, com 3 de 4/.test(t.log()), t.log());
  assert.ok(/⛔ a página da reserva pediu crianças de 2, 7 ano\(s\), mas a busca é de 7, 4/.test(t.log()), t.log());
  assert.ok(/Sem dados no painel \(preencha na página\): Criança 1/.test(t.log()), t.log());
  assert.ok(/A página ainda pede: Criança 1: Número do documento, Nome, Sobrenome, Data de nascimento/.test(t.log()), t.log());
  igual(t.chamadas, []);
});

teste('aba nova caiu no login: não preenche, mantém o pendente e manda clicar no favorito lá', async () => {
  const t = await pronto({ abaLogin: true });
  t.clicar('abrir-preenchida');
  await aguardarAba(t, 8000);
  assert.ok(/pediu login/.test(t.log()) && /Clique no favorito Reserva TudoAzul de novo NA PÁGINA QUE ABRIU/.test(t.log()), t.log());
  assert.ok(pendenteDe(t), 'o pendente tinha que ficar para o plano B');
  igual(t.chamadas, []);
});

teste('plano B: aba bloqueada → pergunta e abre NESTA aba (target _self), com o pendente guardado', async () => {
  const t = await pronto({ janela: 'bloqueada' });
  t.clicar('abrir-preenchida');
  assert.strictEqual(t.abertas.length, 1);
  assert.strictEqual(t.submissoes.length, 1);
  assert.strictEqual(t.submissoes[0].target, '_self');
  igual(t.submissoes[0].campos, { UID: FX.uid, optionID: t.api.state.refs.optionID });
  const pend = pendenteDe(t);
  assert.ok(pend && pend.paxes.length === 4);
  assert.ok(/clique no favorito de novo/.test(t.log()), t.log());
  igual(t.chamadas, []);
});

// hóspedes guardados como o painel guarda (o mesmo formato do guardarPendente)
function pendente(o) {
  const op = FX.item.availability.options[0];
  const agora = Date.now();
  const px = (cpf, tipo, idade, rotulo) => Object.assign(pessoa(cpf, tipo), {
    room: 1, age: idade, typeLabel: tipo === '0' ? 'Adulto' : 'Criança', label: rotulo, status: 'ok', comId: cpf,
    info: { Email: '', Mobile: '', Nationality: '' }, extra: {}
  });
  return Object.assign({
    v: 1, criado: agora - 60000, expira: agora + 14 * 60000,
    refs: { UID: FX.uid, optionID: op.ID }, checkin: '18/12/2026',
    paxes: [px('00000000001', '0', 30, 'Adulto 1'), px('00000000002', '0', 30, 'Adulto 2'),
            px('00000000003', '1', 7, 'Criança 1 (7 ano(s))'), px('00000000004', '1', 4, 'Criança 2 (4 ano(s))')]
  }, o || {});
}

teste('plano B: favorito na booking.aspx com pendente → preenche na hora, sem consulta, e apaga', async () => {
  const t = montar({ paginaBooking: true, post1Idades: [4, 7], pendente: pendente() });
  await espera(0);
  assert.strictEqual(t.api.state.mode, 'form');
  assert.ok(!t.panel.querySelector('[data-act=abrir-preenchida]'), 'na booking.aspx o botão novo não aparece');
  const L = linhas(t.w);
  igual(L.map((x) => x.idade + ':' + x.nome + ' ' + x.sobrenome + ' ' + x.doc), [
    '30:TESTE ADULTO UM 000.000.000-01', '30:TESTE ADULTO DOIS 000.000.000-02',
    '4:TESTE CRIANCA QUATRO 000.000.000-04', '7:TESTE CRIANCA SETE 000.000.000-03'
  ]);
  igual(L.map((x) => x.comId), ['00000000001', '00000000002', '00000000004', '00000000003']);
  igual(t.chamadas, []);
  assert.strictEqual(t.enviosForm.length, 0, 'não podia enviar nada');
  assert.strictEqual(pendenteDe(t), null, 'pendente usado tem que sumir');
  assert.ok(/^✅ Preenchi esta página com os hóspedes que o painel guardou, com 4 de 4/.test(t.log()), t.log());
  // o painel mostra os dados que vieram do pendente
  assert.strictEqual(t.panel.querySelector('[data-f=name][data-i="2"]').value, 'TESTE');
  assert.strictEqual(t.panel.querySelector('[data-f=surname][data-i="2"]').value, 'CRIANCA QUATRO');
});

teste('plano B: pendente vencido é apagado; de outra tarifa é ignorado', async () => {
  const venc = montar({ paginaBooking: true, pendente: pendente({ expira: Date.now() - 1000 }) });
  await espera(0);
  assert.strictEqual(pendenteDe(venc), null, 'vencido tinha que sumir');
  igual(linhas(venc.w).map((x) => x.nome), ['', '', '', '']);
  const outra = montar({ paginaBooking: true, pendente: pendente({ refs: { UID: FX.uid, optionID: 'OUTRA' } }) });
  await espera(0);
  igual(linhas(outra.w).map((x) => x.nome), ['', '', '', '']);
  assert.ok(pendenteDe(outra), 'de outra tarifa fica (vence sozinho)');
  assert.ok(/outra tarifa — não usei/.test(outra.log()), outra.log());
  outra.api.diagnostico();
  assert.ok(outra.logs.join('\n').indexOf('pendente ignorado (outra tarifa)') > -1);
});

teste('não abre aba sem tarifa escolhida nem com consulta de CPF rodando', async () => {
  const t = montar({ barras: [BARRA], preset: PRESET, janela: 'ok' });
  await espera(0);
  t.clicar('abrir-preenchida');
  assert.strictEqual(t.abertas.length, 0);
  assert.ok(/escolha o hotel e a tarifa/.test(t.log()), t.log());
  const c = montar({ barras: [BARRA], janela: 'ok', lookup: { '00000000001': 'demora' } });
  await espera(0);
  c.escolher();
  c.digitar(0, 'doc', '00000000001');
  c.clicar('lookup');
  await espera(10);
  c.clicar('abrir-preenchida');
  assert.strictEqual(c.abertas.length, 0);
  assert.ok(/espere a consulta dos CPFs terminar/.test(c.log()), c.log());
  await espera(1000);
});

teste('"Continuar para o cupom" intacto: POST 1 + POST 2 por fetch, sem aba nova', async () => {
  const t = await pronto();
  await t.api.reservar();
  assert.strictEqual(t.abertas.length, 0);
  assert.strictEqual(t.submissoes.length, 0);
  assert.strictEqual(t.post1().length, 1);
  assert.strictEqual(t.post2().length, 1, t.log());
});

teste('diagnóstico: resultado do preenchimento sem nome, CPF ou nascimento', async () => {
  const t = await pronto({ abaIdades: [2, 7] });
  t.clicar('abrir-preenchida');
  await aguardarAba(t);
  t.api.diagnostico();
  const d = t.logs.join('\n');
  assert.ok(d.indexOf('página da reserva preenchida: 3/4 preenchidos · vazios: Criança 1 · idades divergem') > -1, d);
  assert.ok(d.indexOf('hóspedes guardados (15 min): não') > -1, d);
  const diag = d.slice(d.indexOf('Reserva TudoAzul v'));
  ['00000000001', '000.000.000', 'ADULTO UM', '01/01/1980', '1234567890'].forEach((x) => {
    assert.ok(diag.indexOf(x) < 0, 'dado pessoal no diagnóstico: ' + x);
  });
});

teste('build minificado (docs/bookmarklet.js): versão do fonte e o mesmo preenchimento da aba nova', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'docs', 'bookmarklet.js'), 'utf8');
  const t = await pronto({ src, abaIdades: [4, 7] });
  const versaoFonte = /var VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'src', 'azul_paxes_page2.js'), 'utf8'))[1];
  assert.strictEqual(t.api.version, versaoFonte, 'docs/bookmarklet.js velho: rode npm run build e copie para docs/');
  t.clicar('abrir-preenchida');
  assert.strictEqual(t.abertas.length, 1);
  await aguardarAba(t);
  igual(linhas(t.aba().win).map((x) => x.idade + ':' + x.sobrenome), ['30:ADULTO UM', '30:ADULTO DOIS', '4:CRIANCA QUATRO', '7:CRIANCA SETE']);
  igual(t.chamadas, []);
});

// ── rodada 1 da review (PR #4): o pendente é dado pessoal — não pode ficar parado ──
teste('🗑 do painel apaga também os hóspedes guardados (pendente), não só o padrão', async () => {
  const t = montar({ barras: [BARRA], preset: PRESET, pendente: pendente() });
  await espera(0);
  assert.ok(pendenteDe(t), 'pré-condição: pendente válido guardado');
  t.clicar('clear-preset');
  assert.strictEqual(t.w.localStorage.getItem('azulPaxPreset.v1'), null, 'padrão ficou');
  assert.strictEqual(pendenteDe(t), null, 'o 🗑 deixou o pendente (nome, CPF, nascimento) no navegador');
  assert.ok(/hóspedes guardados/.test(t.log()), t.log());
});

teste('toda execução do favorito apaga o pendente vencido, mesmo fora da booking.aspx', async () => {
  const venc = montar({ barras: [BARRA], preset: PRESET, pendente: pendente({ expira: Date.now() - 1000 }) });
  await espera(0);
  assert.strictEqual(venc.api.state.mode, 'results');
  assert.strictEqual(pendenteDe(venc), null, 'vencido ficou no localStorage da tela de resultados');
  const valido = montar({ barras: [BARRA], preset: PRESET, pendente: pendente() });
  await espera(0);
  assert.ok(pendenteDe(valido), 'o válido (plano B em curso) não pode sumir na tela de resultados');
});

teste('"Cancelar" no plano B (aba bloqueada) apaga o pendente: nada navegou, nada para preencher', async () => {
  const t = await pronto({ janela: 'bloqueada', confirmar: false });
  t.clicar('abrir-preenchida');
  assert.strictEqual(t.confirmados.length, 1, 'tinha que perguntar');
  assert.strictEqual(t.submissoes.length, 0, 'cancelou: não navega');
  assert.strictEqual(pendenteDe(t), null, 'cancelou e o pendente ficou guardado');
  assert.ok(/Libere pop-ups/.test(t.log()) && !/ficam guardados/.test(t.log()), t.log());
});

teste('aba fechada antes de preencher apaga o pendente', async () => {
  const t = await pronto();
  t.clicar('abrir-preenchida');
  t.aba().fechada = true;
  await aguardarAba(t);
  assert.ok(/foi fechada antes de eu preencher/.test(t.log()), t.log());
  assert.strictEqual(pendenteDe(t), null, 'aba fechada e o pendente ficou');
});

teste('init do site atrasado apaga o que o painel preencheu → confere e preenche de novo', async () => {
  // o painel preenche aos ~3,6 s (3 s sem $jbe.bookingPaxes, em passos de 400 ms);
  // o init do site roda aos 3,8 s da aba carregada e limpa o que foi preenchido
  const t = await pronto({ siteReal: false, abaLimpaEm: [3800] });
  t.__t0 = Date.now();
  t.clicar('abrir-preenchida');
  await aguardarAba(t, 9000);
  await espera(Math.max(0, 4500 - (Date.now() - t0Clique(t))));   // olha DEPOIS do init do site
  const L = linhas(t.aba().win);
  igual(L.map((x) => x.sobrenome + ' ' + x.doc), [
    'ADULTO UM 000.000.000-01', 'ADULTO DOIS 000.000.000-02',
    'CRIANCA SETE 000.000.000-03', 'CRIANCA QUATRO 000.000.000-04'
  ]);
  assert.ok(/^✅ Página da reserva aberta numa aba nova, com 4 de 4/.test(t.log()), t.log());
  assert.strictEqual(pendenteDe(t), null);
  igual(t.chamadas, []);
});

teste('site apaga de novo depois do 2º preenchimento → ⚠️ (não ✅), pendente fica e manda usar o favorito', async () => {
  // apaga aos 3,8 s (depois do 1º preenchimento) e aos 4,7 s (depois do 2º, ~4,4 s)
  const t = await pronto({ siteReal: false, abaLimpaEm: [3800, 4700] });
  t.clicar('abrir-preenchida');
  await aguardarAba(t, 9000);
  assert.ok(!/✅/.test(t.log()), 'disse ✅ com os campos vazios: ' + t.log());
  assert.ok(/^⚠️ /.test(t.log()) && /apagou/.test(t.log()), t.log());
  assert.ok(/Clique no favorito Reserva TudoAzul de novo NA PÁGINA QUE ABRIU/.test(t.log()), t.log());
  assert.ok(pendenteDe(t), 'o pendente tem que ficar para o favorito preencher lá');
  const aviso = t.aba().win.document.getElementById('azul-pax-aviso');
  assert.ok(aviso && /apagou/.test(aviso.textContent), aviso && aviso.textContent);
  igual(t.chamadas, []);
});

teste('plano B sem tarifa detectável na booking.aspx: preenche, mas avisa de qual tarifa eram os hóspedes', async () => {
  const t = montar({ paginaBooking: true, semRefs: true, pendente: pendente({ rotulo: 'Hotel Teste · Quarto Duplo' }) });
  await espera(0);
  igual(linhas(t.w).map((x) => x.sobrenome), ['ADULTO UM', 'ADULTO DOIS', 'CRIANCA SETE', 'CRIANCA QUATRO']);
  assert.ok(/não achei a tarifa desta página/i.test(t.log()) && /Hotel Teste · Quarto Duplo/.test(t.log()), t.log());
});

teste('pendente guarda o hotel/tarifa (só o rótulo, para o aviso)', async () => {
  const t = await pronto({ janela: 'bloqueada' });
  t.clicar('abrir-preenchida');
  const pend = pendenteDe(t);
  assert.ok(pend && typeof pend.rotulo === 'string' && pend.rotulo.length > 0, JSON.stringify(pend && pend.rotulo));
});

(async () => {
  let falhas = 0;
  console.log('JS do site na aba nova: ' + (SITE_REAL ? 'o real (bookingPaxes.min.js de 10/11/2026)' : 'o falso do harness'));
  for (const t of testes) {
    try { await t.fn(); console.log('ok   ' + t.nome); }
    catch (e) { falhas++; console.log('FAIL ' + t.nome + '\n     ' + String(e.stack || e).split('\n').slice(0, 8).join('\n     ')); }
  }
  console.log(`\n${testes.length - falhas}/${testes.length} ok`);
  process.exit(falhas ? 1 : 0);
})();
