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
  $('anotar').onclick = () => { aba('diario'); limpar(); $('f-praia').value = p.praia.id; outra(); };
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
let regs = ler(DIARIO, []), editando = null, desfazer = null, timer;
if (!Array.isArray(regs)) regs = [];
$('f-praia').innerHTML = PRAIAS.map(p => `<option value="${p.id}">${p.nome}</option>`).join('') + '<option value="outra">Outro lugar</option>';
const outra = () => { $('l-outra').hidden = $('f-praia').value !== 'outra'; };
$('f-praia').onchange = outra;
const ANTIGAS = { palmas: 'Palmas' }; // saíram da lista, mas podem estar no diário
const nomePraia = r => r.praia === 'outra' ? r.outra || 'Outro lugar' : PRAIAS.find(p => p.id === r.praia)?.nome || ANTIGAS[r.praia] || 'Outro lugar';
const local = t => { const d = new Date(t * 1000); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const fData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function condicao(r) { // guarda como estava o mar, se aquela hora está nos dados baixados
  const x = praias.find(p => p.praia.id === r.praia)?.horas.find(x => r.t >= x.t && r.t < x.t + 3600);
  return x ? { onda: x.onda, vento: x.vento, mare: x.mare && txMare(x.mare), nota: x.nota } : null;
}
function limpar() { const p = $('f-praia').value; $('form').reset(); $('f-praia').value = p; editando = null; $('form-titulo').textContent = 'Anotar pescaria'; $('cancelar').hidden = true; $('form-erro').textContent = ''; outra(); }
$('cancelar').onclick = limpar;
$('form').onsubmit = e => {
  e.preventDefault();
  const q = $('f-quando').value, t = q ? new Date(q).getTime() / 1000 : agora(), erro = m => { $('form-erro').textContent = m; };
  const peixe = $('f-peixe').value.trim(), pesoT = $('f-peso').value.trim().replace(',', '.'), peso = pesoT ? Number(pesoT) : null;
  if (!num(t)) return erro('Confira a data e a hora.');
  if (t > agora() + 300) return erro('Essa data ainda não chegou.');
  if (peso !== null && !(peso > 0 && peso < 500)) return erro('Confira o peso. Exemplo: 1,5');
  if (!peixe && ($('f-qtd').value || pesoT)) return erro('Escreva qual foi o peixe.');
  const ant = regs.find(r => r.id === editando);
  const r = { id: editando || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t, praia: $('f-praia').value, outra: $('f-outra').value.trim(), peixe, qtd: peixe ? +$('f-qtd').value || 1 : 0, peso, isca: $('f-isca').value.trim(), obs: $('f-obs').value.trim() };
  r.cond = ant && ant.praia === r.praia && Math.abs(ant.t - t) < 60 ? ant.cond : condicao(r);
  const novo = [...regs.filter(x => x.id !== r.id), r];
  if (!gravar(DIARIO, novo)) return erro('O celular não deixou salvar. Veja se está em navegação anônima ou sem espaço.');
  regs = novo; navigator.storage?.persist?.(); limpar(); desenharDiario(); avisar('Pescaria salva');
};
function avisar(m, f) {
  clearTimeout(timer); desfazer = f; $('aviso').firstElementChild.textContent = m; $('aviso').lastElementChild.hidden = !f; $('aviso').hidden = false;
  timer = setTimeout(() => { $('aviso').hidden = true; }, f ? 8000 : 3500);
}
$('aviso').lastElementChild.onclick = () => { desfazer?.(); $('aviso').hidden = true; };

function barras(tit, chave) {
  const g = {};
  for (const r of regs) { const k = chave(r); if (k) { g[k] ??= { q: 0, n: 0 }; g[k].q += r.qtd; g[k].n++; } }
  const l = Object.entries(g).map(([k, v]) => ({ k, m: v.q / v.n, n: v.n })).sort((a, b) => b.m - a.m), max = Math.max(...l.map(x => x.m), .01);
  return l.length ? `<h3>${tit}</h3>` + l.map(x => `<div class="barra"><span>${esc(x.k)}</span><i style="width:${x.m / max * 100}%"></i><span>${n1(x.m)} <small>em ${x.n}x</small></span></div>`).join('') : '';
}
function desenharDiario() {
  $('resumo').hidden = regs.length < 3;
  $('resumo').innerHTML = regs.length >= 3 ? `<h2>O que funciona pra você</h2><p class="leg">Média de peixes por anotação</p>${barras('Por praia', nomePraia)}${barras('Por maré', r => r.cond?.mare && 'Maré ' + r.cond.mare)}${barras('Por isca', r => r.isca)}` : '';
  $('registros').innerHTML = `<h2>Suas pescarias</h2>` + (regs.length ? [...regs].sort((a, b) => b.t - a.t).map(r => {
    const c = r.cond, cs = c ? [num(c.onda) && `onda ${n1(c.onda)} m`, num(c.vento) && `vento ${Math.round(c.vento)} km/h`, c.mare && `maré ${c.mare}`].filter(Boolean).map(esc) : [];
    return `<article class="reg"><strong>${r.qtd ? `${r.qtd} ${esc(r.peixe)}` : 'Não pegou nada'}</strong>${r.peso ? `, maior com ${String(r.peso).replace('.', ',')} kg` : ''}<p>${esc(nomePraia(r))}, ${fData.format(r.t * 1000)}${r.isca ? `. Isca: ${esc(r.isca)}` : ''}</p><p>${[...cs, lua(r.t).nome.toLowerCase()].join(', ')}</p>${r.obs ? `<p>${esc(r.obs)}</p>` : ''}<div class="acoes"><button type="button" data-ed="${esc(r.id)}">Editar</button><button type="button" data-ap="${esc(r.id)}">Apagar</button></div></article>`;
  }).join('') : '<p>Nada anotado ainda. Depois de 3 pescarias, o app mostra em qual praia, maré e isca você pegou mais.</p>');
}
$('registros').onclick = e => {
  const ed = e.target.dataset.ed, ap = e.target.dataset.ap;
  if (ap) {
    const antes = regs.find(r => r.id === ap), novo = regs.filter(r => r.id !== ap);
    if (!gravar(DIARIO, novo)) return avisar('Não consegui apagar');
    regs = novo; if (editando === ap) limpar(); desenharDiario();
    avisar('Pescaria apagada', () => { regs = [...regs, antes]; gravar(DIARIO, regs); desenharDiario(); });
  }
  const r = ed && regs.find(r => r.id === ed);
  if (r) {
    limpar(); editando = ed; $('form-titulo').textContent = 'Editar pescaria'; $('cancelar').hidden = false;
    const naLista = PRAIAS.some(p => p.id === r.praia);
    $('f-praia').value = naLista ? r.praia : 'outra'; $('f-outra').value = naLista ? '' : nomePraia(r); $('f-quando').value = local(r.t); $('f-peixe').value = r.peixe; $('f-qtd').value = r.qtd || '';
    $('f-peso').value = r.peso ? String(r.peso).replace('.', ',') : ''; $('f-isca').value = r.isca || ''; $('f-obs').value = r.obs || ''; outra(); scrollTo(0, 0);
  }
};
$('exportar').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(regs, null, 1)], { type: 'application/json' }));
  a.download = `diario-de-pesca-${dia(agora())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('importar').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const l = JSON.parse(await f.text()); if (!Array.isArray(l)) throw 0;
    const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', ids = new Set(regs.map(r => r.id));
    const nv = l.filter(r => r && typeof r.id === 'string' && num(r.t) && !ids.has(r.id)).map(r => ({ id: r.id, t: r.t, praia: txt(r.praia, 30), outra: txt(r.outra, 60), peixe: txt(r.peixe, 60), qtd: num(r.qtd) ? r.qtd : 0, peso: num(r.peso) ? r.peso : null, isca: txt(r.isca, 60), obs: txt(r.obs, 400), cond: r.cond && typeof r.cond === 'object' ? r.cond : null }));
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
