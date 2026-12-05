#!/usr/bin/env node
/* v1.8.0: o painel num navegador de verdade, em viewport de celular. MC #503.
 *
 *   npm i --no-save playwright && npx playwright install webkit chromium
 *   node test/e2e_celular.js            (gera .github/screenshots/v1.8.0/*.png)
 *
 * Fora do `npm test`: precisa dos navegadores do Playwright. WebKit = o motor do
 * Safari do iPhone; Chromium = o do Chrome do Android. Emulação de dispositivo
 * do Playwright (viewport, DPR, toque, isMobile).
 *
 * 🔴 Nenhuma requisição sai daqui: TODA URL é respondida por page.route (a página
 * de resultados de mentira do harness, a booking.aspx de mentira com o JS falso
 * do site). Tem cadastro sintético (TESTE, CPF 0000000000n).
 *
 * O que confere, em cada aparelho:
 *   - painel dentro da tela (nada para fora à direita), sem rolagem horizontal
 *     dentro dele nem na página;
 *   - cada campo e botão dentro da largura do painel;
 *   - campos com fonte >= 16 px (sem zoom do Safari ao tocar);
 *   - tocar no campo não muda o zoom (visualViewport.scale);
 *   - ✕ e — com alvo >= 36 px;
 *   - o toque no "📝 Abrir a página da reserva preenchida" abre a aba no próprio
 *     toque e a aba sai preenchida (com o navegador mantendo as duas abas vivas).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { paginaResultadosHtml, bookingHtml, fixture, PESSOAS, SITE_FALSO, JQUERY } = require('./harness');

let pw;
try { pw = require('playwright'); }
catch (e) { console.log('pulei: falta o playwright (npm i --no-save playwright && npx playwright install webkit chromium)'); process.exit(0); }

const SRC = fs.readFileSync(path.join(__dirname, '..', process.env.E2E_SRC || 'src/azul_paxes_page2.js'), 'utf8');
const SHOTS = path.join(__dirname, '..', '.github', 'screenshots', 'v1.8.0');
const ORIGEM = 'https://www.azulviagens.com.br';
const RESULTADOS = ORIGEM + '/hotels/results.aspx?searchSessionID=705907';

const www = fixture('www_results_roomselector.json');
const vivo = fixture('tudoazul_roomselector_live.json');
const FX = fixture('www_taua_cache_item.json');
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

const scriptTag = (js) => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>';

function paginaResultados() {
  const item = JSON.parse(JSON.stringify(FX.item));
  const setup = `window.$jbe = { results: { options: { searchInfo: { searchSessionID: '705907' },
      config: { hasAllOptions: false } }, cache: { items: ${JSON.stringify({ [FX.uid]: item })} }, filters: {} } };
    localStorage.setItem('azulPaxPreset.v1', ${JSON.stringify(JSON.stringify(PRESET))});`;
  return paginaResultadosHtml({ barras: [BARRA] })
    .replace('<head></head>', '<head><meta name="viewport" content="width=device-width,initial-scale=1"></head>')
    .replace('</body>', scriptTag(JQUERY) + scriptTag(setup) + '</body>');
}

function paginaReserva(campos) {
  const setup = `window.$jbe = { booking1: { options: { data: ${JSON.stringify({ UID: campos.UID, optionID: campos.optionID })} } } };`;
  return '<!doctype html>' + bookingHtml([7, 4], '18/12/2026')
    .replace('<html><body>', '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>')
    .replace('</body>', scriptTag(JQUERY) + scriptTag(setup) + scriptTag(SITE_FALSO) + '</body>');
}

async function rotas(ctx, registro) {
  await ctx.route('**/*', async (route) => {
    const req = route.request();
    const u = req.url();
    registro.push(req.method() + ' ' + u);
    if (u.indexOf('/hotels/results.aspx') > -1) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: paginaResultados() });
    }
    if (u.indexOf('/hotels/booking.aspx') > -1 && req.method() === 'POST') {
      const campos = Object.fromEntries(new URLSearchParams(req.postData() || ''));
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: paginaReserva(campos) });
    }
    if (u === 'about:blank') return route.continue();
    return route.abort();        // 🔴 nada sai para a internet
  });
}

const APARELHOS = [
  { nome: 'iphone-13-webkit', motor: 'webkit', device: 'iPhone 13' },
  { nome: 'pixel-7-chromium', motor: 'chromium', device: 'Pixel 7' },
  { nome: 'iphone-se-webkit', motor: 'webkit', device: 'iPhone SE' }      // a tela mais estreita (375 px)
];

async function medir(page) {
  return page.evaluate(() => {
    const p = document.getElementById('azul-pax-panel');
    const r = p.getBoundingClientRect();
    const fora = [];
    p.querySelectorAll('input, select, button, textarea').forEach((el) => {
      const b = el.getBoundingClientRect();
      if (!b.width) return;
      if (b.left < r.left - 0.5 || b.right > r.right + 0.5) fora.push((el.getAttribute('data-f') || el.getAttribute('data-act') || el.tagName) + ' ' + Math.round(b.left) + '-' + Math.round(b.right));
    });
    const fontes = Array.prototype.map.call(p.querySelectorAll('input[data-f], select[data-f]'),
      (el) => parseFloat(getComputedStyle(el).fontSize));
    const alvo = (a) => { const b = p.querySelector('[data-act=' + a + ']').getBoundingClientRect(); return Math.min(b.width, b.height); };
    return {
      vw: window.innerWidth, painel: { left: r.left, right: r.right, width: r.width, height: r.height },
      rolagemPainel: p.scrollWidth - p.clientWidth,
      rolagemPagina: document.documentElement.scrollWidth - window.innerWidth,
      fora, fonteMin: Math.min.apply(null, fontes), alvoMin: Math.min(alvo('min'), alvo('close'))
    };
  });
}

