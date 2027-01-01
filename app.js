{
const { PRAIAS, num, montar, periodo, melhorJanela, ateQuando, luaNoCeu, dia, hm, hora, lua } = Calc;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const n1 = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const agora = () => Date.now() / 1000;
const ler = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const DADOS = 'pesca.dados.v2', DIARIO = 'pesca.diario.v1';
let praias = [], baixado = 0, diaSel = null, aberta = null, buscando = false, modo = ler('pesca.modo', 'noite') === 'dia' ? 'dia' : 'noite';

// ---------- Dados ----------
const lista = f => PRAIAS.map(f).join(',');
const COMUM = 'timezone=America%2FSao_Paulo&timeformat=unixtime&past_days=1&forecast_days=8';
const URL_MAR = `https://marine-api.open-meteo.com/v1/marine?latitude=${lista(p => p.mar[0])}&longitude=${lista(p => p.mar[1])}&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature,sea_level_height_msl&cell_selection=sea&${COMUM}`;
const URL_TEMPO = `https://api.open-meteo.com/v1/forecast?latitude=${lista(p => p.lat)}&longitude=${lista(p => p.lon)}&hourly=temperature_2m,precipitation,precipitation_probability,pressure_msl,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m&daily=sunrise,sunset&${COMUM}`;

async function pegar(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { servico: true });
    const j = await r.json();
    if (!Array.isArray(j) || j.length !== PRAIAS.length) throw Error('resposta inesperada');
    return j;
  } finally { clearTimeout(t); }
}
function usar(d) {
  praias = PRAIAS.map((p, i) => montar(p, d.mar[i], d.tempo[i]));
  baixado = d.em;
}
async function atualizar() {
  if (buscando) return;
  buscando = true; $('atualizar').disabled = true; $('atualizar').textContent = 'Buscando…';
  let erro = false;
  try {
    const [mar, tempo] = await Promise.all([pegar(URL_MAR), pegar(URL_TEMPO)]);
    const d = { em: agora(), mar, tempo };
    usar(d); gravar(DADOS, d);
  } catch (e) { console.error(e); erro = e.servico ? 'servico' : 'rede'; }
  buscando = false; $('atualizar').disabled = false; $('atualizar').textContent = 'Atualizar';
  desenhar(erro);
}

// ---------- Textos ----------
const rosa = g => ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'][Math.round(g / 45) % 8];
const nivel = n => n >= 8 ? [4, 'Muito bom'] : n >= 6.5 ? [3, 'Bom'] : n >= 5 ? [2, 'Regular'] : [1, 'Fraco'];
const txMare = m => !m ? 'sem dado' : m.parada ? 'quase parada' : m.sobe ? 'enchendo' : 'vazando';
const txVento = v => v < 12 ? 'vento fraco' : v < 22 ? 'vento moderado' : v < 32 ? 'vento forte' : 'vento muito forte';
const txOnda = o => o < .4 ? 'mar parado' : o < .8 ? 'mar calmo' : o < 1.5 ? 'mar mexido' : o < 2.2 ? 'mar agitado' : 'mar grande';
function motivo(j) {
  const x = j.horas[Math.floor(j.horas.length / 2)];
  const p = [x.mare && 'maré ' + txMare(x.mare), txVento(x.vento), txOnda(x.onda)].filter(Boolean).join(', ');
  return p[0].toUpperCase() + p.slice(1);
}
const curta = h => h === 0 ? 'meia-noite' : h + 'h';
const as = h => h === 0 ? 'à meia-noite' : h === 1 ? 'à 1h' : `às ${h}h`;
const das = h => h === 0 ? 'da meia-noite' : h === 1 ? 'da 1h' : `das ${h}h`;
const faixa = j => `${das(hora(j.ini))} ${as(hora(j.fim))}`;
const faixaCurta = j => `${curta(hora(j.ini))} ${as(hora(j.fim))}`;
function nomeDia(d, curto) {
  const hoje = dia(agora());
  if (d < hoje) return curto ? 'Agora' : 'Esta noite'; // passou da meia-noite e a pescaria continua
  const s = d === hoje ? 'Hoje' : d === dia(agora() + 86400) ? 'Amanhã' : new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: curto ? 'short' : 'long' }).format(new Date(d + 'T12:00Z')).replace('.', '');
  return s[0].toUpperCase() + s.slice(1) + (curto || modo === 'dia' ? '' : ' à noite');
}
const diaMes = d => d.slice(8) + '/' + d.slice(5, 7);
const doPer = (p, d) => periodo(p.horas, d, modo);
const diasDisp = () => [...new Set(praias[0].horas.map(x => dia(x.t)))].filter(d => { const h = doPer(praias[0], d); return h.length && h[h.length - 1].t + 3600 > agora(); });
const ranking = d => praias.map(p => ({ ...p, j: melhorJanela(doPer(p, d), agora()) })).sort((a, b) => (b.j?.nota ?? -1) - (a.j?.nota ?? -1));
const vale = n => n >= 6.5 ? 'Vale a pena ir' : n >= 5 ? 'Dá pra tentar' : 'Não compensa muito';
function ficar(p, d, j) {
  if (j.nota < 5) return '';
  const q = ateQuando(doPer(p, d), j), fim = modo === 'dia' ? 'até o fim da tarde' : 'até amanhecer';
  return q ? `Depois ${das(hora(q.t))}, ${q.motivo}.` : `Dá pra ficar ${fim}.`;
}
function avisos(hs) {
  const a = [];
  const m = hs.filter(x => x.alerta).sort((a, b) => b.ondaMar - a.ondaMar)[0];
  if (m) a.push(['Ondulação grande', `Ondulação grande: até ${n1(m.ondaMar)} m em mar aberto${num(m.periodo) ? `, com ${Math.round(m.periodo)} segundos entre as ondas` : ''}. Pode vir onda bem maior que as outras e alcançar o alto da pedra.`]);
  const r = hs.find(x => x.raio);
  if (r) a.push(['Chance de raio', `Previsão de trovoada por volta ${das(hora(r.t))}. Vara de pesca atrai raio.`]);
  return a;
}
const restante = (p, d) => doPer(p, d).filter(x => x.t + 3600 > agora());

