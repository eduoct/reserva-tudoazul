/* Página de resultados de mentira para rodar o painel offline.
 *
 * jsdom + jQuery 1.12.4 (a versão do site) + o script de verdade. Nenhuma
 * requisição sai daqui: `fetch` é trocado por um roteador local que responde
 * a consulta de CPF, o POST 1 (tela de reserva) e o POST 2 (action=book).
 *
 * Os dados de pessoa são sintéticos (nomes TESTE, CPF 0000000000n).
 */
'use strict';

const fs = require('fs');
const path = require('path');

function req(nome) {
  const caminhos = [nome, path.join(process.env.AZULTEST || '/tmp/azultest', 'node_modules', nome)];
  for (const c of caminhos) {
    try { return require(c); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  throw new Error(`falta o módulo ${nome}: rode "npm install" na raiz do repo`);
}

const { JSDOM, VirtualConsole } = req('jsdom');
const JQUERY = fs.readFileSync(require.resolve('jquery/dist/jquery.js', {
  paths: [process.cwd(), __dirname, path.join(process.env.AZULTEST || '/tmp/azultest')]
}), 'utf8');

const FIX = path.join(__dirname, 'fixtures');
const fixture = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));

const SRC_ATUAL = fs.readFileSync(path.join(__dirname, '..', 'src', 'azul_paxes_page2.js'), 'utf8');

// pessoas sintéticas — nascimento pensado para o check-in de 18/12/2026
const PESSOAS = {
  '00000000001': { Name: 'TESTE', LastName: 'ADULTO UM', BirthDate: '01/01/1980', identifierNoFFP: '',
                   Email: 'teste.um@example.invalid', Mobile: '11900000001', Nationality: 'BR' },
  '00000000002': { Name: 'TESTE', LastName: 'ADULTO DOIS', BirthDate: '02/02/1982', identifierNoFFP: '' },
  '00000000003': { Name: 'TESTE', LastName: 'CRIANCA SETE', BirthDate: '10/05/2019', identifierNoFFP: '' },   // 7 no check-in
  '00000000004': { Name: 'TESTE', LastName: 'CRIANCA QUATRO', BirthDate: '03/03/2022', identifierNoFFP: '' }, // 4 no check-in
  '00000000005': { Name: 'TESTE', LastName: 'CRIANCA CINCO', BirthDate: '01/06/2021', identifierNoFFP: '' }   // 5 no check-in
};

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