async function rodar(ap, erros) {
  const tipo = pw[ap.motor];
  let browser;
  try { browser = await tipo.launch(); }
  catch (e) { erros.push(ap.nome + ': não abriu o ' + ap.motor + ' (' + String(e.message).split('\n')[0] + ')'); return; }
  const ctx = await browser.newContext(Object.assign({}, pw.devices[ap.device], { locale: 'pt-BR' }));
  const registro = [];
  await rotas(ctx, registro);
  const page = await ctx.newPage();
  const falhas = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  try {
    await page.goto(RESULTADOS);
    await page.evaluate(SRC);
    await page.waitForSelector('#azul-pax-panel select[data-f=pick]');
    await page.selectOption('#azul-pax-panel select[data-f=pick]', { index: 1 });
    await page.waitForSelector('#azul-pax-panel [data-act=abrir-preenchida]');
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, ap.nome + '-painel.png') });

    const m = await medir(page);
    ok(m.painel.left >= 0 && m.painel.right <= m.vw + 0.5, `painel fora da tela: ${JSON.stringify(m.painel)} vw=${m.vw}`);
    ok(m.painel.width >= m.vw - 20, `painel não ocupa a largura: ${m.painel.width} de ${m.vw}`);
    ok(m.rolagemPainel <= 0, 'rolagem horizontal dentro do painel: ' + m.rolagemPainel + ' px');
    ok(m.rolagemPagina <= 0, 'a página ganhou rolagem horizontal: ' + m.rolagemPagina + ' px');
    ok(!m.fora.length, 'elementos para fora do painel: ' + m.fora.join(', '));
    ok(m.fonteMin >= 16, 'campo com fonte < 16 px (o Safari dá zoom): ' + m.fonteMin);
    ok(m.alvoMin >= 36, '✕/— com alvo pequeno: ' + m.alvoMin);

    const escala0 = await page.evaluate(() => (window.visualViewport ? visualViewport.scale : 1));
    await page.tap('#azul-pax-panel input[data-f=name][data-i="0"]');
    await page.waitForTimeout(400);
    const escala1 = await page.evaluate(() => (window.visualViewport ? visualViewport.scale : 1));
    ok(escala1 === escala0, `zoom ao tocar no campo: ${escala0} → ${escala1}`);

    // rolar até o fim do painel (o botão do "📝" tem que dar para alcançar)
    await page.evaluate(() => { const p = document.getElementById('azul-pax-panel'); p.scrollTop = p.scrollHeight; });
    await page.screenshot({ path: path.join(SHOTS, ap.nome + '-acoes.png') });

    // 📝: aba nova no próprio toque, preenchida
    const [popup] = await Promise.all([
      ctx.waitForEvent('page', { timeout: 5000 }),
      page.tap('#azul-pax-panel [data-act=abrir-preenchida]')
    ]);
    const log1 = await page.textContent('#azul-pax-log');
    ok(/📱 No celular/.test(log1), 'sem o aviso de celular no log: ' + log1);
    await popup.waitForSelector('.js-booking-paxes-pax-row', { timeout: 10000 });
    // o painel vigia a aba de trás; no aparelho de verdade o navegador pode pausar
    // (é o que o 📱 avisa). Aqui as duas ficam vivas: espera o preenchimento.
    await popup.waitForFunction(() => {
      const el = document.querySelector('[name="pax-surname"]');
      return el && el.value === 'ADULTO UM';
    }, null, { timeout: 15000 }).catch(() => ok(false, 'a aba nova não foi preenchida'));
    await popup.waitForSelector('#azul-pax-aviso', { timeout: 5000 }).catch(() => ok(false, 'sem o aviso na aba nova'));
    const aviso = await popup.evaluate(() => {
      const b = document.getElementById('azul-pax-aviso');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { left: r.left, right: r.right, vw: window.innerWidth };
    });
    if (aviso) ok(aviso.left >= 0 && aviso.right <= aviso.vw + 0.5, 'aviso da aba nova fora da tela: ' + JSON.stringify(aviso));
    await popup.screenshot({ path: path.join(SHOTS, ap.nome + '-aba-preenchida.png') });

    // 🩺: no celular, o texto tem que dar para copiar mesmo sem clipboard
    await page.evaluate(() => { try { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); } catch (e) {} });
    await page.bringToFront();
    await page.tap('#azul-pax-panel [data-act=diag]');
    await page.waitForSelector('#azul-pax-panel [data-f=diag-texto]', { timeout: 3000 })
      .catch(() => ok(false, 'diagnóstico sem o campo para copiar'));
    await page.screenshot({ path: path.join(SHOTS, ap.nome + '-diagnostico.png') });

    const saiu = registro.filter((x) => !/azulviagens\.com\.br\/hotels\/(results|booking)\.aspx|about:blank/.test(x));
    ok(!saiu.length, 'requisição inesperada: ' + saiu.join(' | '));
  } catch (e) {
    falhas.push('quebrou: ' + String(e && e.message || e).split('\n')[0]);
  } finally {
    await browser.close();
  }
  console.log((falhas.length ? 'FAIL ' : 'ok   ') + ap.nome + (falhas.length ? '\n     ' + falhas.join('\n     ') : ''));
  falhas.forEach((f) => erros.push(ap.nome + ': ' + f));
}

(async () => {
  const erros = [];
  const so = process.env.E2E_SO;
  for (const ap of APARELHOS) {
    if (so && ap.nome.indexOf(so) < 0) continue;
    await rodar(ap, erros);
  }
  console.log(erros.length ? `\n${erros.length} problema(s)` : '\ntodos ok');
  process.exit(erros.length ? 1 : 0);
})();