// ---------- Tela das praias ----------
function desenhar(erro) {
  const velho = (agora() - baixado) / 3600, est = $('estado');
  est.classList.toggle('ruim', !!erro || (!!baixado && velho > 6));
  const ds = praias.length ? diasDisp() : [];
  if (!ds.length) {
    est.textContent = erro === 'servico' ? 'O serviço de previsão não respondeu. Tente de novo mais tarde.' : erro ? 'Não consegui buscar os dados. Veja se o celular está com internet e toque em Atualizar.' : '';
    $('destaque').innerHTML = `<p>${erro ? 'Sem dados no momento.' : 'Buscando as condições do mar…'}</p>`;
    $('dias').innerHTML = $('lista').innerHTML = ''; $('detalhe').hidden = true; $('lista').hidden = false; aberta = null;
    return;
  }
  const quando = (dia(baixado) === dia(agora()) ? 'hoje' : diaMes(dia(baixado))) + ' às ' + hm(baixado);
  est.textContent = erro ? `${erro === 'servico' ? 'O serviço de previsão não respondeu.' : 'Sem conexão agora.'} Mostrando os dados de ${quando}.` : `Atualizado ${quando}`;
  if (!ds.includes(diaSel)) diaSel = ds[0];
  for (const b of document.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === modo);
  $('dias').innerHTML = ds.map(d => `<button type="button" data-dia="${d}" aria-pressed="${d === diaSel}">${nomeDia(d, 1)}<small>${diaMes(d)}</small></button>`).join('');
  const rk = ranking(diaSel), top = rk[0];
  $('destaque').innerHTML = top.j
    ? `<p>${nomeDia(diaSel)}</p><span class="n" aria-label="Nota ${n1(top.j.nota)} de 10">${n1(top.j.nota)}<small>de 10</small></span><p class="q">${vale(top.j.nota)}</p><h2>${top.praia.nome}, ${faixa(top.j)}</h2><p>${motivo(top.j)}. ${ficar(top, diaSel, top.j)}</p>${avisos(restante(top, diaSel)).map(a => `<p class="alerta">${a[1]}</p>`).join('')}`
    : `<p>${nomeDia(diaSel)}: sem dados suficientes pra dar nota.</p>`;
  $('lista').innerHTML = rk.map(p => {
    const c = p.praia.cidade === 'Florianópolis' ? '' : p.praia.cidade + '. ';
    return `<button type="button" class="praia" data-praia="${p.praia.id}"><span class="n chip n${p.j ? nivel(p.j.nota)[0] : 1}">${p.j ? n1(p.j.nota) : '–'}</span><strong>${p.praia.nome}</strong><span class="q">${p.j ? faixaCurta(p.j) : ''}</span><span class="r">${c}${p.j ? motivo(p.j) : 'Sem dados suficientes'}${avisos(restante(p, diaSel)).map(a => `<span class="tag">${a[0]}</span>`).join('').replace(/^(?=.)/, '<br>')}</span></button>`;
  }).join('');
  $('lista').hidden = !!aberta; $('detalhe').hidden = !aberta;
  if (aberta) detalhe();
}

