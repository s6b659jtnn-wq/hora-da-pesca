const t=require('node:test'),a=require('node:assert'),C=require('../calc.js'),mock=require('./mock.js');
const U=s=>Date.parse(s)/1000;
t('lua cheia e nova conhecidas',()=>{
 for(const [s,alvo] of [['2026-12-24T01:28Z',180],['2027-01-07T20:24Z',0],['2024-01-25T17:54Z',180],['2024-04-08T18:21Z',0]])
  a.ok(C.difAng(C.lua(U(s)).ang,alvo)<2,s+' '+C.lua(U(s)).ang);
});
t('marés achadas no minuto certo',()=>{
 const ts=[...Array(48)].map((_,i)=>i*3600),e=C.extremos(ts,ts.map(x=>.4*Math.cos((x/3600-5.3)*2*Math.PI/12.42)));
 a.ok(Math.abs(e.find(x=>x.alta).t-5.3*3600)<300);a.ok(e.every((x,i)=>!i||x.alta!==e[i-1].alta));
});
t('alerta não muda a nota; mar grande só pesa pela pesca',()=>{
 const x={onda:1.6,ondaMar:1.6,vento:8,luz:'dia',mare:null,lua:{forca:1}};
 a.equal(C.alerta({...x,periodo:13}),'mar');a.equal(C.alerta({...x,periodo:8}),null);
 a.equal(C.nota({...x,periodo:13}),C.nota({...x,periodo:8}));
});
t('sem dado de mar não inventa nota',()=>a.equal(C.nota({onda:null,vento:5,lua:{forca:1}}),null));
t('a noite vai das 16h às 6h, sem cortar à meia-noite',()=>{
 const now=U('2027-01-01T18:10Z'),m=mock(now),r=C.montar(C.PRAIAS[0],m.mar[0],m.tempo[0]);
 a.ok(r.horas.every(h=>h.nota>=0&&h.nota<=10));
 const n=C.periodo(r.horas,'2027-01-01','noite');a.equal(n.length,14);a.equal(C.hm(n[0].t),'16:00');a.equal(C.hm(n[13].t),'05:00');a.equal(C.dia(n[13].t),'2027-01-02');
 a.equal(C.periodo(r.horas,'2027-01-01','dia').length,10);
 const f=n.map((x,i)=>({...x,nota:i>=7&&i<10?8:i>=10?5:6,vento:i>=10?25:8})),j=C.melhorJanela(f,now);
 a.equal(C.hm(j.ini),'23:00');a.equal(C.hm(j.fim),'02:00');
 const q=C.ateQuando(f,j);a.equal(C.hm(q.t),'02:00');a.equal(q.motivo,'o vento aumenta');
 a.equal(C.ateQuando(f.map(x=>({...x,nota:8})),j),null);
 a.equal(C.hm(C.melhorJanela(f,U('2027-01-02T05:10Z')).ini),'02:00');a.equal(C.melhorJanela(f,U('2027-01-02T09:30Z')),null);
});
t('noite não perde ponto pra virada; dia perde',()=>{
 const x={onda:1,vento:8,mare:null,lua:{forca:1}};a.equal(C.nota({...x,luz:'noite'}),C.nota({...x,luz:'virada'}));a.ok(C.nota({...x,luz:'dia'})<C.nota({...x,luz:'noite'}));
});
t('lua cheia nasce perto do pôr do sol e se põe perto do nascer',()=>{
 const l=C.luaNoCeu(U('2026-12-23T19:00Z'),U('2026-12-24T10:00Z'),-27.5,-48.4).eventos;
 a.equal(l.length,2);a.ok(l[0].nasce&&Math.abs(l[0].t-U('2026-12-23T22:05Z'))<4500,C.hm(l[0].t));a.ok(!l[1].nasce&&Math.abs(l[1].t-U('2026-12-24T08:20Z'))<4500,C.hm(l[1].t));
});
t('Ingleses protegida da ondulação de sul, Moçambique não',()=>{
 a.ok(C.ondaNaPraia(2,170,30)<1);a.ok(C.ondaNaPraia(2,150,100)===2);
});
t('fama sobe a nota, mas não salva mar impraticável',()=>{
 const x={onda:1,vento:8,luz:'dia',mare:null,lua:{forca:1}};
 a.ok(Math.abs(C.nota({...x,fama:1})-C.nota({...x,fama:.6})-.8)<1e-9);
 a.ok(C.nota({...x,onda:3.5,fama:1})<=3);
 a.ok(!C.PRAIAS.some(p=>p.id==='palmas'));a.equal(C.PRAIAS.find(p=>p.id==='mocambique').fama,1);
});