// seletor de quartos no formato do site (results_www.html do spike)
function roomSelectorHtml(o) {
  const quartos = o.dados;                       // JSON do data-room-selector-data
  const vivos = o.vivos || null;                 // {adults, children, ages:[...]} dos <select>
  const prefixo = o.searcher || 'hotel-searcher';
  const minAge = prefixo === 'trip-searcher' ? 2 : 0;
  const op = (v, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${v}</option>`;
  const faixa = (de, ate, sel) => { let h = ''; for (let i = de; i <= ate; i++) h += op(i, String(i) === String(sel)); return h; };
  const v = vivos || { adults: 2, children: 0, ages: [] };
  let idades = '';
  for (let i = 0; i < 9; i++) {
    idades += `<select id="rs-children-age-1-${i + 1}" class="form-control age js-pax-option" data-validate="age" ` +
              `data-min-age="${minAge}" data-max-age="17" data-pax-type-label="children">` +
              faixa(minAge, 17, v.ages[i] != null ? v.ages[i] : 5) + '</select>';
  }
  return `<div class="room-selector js-auto-form-param"${quartos ? ` data-room-selector-data="${esc(JSON.stringify(quartos))}"` : ''}>
    <label class="form-label floating-mode-label" for="${prefixo}-x_ctlRoomSelector-room-selector-button">Apartamentos</label>
    <button id="${prefixo}-x_ctlRoomSelector-room-selector-button" type="button" class="room-selector-button">1 Apartamentos</button>
    <div class="room-selector-box-container hidden"><fieldset class="room-selector-box">
      <select class="form-control nrooms">${faixa(1, 4, 1)}</select>
      <ul class="rooms-container"><li class="room"><div class="room-fields">
        <div class="passengers">
          <select class="form-control adults js-adults-selector">${faixa(1, 9, v.adults)}</select>
          <select class="form-control children js-children-selector">${faixa(0, 9, v.children)}</select>
        </div>
        <div class="passenger-info"><div class="children-info">
          <div class="ages js-children-ages">${idades}</div>
        </div></div>
      </div></li></ul>
    </fieldset></div>
  </div>`;
}

// Tela de reserva (booking.aspx) que o POST 1 devolve. Base REAL: o bloco de
// passageiros da booking.aspx do www de 13/08/2026 (fixtures/booking_form_www_2a.html,
// 2 adultos). As linhas de criança são cópia da linha de adulto com tipo/idade/
// títulos de criança — 🔴 sintéticas: o formulário real com criança só aparece
// logado (no tudoazul o POST 1 sem login devolve a caixa de login).
// `ajuste(linha, {tipo, idade, doc})` mexe numa linha (cenários hipotéticos).
const FORM_REAL = fs.readFileSync(path.join(FIX, 'booking_form_www_2a.html'), 'utf8');
function bookingHtml(idades, tripDate, ajuste) {
  const doc = new JSDOM('<!doctype html><html><body>' + FORM_REAL + '</body></html>').window.document;
  const room = doc.querySelector('.booking-paxes__room');
  const modelo = room.querySelector('.js-booking-paxes-pax-row');
  room.querySelectorAll('.js-booking-paxes-pax-row').forEach((r) => r.remove());
  const paxes = [[0, 30, 'Adulto 1'], [0, 30, 'Adulto 2']]
    .concat(idades.map((a, i) => [1, a, 'Criança ' + (i + 1)]));
  paxes.forEach(([tipo, idade, rot], i) => {
    const r = modelo.cloneNode(true);
    r.setAttribute('data-pax-row', String(i + 1));
    r.setAttribute('data-pax-type', String(tipo));
    r.setAttribute('data-pax-age', String(idade));
    r.setAttribute('data-pax-tripdate', tripDate);
    r.querySelector('.booking-paxes__pax-type').textContent = rot;
    if (tipo !== 0) {
      r.querySelector('[name=pax-treatment]').innerHTML =
        '<option value="MSTR">Criança (M)</option><option value="MISS">Criança (F)</option>';
    }
    if (ajuste) ajuste(r, { tipo, idade, doc });
    room.appendChild(r);
  });
  return '<html><body>' + doc.querySelector('.booking-data').outerHTML + '</body></html>';
}
const LOGIN_HTML = fs.readFileSync(path.join(FIX, 'booking_login_tudoazul.html'), 'utf8');

const ERRO_HTML = '<html><body><h1>Desculpe-nos, houve um erro</h1></body></html>';

/* Monta a página e roda o script.
 *   o.barras        lista de {dados, vivos, searcher}
 *   o.semPlugin     (sempre: não há $.fn.roomSelector no jsdom, a não ser o.plugin)
 *   o.plugin        função val() falsa para $.fn.roomSelector
 *   o.preset        padrão salvo (localStorage)
 *   o.post1Idades   idades das crianças na tela de reserva (null = sem formulário)
 *   o.post1Ajuste   função(linha, info) que mexe nas linhas do formulário do POST 1
 *   o.post1Login    POST 1 devolve a caixa de login (tudoazul sem sessão)
 *   o.post2         'ok' | 'erro'
 *   o.lookup        { cpf: 'ok' | 'erro' | 'demora' }
 *   o.url           URL da página
 *   o.src           fonte do script (default: o atual)
 *   o.paginaBooking  a página aberta é a booking.aspx com o formulário (modo form);
 *                   window.sendPost é trocado por um gravador (t.enviosForm)
 *   o.pendente      hóspedes guardados pelo painel (localStorage azulPaxPendente.v1)
 *   o.janela        v1.7.0 — window.open falso: 'ok' (abre a aba), 'bloqueada' (null).
 *                   A aba é um Proxy que começa em about:blank e, quando o formulário
 *                   do POST 1 é submetido com target = nome dela, vira a booking.aspx
 *                   (outro JSDOM, com jQuery próprio e o JS do site — ver paginaReserva)
 *   o.abaIdades     idades das crianças na booking.aspx da aba nova (default [7, 4])
 *   o.abaLogin      a aba nova recebe a caixa de login
 *   o.abaAjuste     ajuste(linha, info) nas linhas da aba nova
 *   o.siteReal      false = força o JS falso do site na aba nova
 *   o.abaLimpaEm    [ms, …] (com o JS falso): o init do site só roda aos ms[0] da
 *                   aba carregada e limpa os inputs dos pax de novo em cada ms seguinte
 *                   (init atrasado que apaga o que o painel já preencheu)
 *   o.confirmar     false = a pessoa clica "Cancelar" no confirm()
 *   o.semRefs       booking.aspx sem UID/optionID detectáveis ($jbe.booking1 ausente)
 * Toda submissão de <form> vai para t.submissoes (o jsdom não navega).
 */
// v1.8.0: celular simulado. jsdom não tem layout: aqui só se fixa o que o script
// lê da tela (innerWidth/innerHeight) e o que o matchMedia('(pointer: coarse)') diz.
function simularTela(w, o) {
  if (o.largura) {
    Object.defineProperty(w, 'innerWidth', { configurable: true, writable: true, value: o.largura });
    Object.defineProperty(w, 'innerHeight', { configurable: true, writable: true, value: o.altura || 760 });
  }
  if (o.toque != null) {
    w.matchMedia = (q) => ({ matches: !!o.toque && /pointer:\s*coarse/.test(q), media: q,
                             addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  }
  if (o.clipboard) Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: o.clipboard });
}

// HTML da página de resultados (ou da booking.aspx, `o.paginaBooking`) que o painel lê.
// v1.8.0: também usado pelo e2e_celular.js, no navegador de verdade.
function paginaResultadosHtml(o) {
  o = o || {};
  const fx = fixture('www_taua_cache_item.json');
  const opcoes = fx.item.availability.options.map((x) =>
    `<div class="result-option" data-option-id="${x.ID}"></div>`).join('');
  const corpo = o.paginaBooking
    ? bookingHtml(o.post1Idades || [7, 4], '18/12/2026', o.post1Ajuste).replace(/^<html><body>|<\/body><\/html>$/g, '')
    : `<div id="header">${(o.barras || []).map(roomSelectorHtml).join('\n')}</div>
    <div class="search-summary__paxes">1 Apartamentos 4 Hóspedes</div>
    <div class="results-list"><div class="result" data-uid="${fx.uid}">${opcoes}</div></div>`;
  return `<!doctype html><html><head></head><body>
    ${corpo}
  </body></html>`;
}

function montar(o) {
  o = o || {};
  const fx = fixture('www_taua_cache_item.json');
  const html = paginaResultadosHtml(o);

  const logs = [];
  const vc = new VirtualConsole();
  vc.on('log', (...a) => logs.push(a.join(' ')));
  vc.on('error', () => {});
  vc.on('warn', () => {});
  vc.on('jsdomError', () => {});                 // navegação (location.href = …) não existe no jsdom

  const dom = new JSDOM(html, {
    url: o.url || (o.paginaBooking
      ? 'https://www.azulviagens.com.br/hotels/booking.aspx?searchSessionID=705907&hashParams=x'
      : 'https://www.azulviagens.com.br/hotels/results.aspx?searchSessionID=705907'),
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  const w = dom.window;
  w.eval(JQUERY);
  // jsdom (nwsapi) não entende `[class*="cookie" i]`; o Chrome entende. Só aqui,
  // no teste: se o seletor com flag `i` quebrar, tenta sem o flag.
  const findOrig = w.jQuery.find;
  const findCalco = function (sel) {
    try { return findOrig.apply(this, arguments); }
    catch (e) {
      if (typeof sel !== 'string' || !/ i\]/.test(sel)) throw e;
      const args = Array.prototype.slice.call(arguments);
      args[0] = sel.replace(/ i\]/g, ']');
      return findOrig.apply(this, args);
    }
  };
  Object.keys(findOrig).forEach((k) => { findCalco[k] = findOrig[k]; });
  w.jQuery.find = findCalco;
  if (o.plugin) w.jQuery.fn.roomSelector = function (m) { return m === 'val' ? o.plugin.call(this) : undefined; };

  const dist = o.dist || fx.item.availability.distribution;
  const item = JSON.parse(JSON.stringify(fx.item));
  item.availability.distribution = dist;
  w.$jbe = {
    results: {
      options: { searchInfo: { searchSessionID: '705907' }, config: { hasAllOptions: false } },
      cache: { items: { [fx.uid]: item } },
      filters: {}
    }
  };
  if (o.paginaBooking && !o.semRefs) {
    const op = fx.item.availability.options[0];
    w.$jbe.booking1 = { options: { data: { UID: fx.uid, optionID: op.ID } } };
  }
  const enviosForm = [];
  if (o.paginaBooking) {
    w.sendPost = (url, params) => enviosForm.push({ url, params: JSON.parse(JSON.stringify(params)) });
  }
  if (o.preset) w.localStorage.setItem('azulPaxPreset.v1', JSON.stringify(o.preset));
  if (o.pendente) w.localStorage.setItem('azulPaxPendente.v1', JSON.stringify(o.pendente));

  // v1.7.0: <form>.submit() gravado; window.open devolve a aba falsa
  const submissoes = [];
  const abertas = [];
  let aba = null;
  w.HTMLFormElement.prototype.submit = function () {
    const campos = {};
    Array.prototype.forEach.call(this.elements, (e) => { if (e.name) campos[e.name] = e.value; });
    const s = { action: this.action, method: String(this.method).toUpperCase(), target: this.target, campos };
    submissoes.push(s);
    if (aba && this.target === aba.nome) setTimeout(() => aba.carregar(s), 30);
  };
  if (o.janela) {
    w.open = function (url, nome) {
      abertas.push({ url, nome });
      if (o.janela === 'bloqueada') return null;
      aba = abaFalsa(nome, o, vc);
      return aba.proxy;
    };
  }

  const chamadas = [];
  const alertas = [];
  w.alert = (m) => alertas.push(m);
  const confirmados = [];
  w.confirm = (m) => { confirmados.push(m); return o.confirmar !== false; };
  w.fetch = function (url, init) {
    init = init || {};
    const u = String(url);
    const body = String(init.body || '');
    chamadas.push({ url: u, method: init.method || 'GET', body });
    const resp = (status, texto, urlFinal) => Promise.resolve({
      ok: status >= 200 && status < 300, status, url: urlFinal || ('https://www.azulviagens.com.br' + u),
      text: () => Promise.resolve(texto)
    });
    if (u.indexOf('getHolderInfo.ashx') > -1) {
      const id = /[?&]id=(\d+)/.exec(u)[1];
      const modo = (o.lookup || {})[id] || 'ok';
      if (modo === 'erro') return resp(500, 'erro');
      if (modo === 'demora') {
        return new Promise((_, rej) => setTimeout(() => rej(new Error('rede caiu')), 900));
      }
      const p = PESSOAS[id];
      return resp(200, JSON.stringify(p || { ErrorData: 'x' }));
    }
    if (u.indexOf('/hotels/booking.aspx') > -1 && body.indexOf('action=book') < 0) {
      if (o.post1Login) return resp(200, LOGIN_HTML);
      if (o.post1Idades === null) return resp(200, '<html><body><div class="booking-warning__content">Pontos insuficientes</div></body></html>');
      return resp(200, bookingHtml(o.post1Idades || [7, 4], '18/12/2026', o.post1Ajuste));
    }
    if (u.indexOf('/hotels/booking.aspx') > -1) {
      if (o.post2 === 'erro') return resp(500, ERRO_HTML);
      return resp(200, '<html><body>confirmação</body></html>',
                  'https://www.azulviagens.com.br/hotels/confirmBooking.aspx?x=1');
    }
    return Promise.reject(new Error('requisição inesperada no teste: ' + u));
  };

  simularTela(w, o);
  w.eval(o.src || SRC_ATUAL);
  const api = w.__azulPax;
  const panel = w.document.getElementById('azul-pax-panel');
  return {
    w, api, chamadas, alertas, logs, panel, enviosForm, submissoes, abertas,
    aba: () => aba,
    confirmados,
    log: () => (panel.querySelector('#azul-pax-log') || {}).textContent || '',
    post1: () => chamadas.filter((c) => c.url.indexOf('booking.aspx') > -1 && c.body.indexOf('action=book') < 0),
    post2: () => chamadas.filter((c) => c.url.indexOf('booking.aspx') > -1 && c.body.indexOf('action=book') > -1),
    bookingPaxes: function () {
      const p2 = this.post2()[0];
      if (!p2) return null;
      const m = /(?:^|&)bookingPaxes=([^&]*)/.exec(p2.body);
      return JSON.parse(decodeURIComponent(m[1]));
    },
    // corpo do POST 2 como objeto (chave → valor), na ordem em que foi
    post2Params: function () {
      const p2 = this.post2()[0];
      if (!p2) return null;
      const out = {};
      p2.body.split('&').forEach((kv) => {
        const i = kv.indexOf('=');
        out[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
      });
      return out;
    },
    // escolhe a tarifa pelo dropdown do painel, como a pessoa faz
    escolher: function (rotulo) {
      const sel = panel.querySelector('select[data-f=pick]');
      const opt = Array.prototype.find.call(sel.options, (x) => x.textContent.indexOf(rotulo || 'Superior · Full Board') === 0);
      sel.value = opt.value;
      sel.dispatchEvent(new w.Event('change', { bubbles: true }));
    },
    digitar: function (i, campo, valor) {
      const el = panel.querySelector(`[data-f=${campo}][data-i="${i}"]`);
      el.value = valor;
      el.dispatchEvent(new w.Event('input', { bubbles: true }));
      el.dispatchEvent(new w.Event('change', { bubbles: true }));
    },
    clicar: function (act) {
      panel.querySelector(`[data-act=${act}]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    }
  };
}

