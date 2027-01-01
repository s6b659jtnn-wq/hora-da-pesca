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
t('notas de 0 a 10 e janela futura',()=>{
 const now=U('2027-01-01T18:10Z'),m=mock(now),r=C.montar(C.PRAIAS[0],m.mar[0],m.tempo[0]);
 a.ok(r.horas.every(h=>h.nota>=0&&h.nota<=10));
 const j=C.melhorJanela(r.horas,'2027-01-01',now);a.ok(j.fim>now&&C.hora(j.ini)>=15);
 a.equal(C.melhorJanela(r.horas,'2027-01-01',U('2027-01-02T01:30Z')),null);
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
