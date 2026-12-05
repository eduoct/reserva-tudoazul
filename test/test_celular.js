#!/usr/bin/env node
/* v1.8.0: o painel no celular (iPhone Safari / Chrome Android). MC #503.
 *
 *   npm test        (ou: node test/test_celular.js)
 *
 * jsdom não tem layout. O que se testa aqui é o que o script decide a partir da
 * tela (innerWidth, matchMedia('(pointer: coarse)')): posição e largura do
 * painel, fonte de 16 px nos campos no toque (sem zoom do Safari), campos que
 * encolhem na linha (min-width:0), botões que quebram linha, arrastar com Pointer
 * Events (e não arrastar no celular em pé), diagnóstico sem console e o aviso do
 * "📝 Abrir a página" no celular. O teste visual de verdade, em viewport de
 * celular no WebKit e no Chromium, é o test/e2e_celular.js (fora do npm test:
 * precisa do Playwright com os navegadores baixados).
 */
'use strict';

const assert = require('assert');
const { montar, fixture, espera, PESSOAS } = require('./harness');

const www = fixture('www_results_roomselector.json');
const vivo = fixture('tudoazul_roomselector_live.json');
const BARRA = {
  dados: JSON.parse(www.roomSelectors[0].data),
  vivos: { adults: 2, children: +vivo.step2.childVal, ages: vivo.step2.ageVals.map(Number) }
};
function pessoa(cpf, tipo) {
  const p = PESSOAS[cpf];
  return { type: tipo, doc: cpf, docKind: 'cpf', name: p.Name, surname: p.LastName,
           birthday: p.BirthDate, treatment: tipo === '0' ? 'MR' : 'MSTR', ffp: '' };
}
const PRESET = [pessoa('00000000001', '0'), pessoa('00000000002', '0'),
                pessoa('00000000003', '1'), pessoa('00000000004', '1')];

const IPHONE = { largura: 390, altura: 844, toque: true };
const ANDROID = { largura: 412, altura: 915, toque: true };
const PC = { largura: 1280, altura: 800, toque: false };

const testes = [];
const teste = (nome, fn) => testes.push({ nome, fn });

async function pronto(o) {
  const t = montar(Object.assign({ barras: [BARRA], preset: PRESET, janela: 'ok' }, o || {}));
  await espera(0);
  t.escolher();
  return t;
}
const estilo = (el) => el.style;
const campos = (t) => Array.prototype.slice.call(t.panel.querySelectorAll('input[data-f], select[data-f]'));
const cabecalho = (t) => t.panel.querySelector('[data-act=drag]');