// ── v1.7.0: a aba nova ──
// JS do site salvo na workspace (o mesmo que o test_post2_formulario usa)
function jsDoSite() {
  const dir = process.env.AZUL_SITE_JS || '/home/clawdbot/.openclaw/workspace/projects/azul-hoteis-monitor';
  const bp = path.join(dir, 'consultas', '2026-11-10-booking-criancas', 'js_bookingPaxes.min.js');
  return fs.existsSync(bp) ? fs.readFileSync(bp, 'utf8') : null;
}

// Sem o JS real: o mínimo do bookingPaxes.min.js que importa aqui, copiado do
// comportamento dele — o change do tipo de documento APAGA o número se vier sem o
// 2º argumento e esconde a linha extra com CPF; o init limpa os inputs dos pax.
const SITE_FALSO = `(function (a) {
  a('.js-booking-paxes__is-quotation--checkbox').on('change', function () {
    a('.js-booking-paxes-pax-row').find('input').val('');
  }).trigger('change');
  a('.js-pax-idTDC').on('change', function (e, n) {
    var row = a(this).closest('.js-booking-paxes-pax-row');
    var doc = row.find('[name=pax-document-number]');
    if (!n) doc.val('');
    var extra = row.find('.booking-paxes__pax-fields-row--extra-fields');
    if (a(this).val() === '4') { extra.hide(); doc.attr('data-validate', '4'); } else { extra.show(); }
  });
  a('.js-booking-paxes--validate-document').on('click', function (e) { e.preventDefault(); });
  window.$jbe.bookingPaxes = { falso: true };
  a('[name=pax-idTDC]').trigger('change', [true]);
})(jQuery);`;

