// Cálculos puros (sem tela): nota de pesca, maré, lua e alertas.
(function (root) {
  const TZ = 'America/Sao_Paulo';
  // fama = quanto o lugar é conhecido por dar peixe: 1 forte, 0.8 boa, 0.6 sem informação. Ajuste aqui.
  // frente = direção (graus) para onde a praia olha; lat/lon aproximados, mar = ponto no mar em frente.
  const PRAIAS = [
    { id: 'ingleses', fama: 0.8, nome: 'Ingleses', cidade: 'Florianópolis', lat: -27.435, lon: -48.392, mar: [-27.39, -48.36], frente: 30 },
    { id: 'mocambique', fama: 1, nome: 'Moçambique', cidade: 'Florianópolis', lat: -27.51, lon: -48.413, mar: [-27.51, -48.35], frente: 100 },
    { id: 'barra', fama: 0.8, nome: 'Barra da Lagoa', cidade: 'Florianópolis', lat: -27.573, lon: -48.424, mar: [-27.57, -48.36], frente: 80 },
    { id: 'santinho', fama: 0.8, nome: 'Santinho', cidade: 'Florianópolis', lat: -27.461, lon: -48.374, mar: [-27.45, -48.32], frente: 75 },
    { id: 'brava', fama: 0.8, nome: 'Praia Brava', cidade: 'Florianópolis', lat: -27.398, lon: -48.413, mar: [-27.38, -48.35], frente: 60 },
    { id: 'mole', fama: 0.8, nome: 'Praia Mole', cidade: 'Florianópolis', lat: -27.602, lon: -48.433, mar: [-27.6, -48.37], frente: 100 },
    { id: 'joaquina', fama: 0.6, nome: 'Joaquina', cidade: 'Florianópolis', lat: -27.629, lon: -48.449, mar: [-27.65, -48.39], frente: 130 },
    { id: 'armacao', fama: 0.6, nome: 'Armação', cidade: 'Florianópolis', lat: -27.75, lon: -48.5, mar: [-27.75, -48.43], frente: 90 },
    { id: 'pantano', fama: 0.6, nome: 'Pântano do Sul', cidade: 'Florianópolis', lat: -27.783, lon: -48.507, mar: [-27.84, -48.49], frente: 180 },
    { id: 'guarda', fama: 0.6, nome: 'Guarda do Embaú', cidade: 'Palhoça', lat: -27.905, lon: -48.589, mar: [-27.91, -48.52], frente: 100 },
    { id: 'mariscal', fama: 0.6, nome: 'Mariscal', cidade: 'Bombinhas', lat: -27.178, lon: -48.497, mar: [-27.18, -48.43], frente: 90 }
  ];

  const num = v => typeof v === 'number' && isFinite(v);
  function interp(pts, x) {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
      const [a, b] = pts[i - 1], [c, d] = pts[i];
      return b + (d - b) * (x - a) / (c - a);
    }
    return pts[pts.length - 1][1];
  }
  const difAng = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

  // Praia virada pro lado contrário da ondulação recebe menos onda.
  function ondaNaPraia(h, dir, frente) {
    if (!num(h)) return null;
    return num(dir) ? h * interp([[60, 1], [120, 0.4]], difAng(dir, frente)) : h;
  }

  // Lua: elongação Sol-Lua (fórmula de baixa precisão, erro de poucas horas).
  function lua(t) {
    const r = Math.PI / 180, T = (t / 86400 - 10957.5) / 36525;
    const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, N = 134.9633964 + 477198.8675055 * T;
    let e = D + 6.289 * Math.sin(N * r) - 2.1 * Math.sin(M * r) + 1.274 * Math.sin((2 * D - N) * r)
      + 0.658 * Math.sin(2 * D * r) + 0.214 * Math.sin(2 * N * r);
    e = ((e % 360) + 360) % 360;
    const nomes = ['Lua nova', 'Lua crescente', 'Quarto crescente', 'Crescente gibosa', 'Lua cheia', 'Minguante gibosa', 'Quarto minguante', 'Lua minguante'];
    const limites = [12, 78, 102, 168, 192, 258, 282, 348];
    const i = limites.findIndex(l => e < l);
    const dist = Math.min(e % 180, 180 - e % 180); // 0 = nova/cheia, 90 = quartos
    return { ang: e, ilum: (1 - Math.cos(e * r)) / 2, nome: nomes[i < 0 ? 0 : i], forca: 1 - dist / 90 };
  }

  // Horários de maré alta e baixa a partir do nível do mar hora a hora.
  function extremos(ts, nivel) {
    const out = [];
    for (let i = 1; i < nivel.length - 1; i++) {
      const a = nivel[i - 1], b = nivel[i], c = nivel[i + 1];
      if (!num(a) || !num(b) || !num(c)) continue;
      const alta = b > a && b >= c, baixa = b < a && b <= c;
      if (!alta && !baixa) continue;
      const p = (a - c) / (2 * (a - 2 * b + c));
      out.push({ t: Math.round(ts[i] + p * 3600), h: b - (a - c) * p / 4, alta });
    }
    // remove oscilações menores que 4 cm, sempre aos pares
    for (;;) {
      let k = -1, menor = 0.04;
      for (let i = 1; i < out.length; i++) { const d = Math.abs(out[i].h - out[i - 1].h); if (d < menor) { menor = d; k = i; } }
      if (k < 0) return out;
      out.splice(k - 1, 2);
    }
  }

  function nota(x) {
    if (!num(x.onda) || !num(x.vento)) return null;
    const p = [];
    const sOnda = interp([[0, .5], [.4, .8], [.7, 1], [1.3, 1], [1.8, .6], [2.5, .2], [3.5, 0]], x.onda);
    const sVento = interp([[0, 1], [12, 1], [20, .75], [30, .4], [45, 0]], x.vento * (x.ventoFrente ? 1.15 : 1));
    p.push([.35, sOnda], [.2, sVento]);
    if (x.mare) p.push([.25, x.mare.pertoAlta ? Math.max(.7, x.mare.s) : x.mare.s]);
    p.push([.1, x.luz === 'dia' ? .5 : 1]);
    p.push([.1, .4 + .6 * x.lua.forca]);
    const w = p.reduce((a, b) => a + b[0], 0);
    const cond = p.reduce((a, b) => a + b[0] * b[1], 0) / w;
    const s = 10 * (.8 * cond + .2 * (x.fama ?? .6));
    // mar ou vento muito ruins não deixam pescar, mesmo com o resto bom
    return Math.min(s, 3 + 14 * Math.min(sOnda, sVento));
  }

  // Aviso informativo: não entra na nota.
  function alerta(x) {
    if (num(x.ondaMar) && ((x.onda >= 2 || x.ondaMar >= 2.5) || (x.onda >= 1.5 && x.periodo >= 12))) return 'mar';
    return null;
  }

  function montar(praia, mar, tempo) {
    const ts = tempo.hourly.time, H = tempo.hourly, M = mar.hourly;
    const idx = new Map(M.time.map((t, i) => [t, i]));
    const nivel = ts.map(t => { const i = idx.get(t); const v = i == null ? null : (M.sea_level_height_msl || [])[i]; return num(v) ? v : null; });
    const sois = [...(tempo.daily.sunrise || []), ...(tempo.daily.sunset || [])];
    const taxa = nivel.map((v, i) => num(nivel[i - 1]) && num(nivel[i + 1]) ? (nivel[i + 1] - nivel[i - 1]) / 2
      : num(v) && num(nivel[i + 1]) ? nivel[i + 1] - v : num(v) && num(nivel[i - 1]) ? v - nivel[i - 1] : null);
    const ext = extremos(ts, nivel);
    const g = (k, t) => { const i = idx.get(t); const v = i == null ? null : (M[k] || [])[i]; return num(v) ? v : null; };
    const horas = ts.map((t, i) => {
      const x = { t, vento: H.wind_speed_10m[i], ventoDir: H.wind_direction_10m[i], rajada: H.wind_gusts_10m[i], chuva: H.precipitation[i],
        chuvaProb: (H.precipitation_probability || [])[i], ar: H.temperature_2m[i], pressao: H.pressure_msl[i], codigo: H.weather_code[i], nivel: nivel[i], fama: praia.fama,
        ondaMar: g('wave_height', t), ondaDir: g('wave_direction', t), periodo: g('wave_period', t), agua: g('sea_surface_temperature', t), lua: lua(t) };
      x.onda = ondaNaPraia(x.ondaMar, x.ondaDir, praia.frente);
      x.ventoFrente = num(x.ventoDir) && difAng(x.ventoDir, praia.frente) < 60;
      const p3 = H.pressure_msl[i - 3];
      x.pressaoTend = num(p3) && num(x.pressao) ? x.pressao - p3 : null;
      if (num(taxa[i])) {
        const max = Math.max(...taxa.slice(Math.max(0, i - 12), i + 13).filter(num).map(Math.abs), 1e-6);
        const rel = Math.abs(taxa[i]) / max, sobe = taxa[i] > 0;
        x.mare = { sobe, rel, parada: rel < .25, pertoAlta: ext.some(e => e.alta && Math.abs(e.t - t) <= 3600), s: sobe ? .35 + .65 * rel : .25 + .45 * rel };
      } else x.mare = null;
      const dSol = Math.min(...sois.map(s => Math.abs(s - t)));
      x.luz = dSol <= 5400 ? 'virada' : H.is_day[i] ? 'dia' : 'noite';
      x.nota = nota(x);
      x.alerta = alerta(x);
      x.raio = x.codigo >= 95;
      return x;
    });
    return { praia, horas, extremos: ext };
  }

  const fDia = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const fHora = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const dia = t => fDia.format(t * 1000);
  const hm = t => fHora.format(t * 1000);
  const hora = t => +hm(t).slice(0, 2);

  // Uma pescaria: a noite vai das 16h às 6h do dia seguinte; o dia, das 6h às 16h.
  const NOITE = [16, 14], DIA = [6, 10];
  function periodo(horas, d, modo) {
    const [ini, n] = modo === 'dia' ? DIA : NOITE;
    const i = horas.findIndex(x => dia(x.t) === d && hora(x.t) === ini);
    const hs = i < 0 ? [] : horas.slice(i, i + n);
    return hs.length === n ? hs : [];
  }

  // Melhor janela de 3 horas da pescaria que ainda não acabou.
  function melhorJanela(per, agora) {
    const hs = per.filter(x => x.t + 3600 > agora);
    let best = null;
    for (let i = 0; i < hs.length; i++) {
      const w = hs.slice(i, i + 3);
      if (w.length < Math.min(3, hs.length) || w.some(x => x.nota == null)) continue;
      const n = w.reduce((a, x) => a + x.nota, 0) / w.length;
      if (!best || n > best.nota + 1e-9) best = { nota: n, ini: w[0].t, fim: w[w.length - 1].t + 3600, horas: w };
    }
    return best;
  }

  // Até quando compensa ficar: primeira hora, depois da melhor janela, em que a nota cai 1 ponto e não volta logo.
  function ateQuando(per, j) {
    const hs = per.filter(x => x.t >= j.fim), lim = j.nota - 1, ref = j.horas[j.horas.length - 1];
    const i = hs.findIndex((x, k) => x.nota != null && x.nota < lim && (!hs[k + 1] || hs[k + 1].nota == null || hs[k + 1].nota < lim));
    if (i < 0) return null;
    const x = hs[i];
    const motivo = x.vento - ref.vento >= 4 && x.vento > 12 ? 'o vento aumenta' : x.onda - ref.onda >= .3 && x.onda > 1.3 ? 'o mar cresce'
      : x.mare && ref.mare && x.mare.parada && !ref.mare.parada ? 'a maré para' : x.mare && ref.mare && !x.mare.sobe && ref.mare.sobe ? 'a maré começa a vazar' : 'as condições pioram';
    return { t: x.t, motivo };
  }

  // Altura da lua no céu, em graus (fórmula curta, erro de alguns minutos no horário).
  function alturaLua(t, lat, lon) {
    const r = Math.PI / 180, d = t / 86400 - 10957.5;
    const l = (218.316 + 13.176396 * d + 6.289 * Math.sin((134.963 + 13.064993 * d) * r)) * r, b = 5.128 * Math.sin((93.272 + 13.22935 * d) * r) * r, e = 23.4397 * r;
    const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
    const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
    const H = (280.16 + 360.9856235 * d + lon) * r - ra;
    return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(H)) / r;
  }
  function luaNoCeu(t0, t1, lat, lon) {
    const ev = [], alt = t => alturaLua(t, lat, lon) - .13;
    for (let t = t0, a = alt(t0); t < t1; t += 600) {
      const b = alt(t + 600);
      if (a < 0 !== b < 0) ev.push({ t: Math.round(t + 600 * a / (a - b)), nasce: b > 0 });
      a = b;
    }
    return { eventos: ev, inicio: alt(t0) > 0 };
  }

  const api = { TZ, PRAIAS, num, lua, extremos, nota, alerta, ondaNaPraia, montar, periodo, melhorJanela, ateQuando, luaNoCeu, dia, hm, hora, difAng };
  if (typeof module !== 'undefined') module.exports = api; else root.Calc = api;
})(this);