let horaSel = null;
function detalhe() {
  const p = praias.find(x => x.praia.id === aberta), hs = doPer(p, diaSel), j = melhorJanela(hs, agora());
  const t0 = hs[0].t, t1 = t0 + hs.length * 3600, lc = luaNoCeu(t0, t1, p.praia.lat, p.praia.lon);
  const ext = p.extremos.filter(e => e.t >= t0 && e.t < t1);
  if (horaSel == null) horaSel = Math.max(0, hs.findIndex(x => x.t === (j ? j.ini : hs[0].t)));
  horaSel = Math.min(horaSel, hs.length - 1);
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Praia ' + p.praia.nome.replace('Praia ', '') + ', ' + p.praia.cidade + ' SC')}`;
  $('detalhe').innerHTML = `<button type="button" class="volta" id="voltar">Voltar às praias</button>
  <div class="cab"><div><h2>${p.praia.nome}</h2><p>${nomeDia(diaSel)}, ${diaMes(diaSel)}${j ? `. Melhor ${faixa(j)}` : ''}</p></div>${j ? `<span class="n chip n${nivel(j.nota)[0]}">${n1(j.nota)}</span>` : ''}</div>
  ${j && ficar(p, diaSel, j) ? `<p class="fica">${ficar(p, diaSel, j)}</p>` : ''}
  ${avisos(restante(p, diaSel)).map(a => `<p class="alerta">${a[1]}</p>`).join('')}
  <p class="leg">Fama de pesca: ${p.praia.fama >= 1 ? 'forte' : p.praia.fama >= .8 ? 'boa' : 'ainda sem informação'}</p>
  <p class="leg">Nota hora a hora${j ? ', com o melhor horário em amarelo' : ''}</p>
  <div class="graf" aria-hidden="true" style="grid-template-columns:repeat(${hs.length},minmax(0,1fr))">${hs.map(x => `<i class="${j && x.t >= j.ini && x.t < j.fim ? 'm' : ''}" style="height:${(x.nota ?? 0) * 10}%"></i>`).join('')}</div>
  <svg id="mare" role="img" aria-label="Maré: ${ext.map(e => `${e.alta ? 'alta' : 'baixa'} às ${hm(e.t)}`).join(', ') || 'sem dado'}"></svg>
  <div class="eixo" aria-hidden="true">${hs.map((x, i) => i % 3 ? '' : `<span style="left:${i / hs.length * 100}%">${hora(x.t)}h</span>`).join('')}</div>
  <label for="hora">Arraste pra ver cada hora</label><input type="range" id="hora" min="0" max="${hs.length - 1}" value="${horaSel}">
  <h2 id="hora-t"></h2><dl id="hora-d"></dl>
  <h2>${modo === 'dia' ? 'Marés do dia' : 'Marés da noite'}</h2><dl>${ext.map(e => `<div><dt>Maré ${e.alta ? 'alta' : 'baixa'}</dt><dd>${hm(e.t)}</dd></div>`).join('') || '<div><dd>Sem dado de maré</dd></div>'}</dl>
  <h2>Lua</h2><dl>${lc.eventos.map(e => `<div><dt>${e.nasce ? 'Nasce' : 'Se põe'}</dt><dd>${hm(e.t)}</dd></div>`).join('') || `<div><dt>No céu</dt><dd>${lc.inicio ? 'O tempo todo' : 'Não aparece'}</dd></div>`}<div><dt>Fase</dt><dd>${hs[0].lua.nome}<small>${Math.round(hs[0].lua.ilum * 100)}% iluminada</small></dd></div></dl>
  <div class="acoes"><a class="botao" href="${mapa}" target="_blank" rel="noopener">Como chegar</a><button type="button" class="forte" id="anotar">Anotar pescaria aqui</button></div>`;
  $('voltar').onclick = () => { aberta = null; desenhar(); scrollTo(0, 0); };
  $('anotar').onclick = () => { aba('diario'); abrir(p.praia.id); };
  $('hora').oninput = e => { horaSel = +e.target.value; porHora(hs); };
  desenharMare(hs, ext, p.horas.filter(x => x.t >= t0 && x.t <= t1)); porHora(hs);
}
function porHora(hs) {
  const x = hs[horaSel];
  $('hora').setAttribute('aria-valuetext', hora(x.t) + ' horas');
  document.querySelectorAll('.graf i').forEach((e, i) => e.classList.toggle('s', i === horaSel));
  $('hora-t').textContent = `${as(hora(x.t)).replace('à', 'À')}: ${x.nota == null ? 'sem nota' : `${n1(x.nota)}, ${nivel(x.nota)[1].toLowerCase()}`}`;
  const v = (k, a, b) => `<div><dt>${k}</dt><dd>${a}${b ? `<small>${b}</small>` : ''}</dd></div>`, sd = 'sem dado';
  const t = x.pressaoTend;
  $('hora-d').innerHTML =
    v('Onda na praia', num(x.onda) ? `${n1(x.onda)} m` : sd, num(x.ondaMar) ? `${n1(x.ondaMar)} m em mar aberto${num(x.ondaDir) ? ', de ' + rosa(x.ondaDir) : ''}` : '') +
    v('Tempo entre ondas', num(x.periodo) ? Math.round(x.periodo) + ' s' : sd) +
    v('Vento', num(x.vento) ? `${Math.round(x.vento)} km/h` : sd, num(x.ventoDir) ? `de ${rosa(x.ventoDir)}, rajada de ${Math.round(x.rajada)}${x.ventoFrente ? ', vindo de frente' : ''}` : '') +
    v('Maré', x.mare ? txMare(x.mare) : sd) +
    v('Água', num(x.agua) ? Math.round(x.agua) + ' °C' : sd) +
    v('Ar', num(x.ar) ? Math.round(x.ar) + ' °C' : sd) +
    v('Chuva', num(x.chuva) ? n1(x.chuva) + ' mm' : sd, num(x.chuvaProb) ? `${x.chuvaProb}% de chance` : '') +
    v('Pressão', num(x.pressao) ? Math.round(x.pressao) + ' hPa' : sd, t == null ? '' : Math.abs(t) < 1 ? 'estável' : t > 0 ? 'subindo' : 'caindo');
}
function desenharMare(hs, ext, curva) {
  const s = $('mare'); if (!s) return;
  const W = s.clientWidth, H = 120, ys = curva.map(x => x.nivel).filter(num);
  if (!W || ys.length < 3) { s.innerHTML = '<text x="12" y="60" fill="#fff">Sem dado de maré</text>'; return; }
  const lo = Math.min(...ys), hi = Math.max(...ys), t0 = hs[0].t;
  const dur = hs.length * 3600, X = t => (t - t0) / dur * W, Y = h => 88 - (h - lo) / (hi - lo || 1) * 52;
  const pts = curva.filter(x => num(x.nivel)).map(x => `${X(x.t).toFixed(1)},${Y(x.nivel).toFixed(1)}`);
  const u = pts[pts.length - 1].split(',')[1];
  const na = agora();
  s.innerHTML = `<path d="M0,120L${pts.join('L')}L${W},${u}L${W},120z" fill="#5c8fb5"/>` +
    ext.map(e => { const x = Math.min(W - 24, Math.max(24, X(e.t))); return `<text x="${x}" y="${e.alta ? Y(e.h) - 9 : Math.min(112, Y(e.h) + 20)}" text-anchor="middle" font-size="15" font-weight="600" fill="#fff">${hm(e.t)}</text>`; }).join('') +
    (na > t0 && na < t0 + dur ? `<path d="M${X(na)},0V120" stroke="#ffc861" stroke-width="3"/>` : '');
}
$('dias').onclick = e => { const b = e.target.closest('[data-dia]'); if (b) { diaSel = b.dataset.dia; horaSel = null; const x = $('dias').scrollLeft; desenhar(); $('dias').scrollLeft = x; $('dias').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } };
document.querySelector('#modo').onclick = e => { const b = e.target.closest('[data-modo]'); if (b) { modo = b.dataset.modo; gravar('pesca.modo', modo); diaSel = horaSel = null; desenhar(); } };
$('lista').onclick = e => { const b = e.target.closest('[data-praia]'); if (b) { aberta = b.dataset.praia; horaSel = null; desenhar(); $('detalhe').focus({ preventScroll: true }); $('modo').scrollIntoView(); } };
$('atualizar').onclick = atualizar;
let larg = innerWidth;
addEventListener('resize', () => { if (innerWidth !== larg) { larg = innerWidth; if (aberta && praias.length) detalhe(); } });