// a booking.aspx da aba nova: jQuery próprio + JS do site + gravador de eventos
function paginaReserva(o, vc, campos) {
  const html = o.abaLogin
    ? LOGIN_HTML
    : bookingHtml(o.abaIdades || [7, 4], '18/12/2026', o.abaAjuste);
  const dom = new JSDOM('<!doctype html>' + html, {
    url: 'https://www.azulviagens.com.br/hotels/booking.aspx?searchSessionID=705907&hashParams=x',
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc
  });
  const w = dom.window;
  simularTela(w, o);
  w.eval(JQUERY);
  w.$jbe = { booking1: { options: { data: { UID: campos.UID, optionID: campos.optionID } } } };
  w.__eventos = [];
  w.__fetch = [];
  w.fetch = (u) => { w.__fetch.push(String(u)); return Promise.reject(new Error('a aba nova não devia pedir nada')); };
  w.jQuery.ajax = (opts) => { w.__fetch.push('ajax ' + (opts && opts.url)); return w.jQuery.Deferred().promise(); };
  if (o.abaLogin) return w;
  const real = o.siteReal === false ? null : jsDoSite();
  if (real) {
    w.setMask = function () {};
    w.addMask = function () {};
    w.jQuery.fn.validate = function () { return true; };
    w.jQuery.i18n = { get: (k) => k };
    w.eval(real);
  } else if (o.abaLimpaEm && o.abaLimpaEm.length) {
    // init do site atrasado: o painel cansa de esperar ($jbe.bookingPaxes) e preenche antes
    const [primeiro, ...depois] = o.abaLimpaEm;
    setTimeout(() => w.eval(SITE_FALSO), primeiro);
    depois.forEach((ms) => setTimeout(() => w.jQuery('.js-booking-paxes-pax-row').find('input').val(''), ms));
  } else {
    w.eval(SITE_FALSO);
  }
  w.__siteReal = !!real;
  // gravador: o que chega aos handlers do jQuery DESTA página (delegado no document)
  const $ = w.jQuery;
  $(w.document).on('change', ':input', function () { w.__eventos.push('change:' + this.name); });
  $(w.document).on('blur', ':input', function () { w.__eventos.push('blur:' + this.name); });
  $(w.document).on('click', '.js-booking-paxes--validate-document, .js-add-to-basket', function () {
    w.__eventos.push('clique-proibido:' + this.className);
  });
  return w;
}

function abaFalsa(nome, o, vc) {
  let atual = new JSDOM('<!doctype html><html><head></head><body></body></html>',
    { url: 'about:blank', virtualConsole: vc }).window;
  const ctl = {
    nome,
    fechada: false,
    carregamentos: [],
    get win() { return atual; },
    carregar(s) {
      ctl.carregamentos.push(s);
      atual = paginaReserva(o, vc, s.campos);
    },
    proxy: new Proxy({}, {
      get(_, k) {
        if (k === 'closed') return ctl.fechada;
        return atual[k];
      }
    })
  };
  return ctl;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { simularTela, paginaResultadosHtml, SITE_FALSO, montar, fixture, espera, PESSOAS, roomSelectorHtml, bookingHtml, JSDOM, JQUERY, jsDoSite };