function ponteiro(w, tipo, alvo, x, y) {
  const Ev = w.PointerEvent || w.MouseEvent;
  const nome = w.PointerEvent ? 'pointer' + tipo : 'mouse' + tipo;
  alvo.dispatchEvent(new Ev(nome, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
}

teste('computador: 410 px no canto direito, campos sem fonte forçada', async () => {
  const t = await pronto(PC);
  const s = estilo(t.panel);
  assert.strictEqual(s.width, '410px');
  assert.strictEqual(s.right, '12px');
  assert.strictEqual(s.top, '12px');
  assert.ok(campos(t).length > 5);
  campos(t).forEach((c) => {
    assert.notStrictEqual(c.style.fontSize, '16px', c.outerHTML.slice(0, 80));
    assert.strictEqual(c.style.minWidth, '0px', 'campo sem min-width:0 vaza da linha: ' + c.outerHTML.slice(0, 80));
  });
  assert.ok(/touch-action:\s*none/.test(cabecalho(t).getAttribute('style')), 'cabeçalho do PC arrasta no toque também');
});

teste('iPhone (390 px, toque): painel na largura da tela, 8 px de margem, sem largura fixa', async () => {
  const t = await pronto(IPHONE);
  const s = estilo(t.panel);
  assert.strictEqual(s.left, '8px');
  assert.strictEqual(s.right, '8px');
  assert.strictEqual(s.width, 'auto');
  assert.ok(/100d?vh/.test(s.maxHeight), 'max-height pela altura visível: ' + s.maxHeight);
  assert.ok(!/410px/.test(t.panel.getAttribute('style')), t.panel.getAttribute('style'));
  assert.ok(t.api.state.estreita);
});

teste('iPhone: campos com 16 px (o Safari não dá zoom ao tocar) e min-width:0', async () => {
  const t = await pronto(IPHONE);
  campos(t).forEach((c) => {
    assert.strictEqual(c.style.fontSize, '16px', c.outerHTML.slice(0, 80));
    assert.strictEqual(c.style.minWidth, '0px', c.outerHTML.slice(0, 80));
  });
});

teste('Android (412 px): botões de ação quebram linha e o ✕/— têm alvo de 36 px', async () => {
  const t = await pronto(ANDROID);
  const enviar = t.panel.querySelector('[data-act=send]');
  const abrir = t.panel.querySelector('[data-act=abrir-preenchida]');
  assert.ok(enviar && abrir);
  assert.strictEqual(enviar.parentNode, abrir.parentNode);
  assert.strictEqual(enviar.parentNode.style.flexWrap, 'wrap');
  assert.ok(/150px/.test(enviar.style.flex) && /150px/.test(abrir.style.flex), enviar.style.flex + ' | ' + abrir.style.flex);
  ['min', 'close'].forEach((a) => {
    const b = t.panel.querySelector('[data-act=' + a + ']');
    assert.strictEqual(b.style.minWidth, '36px');
    assert.strictEqual(b.style.minHeight, '36px');
  });
  assert.strictEqual(t.panel.querySelector('[data-act=lookup-all]').parentNode.style.flexWrap, 'wrap');
});

teste('girar o celular (resize): deitado vira o painel de 410 px; em pé volta à largura toda', async () => {
  const t = await pronto(IPHONE);
  t.w.innerWidth = 844;
  t.w.dispatchEvent(new t.w.Event('resize'));
  assert.strictEqual(t.panel.style.width, '410px');
  assert.strictEqual(t.panel.style.left, 'auto');
  t.w.innerWidth = 390;
  t.w.dispatchEvent(new t.w.Event('orientationchange'));
  assert.strictEqual(t.panel.style.width, 'auto');
  assert.strictEqual(t.panel.style.left, '8px');
});

teste('janela estreita no PC (420 px) não estoura: usa a largura toda também', async () => {
  const t = await pronto({ largura: 420, toque: false });
  assert.strictEqual(t.panel.style.width, 'auto');
  assert.ok(!/410px/.test(t.panel.getAttribute('style')));
});

teste('minimizar no celular: só o cabeçalho, 260 px no canto', async () => {
  const t = await pronto(IPHONE);
  t.clicar('min');
  await espera(0);
  assert.strictEqual(t.panel.style.width, '260px');
  assert.strictEqual(t.panel.style.left, 'auto');
  assert.ok(!t.panel.querySelector('[data-act=send]'));
  t.clicar('min');
  await espera(0);
  assert.strictEqual(t.panel.style.width, 'auto');
});

teste('arrastar no PC com Pointer Events (mouse, dedo ou caneta)', async () => {
  const t = await pronto(PC);
  ponteiro(t.w, 'down', cabecalho(t), 10, 10);   // jsdom: getBoundingClientRect() = 0
  ponteiro(t.w, 'move', t.w.document, 600, 200);
  ponteiro(t.w, 'up', t.w.document, 600, 200);
  assert.strictEqual(t.panel.style.right, 'auto');
  assert.ok(parseInt(t.panel.style.left, 10) > 0 && parseInt(t.panel.style.top, 10) > 0,
            t.panel.style.left + ',' + t.panel.style.top);
  // depois de solto, mexer o ponteiro não move mais
  const antes = t.panel.style.left;
  ponteiro(t.w, 'move', t.w.document, 100, 100);
  assert.strictEqual(t.panel.style.left, antes);
  // resize não joga o painel arrastado de volta ao canto
  t.w.dispatchEvent(new t.w.Event('resize'));
  assert.strictEqual(t.panel.style.left, antes);
});

teste('arrastar pelo título (filho do cabeçalho) também funciona', async () => {
  const t = await pronto(PC);
  ponteiro(t.w, 'down', cabecalho(t).querySelector('strong'), 1000, 20);
  ponteiro(t.w, 'move', t.w.document, 500, 300);
  ponteiro(t.w, 'up', t.w.document, 500, 300);
  assert.strictEqual(t.panel.style.right, 'auto');
});

teste('celular em pé não arrasta (o gesto rola o painel)', async () => {
  const t = await pronto(IPHONE);
  ponteiro(t.w, 'down', cabecalho(t), 200, 20);
  ponteiro(t.w, 'move', t.w.document, 100, 300);
  assert.strictEqual(t.panel.style.left, '8px');
  assert.strictEqual(t.panel.style.top, '8px');
  assert.ok(!/touch-action:\s*none/.test(cabecalho(t).getAttribute('style')));
});

teste('🩺 sem clipboard (celular sem console): diagnóstico num campo para copiar, com tela e toque', async () => {
  const t = await pronto(Object.assign({ clipboard: undefined }, IPHONE));
  Object.defineProperty(t.w.navigator, 'clipboard', { configurable: true, value: undefined });
  t.clicar('diag');
  await espera(10);
  const ta = t.panel.querySelector('[data-f=diag-texto]');
  assert.ok(ta, 'sem o campo de texto: ' + t.log());
  assert.ok(/tela: 390x844 · toque: sim · painel: celular/.test(ta.value), ta.value);
  assert.ok(!/00000000001|ADULTO/.test(ta.value), 'diagnóstico com dado pessoal');
  assert.ok(!/console \(F12\)/.test(t.log()), t.log());
});

teste('🩺 clipboard recusado (Safari sem permissão): cai no campo para copiar', async () => {
  const t = await pronto(Object.assign({ clipboard: { writeText: () => Promise.reject(new Error('NotAllowedError')) } }, IPHONE));
  t.clicar('diag');
  await espera(20);
  assert.ok(t.panel.querySelector('[data-f=diag-texto]'), t.log());
  assert.ok(/não consegui copiar sozinho/.test(t.log()), t.log());
});

teste('🩺 clipboard ok: só diz que copiou, sem campo', async () => {
  let copiado = '';
  const t = await pronto(Object.assign({ clipboard: { writeText: (x) => { copiado = x; return Promise.resolve(); } } }, PC));
  t.clicar('diag');
  await espera(20);
  assert.ok(/diagnóstico copiado/.test(t.log()), t.log());
  assert.ok(!t.panel.querySelector('[data-f=diag-texto]'));
  assert.ok(/painel: canto direito/.test(copiado), copiado);
});

async function aguardarAba(t, ms) {
  const fim = Date.now() + (ms || 6000);
  while (Date.now() < fim) {
    if (!t.api.state.abrindo) return;
    await espera(100);
  }
  throw new Error('o painel não terminou de abrir a aba: ' + t.log());
}

teste('📝 no celular: avisa que a aba pode pausar e manda tocar no favorito; preenche igual', async () => {
  const t = await pronto(Object.assign({ siteReal: false }, IPHONE));
  t.clicar('abrir-preenchida');
  assert.strictEqual(t.abertas.length, 1, 'abriu a aba no mesmo clique');
  assert.ok(/📱 No celular/.test(t.log()) && /toque no favorito Reserva TudoAzul NELA/.test(t.log()), t.log());
  await aguardarAba(t, 9000);
  const aba = t.aba().win;
  const sobrenomes = Array.prototype.map.call(aba.document.querySelectorAll('[name="pax-surname"]'), (e) => e.value);
  assert.ok(sobrenomes.indexOf('ADULTO UM') > -1, JSON.stringify(sobrenomes));
  const aviso = aba.document.getElementById('azul-pax-aviso');
  assert.ok(aviso, 'sem aviso na aba nova');
  assert.strictEqual(aviso.style.left, '8px', 'aviso da aba nova no celular tem que ocupar a largura');
  assert.strictEqual(aviso.style.right, '8px');
  assert.strictEqual(aviso.style.maxWidth, '');
  assert.deepStrictEqual(t.chamadas, []);
});

teste('📝 no PC: sem o aviso de celular; aviso da aba nova no canto (360 px)', async () => {
  const t = await pronto(Object.assign({ siteReal: false }, PC));
  t.clicar('abrir-preenchida');
  assert.ok(!/📱/.test(t.log()), t.log());
  await aguardarAba(t, 9000);
  const aviso = t.aba().win.document.getElementById('azul-pax-aviso');
  assert.ok(aviso);
  assert.strictEqual(aviso.style.maxWidth, '360px');
});

teste('booking.aspx no celular (plano B do favorito): painel também na largura da tela', async () => {
  const t = montar(Object.assign({ paginaBooking: true }, IPHONE));
  await espera(0);
  assert.strictEqual(t.panel.style.width, 'auto');
  assert.strictEqual(t.panel.style.left, '8px');
});

(async () => {
  let falhas = 0;
  for (const t of testes) {
    try { await t.fn(); console.log('ok   ' + t.nome); }
    catch (e) { falhas++; console.log('FAIL ' + t.nome + '\n     ' + String(e.stack || e).split('\n').slice(0, 8).join('\n     ')); }
  }
  console.log(`\n${testes.length - falhas}/${testes.length} ok`);
  process.exit(falhas ? 1 : 0);
})();