// ---------- Abas ----------
function aba(a) {
  for (const b of document.querySelectorAll('[data-aba]')) b.dataset.aba === a ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('praias').hidden = a !== 'praias'; $('diario').hidden = a !== 'diario';
  $('destaque').hidden = $('atualizar').hidden = a === 'diario';
  if (a === 'diario') desenharDiario(); else if (praias.length) desenhar();
  scrollTo(0, 0);
}
document.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => aba(b.dataset.aba));

// ---------- Diário ----------
let regs = ler(DIARIO, []), editando = null, desfazer = null, timer, salvando = false;
let pSel = null, iSel = 'Sardinha', fotoNova; // fotoNova: undefined = não mexeu, null = tirou, texto = foto nova
if (!Array.isArray(regs)) regs = [];
const PEIXES = ['Anchova', 'Corvina', 'Papa-terra', 'Pampo', 'Robalo', 'Espada', 'Tainha'], ISCAS = ['Sardinha', 'Camarão', 'Lula'];
$('f-praia').innerHTML = PRAIAS.map(p => `<option value="${p.id}">${p.nome}</option>`).join('') + '<option value="outra">Outro lugar</option>';
const outra = () => { $('l-outra').hidden = $('f-praia').value !== 'outra'; };
$('f-praia').onchange = outra;
const ANTIGAS = { palmas: 'Palmas' }; // saíram da lista, mas podem estar no diário
const nomePraia = r => r.praia === 'outra' ? r.outra || 'Outro lugar' : PRAIAS.find(p => p.id === r.praia)?.nome || ANTIGAS[r.praia] || 'Outro lugar';
const local = t => { const d = new Date(t * 1000); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const fData = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const kg = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' kg';

// Fotos ficam no IndexedDB, porque não cabem junto com o texto.
const banco = () => new Promise((ok, no) => { const q = indexedDB.open('pesca', 1); q.onupgradeneeded = () => q.result.createObjectStore('fotos'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function noBanco(modo, f) {
  const b = await banco();
  try { return await new Promise((ok, no) => { const t = b.transaction('fotos', modo), q = f(t.objectStore('fotos')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { b.close(); }
}
const lerFoto = id => noBanco('readonly', s => s.get(id));
const guardarFoto = (id, d) => noBanco('readwrite', s => s.put(d, id));
const ehFoto = d => typeof d === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d);
async function encolher(arq) {
  const u = URL.createObjectURL(arq);
  try {
    const i = new Image(); i.src = u; await i.decode();
    const e = Math.min(1, 1100 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * e); c.height = Math.round(i.naturalHeight * e);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', .76);
    if (!ehFoto(d)) throw Error('foto');
    return d;
  } finally { URL.revokeObjectURL(u); }
}

function condicao(r) { // guarda como estava o mar, se aquela hora está nos dados baixados
  const x = praias.find(p => p.praia.id === r.praia)?.horas.find(x => r.t >= x.t && r.t < x.t + 3600);
  return x ? { onda: x.onda, vento: x.vento, mare: x.mare && txMare(x.mare), nota: x.nota } : null;
}

// Formulário
function fichas() {
  const f = (l, sel, k) => l.map(([v, n]) => `<button type="button" data-${k}="${v}" aria-pressed="${v === sel}">${n}</button>`).join('');
  $('f-peixes').innerHTML = f([...PEIXES.map(x => [x, x]), ['*', 'Outro peixe'], ['', 'Não peguei nada']], pSel, 'peixe');
  $('f-iscas').innerHTML = f([...ISCAS.map(x => [x, x]), ['*', 'Outra']], iSel, 'isca');
  $('l-peixe').hidden = pSel !== '*'; $('l-isca').hidden = iSel !== '*'; $('f-medidas').hidden = !pSel;
}
function previa(d) { $('f-previa').hidden = !d; if (d) $('f-previa').firstElementChild.src = d; $('f-foto-t').textContent = d ? 'Trocar foto' : 'Colocar foto do peixe'; }
function abrir(praia, r) {
  const ult = [...regs].sort((a, b) => b.t - a.t)[0], na = r && PRAIAS.some(p => p.id === r.praia);
  $('form').reset(); $('form-erro').textContent = ''; editando = r?.id || null; fotoNova = undefined;
  $('form-titulo').textContent = r ? 'Editar pescaria' : 'Anotar pescaria';
  $('f-praia').value = r ? (na ? r.praia : 'outra') : praia || (PRAIAS.some(p => p.id === ult?.praia) ? ult.praia : 'mocambique');
  $('f-outra').value = r && !na ? nomePraia(r) : '';
  pSel = r ? (!r.peixe ? '' : PEIXES.includes(r.peixe) ? r.peixe : '*') : null; $('f-peixe').value = pSel === '*' ? r.peixe : '';
  iSel = r ? (ISCAS.includes(r.isca) ? r.isca : '*') : 'Sardinha'; $('f-isca').value = r && iSel === '*' ? r.isca : '';
  $('f-qtd').value = r?.qtd || 1; $('f-peso').value = r?.peso ? String(r.peso).replace('.', ',') : '';
  $('f-quando').value = r ? local(r.t) : ''; $('f-obs').value = r?.obs || ''; $('f-mais').open = !!r;
  outra(); fichas(); previa(null);
  if (r?.foto) lerFoto(r.id).then(d => { if (editando === r.id && fotoNova === undefined && ehFoto(d)) previa(d); }).catch(() => {});
  $('dlg').showModal(); $('dlg').scrollTop = 0;
}
$('novo').onclick = () => abrir();
$('cancelar').onclick = () => $('dlg').close();
$('f-peixes').onclick = e => { const b = e.target.closest('[data-peixe]'); if (b) { pSel = b.dataset.peixe; fichas(); if (pSel === '*') $('f-peixe').focus(); } };
$('f-iscas').onclick = e => { const b = e.target.closest('[data-isca]'); if (b) { iSel = b.dataset.isca; fichas(); if (iSel === '*') $('f-isca').focus(); } };
const passo = n => { $('f-qtd').value = Math.min(999, Math.max(1, (+$('f-qtd').value || 1) + n)); };
$('menos').onclick = () => passo(-1); $('mais').onclick = () => passo(1);
$('f-foto').onchange = async e => {
  const a = e.target.files[0]; e.target.value = ''; if (!a) return;
  $('form-erro').textContent = '';
  try { fotoNova = await encolher(a); previa(fotoNova); } catch { $('form-erro').textContent = 'Não consegui abrir essa foto. Tente outra.'; }
};
$('tirar-foto').onclick = () => { fotoNova = null; previa(null); };
$('form').onsubmit = async e => {
  e.preventDefault(); if (salvando) return;
  const erro = m => { $('form-erro').textContent = m; $('form-erro').scrollIntoView({ block: 'center' }); };
  const ant = regs.find(r => r.id === editando), q = $('f-quando').value;
  const t = ant && q === local(ant.t) ? ant.t : q ? new Date(q).getTime() / 1000 : agora();
  const pesoT = pSel ? $('f-peso').value.trim().replace(',', '.') : '', peso = pesoT ? Number(pesoT) : null;
  const peixe = pSel === '*' ? $('f-peixe').value.trim() : pSel || '';
  if (pSel === null) return erro('Toque no peixe que pegou, ou em "Não peguei nada".');
  if (pSel === '*' && !peixe) return erro('Escreva qual foi o peixe.');
  if (!num(t)) return erro('Confira a data e a hora.');
  if (t > agora() + 300) return erro('Essa data ainda não chegou.');
  if (peso !== null && !(peso > 0 && peso < 500)) return erro('Confira o peso. Exemplo: 1,5');
  salvando = true;
  const r = { id: ant?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t, praia: $('f-praia').value, outra: $('f-outra').value.trim(), peixe, qtd: peixe ? Math.round(+$('f-qtd').value) || 1 : 0, peso, isca: iSel === '*' ? $('f-isca').value.trim() : iSel, obs: $('f-obs').value.trim(), foto: fotoNova === undefined ? !!ant?.foto : !!fotoNova };
  r.cond = ant && ant.praia === r.praia && Math.abs(ant.t - t) < 60 ? ant.cond : condicao(r);
  let semFoto = false;
  if (fotoNova) try { await guardarFoto(r.id, fotoNova); } catch { semFoto = true; r.foto = !!ant?.foto; }
  salvando = false;
  const novo = [...regs.filter(x => x.id !== r.id), r];
  if (!gravar(DIARIO, novo)) return erro('O celular não deixou salvar. Veja se está em navegação anônima ou sem espaço.');
  regs = novo; navigator.storage?.persist?.()?.catch?.(() => {}); $('dlg').close(); desenharDiario();
  avisar(semFoto ? 'Salvei a pescaria, mas a foto não coube no celular' : 'Pescaria salva');
};
function avisar(m, f) {
  clearTimeout(timer); desfazer = f; $('aviso').firstElementChild.textContent = m; $('aviso').lastElementChild.hidden = !f; $('aviso').hidden = false;
  timer = setTimeout(() => { $('aviso').hidden = true; }, f ? 8000 : 3500);
}
$('aviso').lastElementChild.onclick = () => { desfazer?.(); $('aviso').hidden = true; };

// Resumo. Uma saída é uma noite (ou dia) de pesca, mesmo com vários peixes anotados.
const saida = r => dia(r.t - 6 * 3600);
const saidas = l => new Set(l.map(saida)).size;
const turno = r => { const h = hora(r.t); return h < 6 ? 'Madrugada' : h < 16 ? 'De dia' : h < 20 ? 'Fim de tarde' : 'Noite'; };
function grupos(l, chave) {
  const g = {};
  for (const r of l) { const k = chave(r); if (k) (g[k] ??= []).push(r); }
  return Object.entries(g).map(([k, v]) => ({ k, n: saidas(v), m: v.reduce((a, r) => a + r.qtd, 0) / saidas(v) })).sort((a, b) => b.m - a.m || b.n - a.n);
}
// Exemplos: nunca são gravados nem entram nas contas.
function exemplos() {
  const d0 = Date.parse(dia(agora()) + 'T00:00:00-03:00') / 1000, em = (d, h) => d0 - d * 86400 + h * 3600, c = (onda, vento, mare) => ({ onda, vento, mare });
  return [
    { t: em(2, 23.5), praia: 'mocambique', peixe: 'Anchova', qtd: 4, peso: 2.1, isca: 'Sardinha', cond: c(1.2, 9, 'enchendo'), obs: 'Saiu tudo depois que a maré começou a encher.' },
    { t: em(5, 2), praia: 'mocambique', peixe: 'Papa-terra', qtd: 6, peso: .6, isca: 'Sardinha', cond: c(1, 7, 'enchendo') },
    { t: em(9, 18.5), praia: 'ingleses', peixe: 'Corvina', qtd: 2, peso: 1.4, isca: 'Camarão', cond: c(.7, 15, 'vazando') }
  ].map(r => ({ ...r, ex: true }));
}
const PEIXE = '<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M12 42Q40 12 82 36L106 20Q100 40 106 60L82 46Q40 70 12 42z"/><path d="M34 27Q40 42 34 55M46 23Q56 14 66 27M48 59Q54 66 62 56"/><circle cx="24" cy="39" r="2"/></svg>';
function cartao(r) {
  const c = r.cond, cs = [c && num(c.onda) && `onda ${n1(c.onda)} m`, c && num(c.vento) && `vento ${Math.round(c.vento)} km/h`, c?.mare && `maré ${c.mare}`, lua(r.t).nome.toLowerCase()].filter(Boolean).join(', ');
  return `<article class="reg glass">${r.qtd || r.foto ? `<div class="foto"${r.foto ? ` data-foto="${esc(r.id)}"` : ''}>${PEIXE}${r.ex ? '<span class="ex">Exemplo</span>' : ''}${r.peso ? `<b>${kg(r.peso)}</b>` : ''}</div>` : ''}
  <div class="corpo"><h3>${r.qtd ? `${r.qtd} ${esc(r.peixe)}` : 'Não pegou nada'}</h3><p class="onde">${esc(nomePraia(r))}</p><p>${fData.format(r.t * 1000)}${r.isca ? `. Isca: ${esc(r.isca)}` : ''}</p><p>${esc(cs[0].toUpperCase() + cs.slice(1))}</p>${r.obs ? `<p class="obs">${esc(r.obs)}</p>` : ''}${r.ex ? '' : `<div class="acoes"><button type="button" data-ed="${esc(r.id)}">Editar</button><button type="button" data-ap="${esc(r.id)}">Apagar</button></div>`}</div></article>`;
}
function desenharDiario() {
  const n = saidas(regs), ex = n < 3, l = ex ? exemplos() : regs, tot = l.reduce((a, r) => a + r.qtd, 0);
  const maior = l.filter(r => r.peso).sort((a, b) => b.peso - a.peso)[0];
  const G = { praia: grupos(l, nomePraia), mare: grupos(l, r => r.cond?.mare && 'Maré ' + r.cond.mare), turno: grupos(l, turno), isca: grupos(l, r => r.isca) };
  const bom = k => G[k][0]?.m > 0 ? esc(G[k][0].k) : '';
  const quando = { Madrugada: 'de madrugada', 'De dia': 'de dia', 'Fim de tarde': 'no fim de tarde', Noite: 'à noite' }[bom('turno')];
  const frase = tot ? `Você pega mais em ${bom('praia')}, ${quando}${bom('mare') ? `, com ${bom('mare').toLowerCase()}` : ''}${bom('isca') ? ` e isca de ${bom('isca').toLowerCase()}` : ''}.` : 'Ainda não saiu peixe. Continue anotando, que até isso ajuda a achar o padrão.';
  const barras = (t, g) => g.length ? `<h3>${t}</h3>` + g.slice(0, 6).map(x => `<div class="barra"><span>${esc(x.k)}</span><i style="width:${x.m / (g[0].m || 1) * 100}%"></i><span>${n1(x.m)}</span></div>`).join('') : '';
  const falta = 3 - n;
  $('numeros').innerHTML = `${ex ? `<p class="ex">Exemplo</p><p class="leg">${n ? `Você já tem ${n}. ${falta === 1 ? 'Falta 1 pescaria' : `Faltam ${falta} pescarias`} em dias diferentes` : 'Anote 3 pescarias em dias diferentes'} pra aparecerem os seus números aqui.</p>` : ''}
  <div class="tres"><div><b>${tot}</b><span>${tot === 1 ? 'peixe' : 'peixes'}</span></div><div><b>${maior ? kg(maior.peso).replace(' kg', '<small> kg</small>') : '–'}</b><span>${maior ? `maior: ${esc(maior.peixe)}` : 'maior peixe'}</span></div><div><b>${ex ? l.length : n}</b><span>pescarias</span></div></div>`;
  $('resumo').innerHTML = `${ex ? '<p class="ex">Exemplo</p>' : ''}<h2>${frase}</h2>${!ex && n < 8 ? '<p class="leg">Com poucas pescarias, isso ainda é só uma pista.</p>' : ''}<details><summary>Ver em detalhes</summary><p>Média de peixes por pescaria.</p>${barras('Por praia', G.praia)}${barras('Por horário', G.turno)}${barras('Por maré', G.mare)}${barras('Por isca', G.isca)}</details>`;
  $('registros').innerHTML = [...[...regs].sort((a, b) => b.t - a.t), ...(ex ? l : [])].map(cartao).join('');
  for (const e of $('registros').querySelectorAll('[data-foto]')) lerFoto(e.dataset.foto).then(d => {
    if (!ehFoto(d) || !e.isConnected) return;
    const i = new Image(); i.alt = 'Foto da pescaria'; i.src = d; e.querySelector('svg').replaceWith(i);
  }).catch(() => {});
}
$('registros').onclick = e => {
  const ed = e.target.dataset.ed, ap = e.target.dataset.ap;
  if (ap) {
    const antes = regs.find(r => r.id === ap), novo = regs.filter(r => r.id !== ap);
    if (!gravar(DIARIO, novo)) return avisar('Não consegui apagar');
    regs = novo; desenharDiario(); // a foto só sai na próxima abertura, pra dar pra desfazer
    avisar('Pescaria apagada', () => { regs = [...regs, antes]; gravar(DIARIO, regs); desenharDiario(); });
  }
  const r = ed && regs.find(r => r.id === ed);
  if (r) abrir(null, r);
};
// Apaga fotos de pescarias que não existem mais. Sem nenhuma pescaria, não mexe, por segurança.
if (regs.length) noBanco('readonly', s => s.getAllKeys()).then(async ks => { for (const k of ks) if (!regs.some(r => r.id === k)) await noBanco('readwrite', s => s.delete(k)); }).catch(() => {});

$('exportar').onclick = async () => {
  const fotos = {}; let faltou = 0;
  for (const r of regs) if (r.foto) try { const d = await lerFoto(r.id); if (ehFoto(d)) fotos[r.id] = d; else faltou++; } catch { faltou++; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ versao: 2, registros: regs, fotos })], { type: 'application/json' }));
  a.download = `diario-de-pesca-${dia(agora())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  if (faltou) avisar(`Cópia salva, mas ${faltou} foto(s) não entraram`);
};
$('importar').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), l = Array.isArray(j) ? j : j.registros, fotos = (!Array.isArray(j) && j.fotos) || {}; if (!Array.isArray(l)) throw 0;
    const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', ids = new Set(regs.map(r => r.id)), n0 = v => num(v) ? v : null;
    const nv = l.filter(r => r && typeof r.id === 'string' && num(r.t) && Math.abs(r.t) < 1e11 && !ids.has(r.id) && ids.add(r.id)).map(r => ({ id: r.id, t: r.t, praia: txt(r.praia, 30), outra: txt(r.outra, 60), peixe: txt(r.peixe, 60), qtd: num(r.qtd) ? r.qtd : 0, peso: n0(r.peso), isca: txt(r.isca, 60), obs: txt(r.obs, 400), foto: false, cond: r.cond && typeof r.cond === 'object' ? { onda: n0(r.cond.onda), vento: n0(r.cond.vento), mare: txt(r.cond.mare, 20), nota: n0(r.cond.nota) } : null }));
    for (const r of nv) if (Object.hasOwn(fotos, r.id) && ehFoto(fotos[r.id])) try { await guardarFoto(r.id, fotos[r.id]); r.foto = true; } catch {}
    if (!gravar(DIARIO, [...regs, ...nv])) return avisar('O celular não deixou salvar');
    regs = [...regs, ...nv]; desenharDiario(); avisar(nv.length ? `${nv.length} pescaria(s) recuperada(s)` : 'Essas pescarias já estavam aqui');
  } catch { avisar('Esse arquivo não é uma cópia do diário'); }
  e.target.value = '';
};

// ---------- Início ----------
try { localStorage.removeItem('pesca.dados.v1'); } catch {}
const salvo = ler(DADOS, null);
if (salvo) try { usar(salvo); desenhar(); } catch { praias = []; baixado = 0; }
atualizar();
setInterval(() => { if (!document.hidden && agora() - baixado > 1800) atualizar(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && agora() - baixado > 1800) atualizar(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const sw = navigator.serviceWorker, tinha = !!sw.controller;
  let nova = false;
  // Versão nova: recarrega sozinho, menos com o diário aberto, pra não perder o que está sendo escrito.
  const trocar = () => { if (nova && $('diario').hidden) { nova = false; location.reload(); } };
  sw.addEventListener('controllerchange', () => { if (tinha) { nova = true; trocar(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) { trocar(); r.update().catch(() => {}); } })).catch(() => {});
}
}
