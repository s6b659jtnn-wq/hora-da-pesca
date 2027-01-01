// Confere que um celular com a versão antiga guardada recebe a nova sozinho.
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const D=path.join(__dirname,'..'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'};let v=1;
(async()=>{
 const srv=http.createServer((q,r)=>{const n=q.url==='/'?'index.html':q.url.split('?')[0].slice(1),f=path.join(D,n);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}
  let b=fs.readFileSync(f);if(v===1&&n==='calc.js')b=String(b).replace("nome: 'Ingleses'","nome: 'VERSAO ANTIGA'");if(v===1&&n==='sw.js')b=String(b).replace(/pesca-v\d+/,'pesca-v0');
  r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream','cache-control':'max-age=600'});r.end(b)}).listen(0);
 const b=await chromium.launch(),cx=await b.newContext(),p=await cx.newPage(),u=`http://localhost:${srv.address().port}/`;await cx.route(/open-meteo\.com|fonts\.g/,r=>r.abort());
 const nome=()=>p.evaluate(()=>Calc.PRAIAS[0].nome);
 await p.goto(u);await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>navigator.serviceWorker.controller);await p.reload();assert.equal(await nome(),'VERSAO ANTIGA');
 v=2;await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await p.waitForFunction(()=>window.Calc&&Calc.PRAIAS[0].nome==='Ingleses',null,{timeout:15000});
 console.log('atualizou sozinho');await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
