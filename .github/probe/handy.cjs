const {execSync}=require('child_process'); const sh=c=>execSync('timeout 25 '+(c.includes('||')||c.includes('>')?'sh -c '+JSON.stringify(c):c),{encoding:'utf8'}); const w=ms=>new Promise(r=>setTimeout(r,ms));
let mist=0; const pr=(ok,x)=>{if(!ok)mist++;console.log(ok?'ok  ':'FEHL',x)}; const st=(p='stand')=>fetch('http://127.0.0.1:18124/'+p).then(r=>r.json()); const bild=n=>sh(`adb exec-out screencap -p > bild-${n}.png`);
// WebView direkt über CDP: Playwright kann sich mit einem WebView nicht als ganzer Browser verbinden
const TIEF=`window.__t=(q,r=document)=>{const a=r.querySelector(q);if(a)return a;for(const x of r.querySelectorAll('*'))if(x.shadowRoot){const y=__t(q,x.shadowRoot);if(y)return y}return null};`;
class Seite{constructor(ws){this.ws=ws;this.n=0;this.w=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);const f=this.w.get(d.id);if(f){this.w.delete(d.id);f(d)}}}
 cmd(method,params={}){return new Promise((ok,nein)=>{const id=++this.n;const t=setTimeout(()=>nein(new Error('CDP Zeit '+method)),6000);this.w.set(id,d=>{clearTimeout(t);ok(d.result)});this.ws.send(JSON.stringify({id,method,params}))})}
 async evaluate(f,arg){const x=typeof f==='string'?f:`(${f})(${JSON.stringify(arg??null)})`;let r;for(let v=0;;v++)try{r=await this.cmd('Runtime.evaluate',{expression:TIEF+x,awaitPromise:true,returnByValue:true});break}catch(e){if(v>2)throw e;console.log('App nach vorne holen');sh('adb shell am start -n de.devsven.thinkkira/.MainActivity')}if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value}
 async waitForSelector(q,{timeout=30000}={}){const e=Date.now()+timeout;while(Date.now()<e){if(await this.evaluate(`!!__t(${JSON.stringify(q)})`).catch(()=>false))return;await w(500)}bild('fehler');throw new Error('fehlt: '+q)}
 innerText(q){return this.evaluate(`__t(${JSON.stringify(q)})?.innerText||''`)}
 async tippe(q,text){const o=await this.evaluate(`(()=>{const r=__t(${JSON.stringify(q)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,devicePixelRatio]})()`);sh(`adb shell input tap ${Math.round(o[0]*o[2])} ${Math.round(o[1]*o[2]+253)}`);await w(1500);sh('adb shell input text '+text);await w(500)}}
let letzte='';
const ziele=async()=>{const pid=sh('adb shell pidof de.devsven.thinkkira').trim();sh(`adb forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);return fetch('http://127.0.0.1:9333/json/list').then(r=>r.json())};
const seite=async(_,re)=>{for(let i=0;i<80;i++){try{const z=await ziele();letzte=JSON.stringify(z.map(x=>x.url));const t=z.find(x=>x.type==='page'&&re.test(x.url));if(t){const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((ok,nein)=>{ws.onopen=ok;ws.onerror=()=>nein(new Error('WS'))});return new Seite(ws)}}catch(e){letzte=String(e.cause||e).slice(0,200)}await w(700)}console.log('Seiten:',letzte);return null};
const verbinden=async()=>({close:async()=>{}});
(async()=>{
 sh('adb reverse tcp:18123 tcp:18123'); sh('adb shell pm grant de.devsven.thinkkira android.permission.BLUETOOTH_SCAN || true'); sh('adb shell pm grant de.devsven.thinkkira android.permission.BLUETOOTH_CONNECT || true'); sh('adb shell pm grant de.devsven.thinkkira android.permission.POST_NOTIFICATIONS || true');
 await w(20000); const start=()=>sh('adb shell am start -n de.devsven.thinkkira/.MainActivity'); start(); let b=await verbinden(); let p=await seite(b,/^https?:\/\/localhost/); await p.waitForSelector('.tk-f-knopf',{timeout:60000}); await p.evaluate(()=>localStorage.setItem('tk-anim','aus'));
 const los=async()=>{await p.evaluate(()=>{document.querySelector('#tk-fern-adresse').value='http://127.0.0.1:18123/lovelace';document.querySelector('.tk-f-los').click()})};
 const meld=async()=>p.evaluate(()=>document.querySelector('.tk-f-meldung')?.innerText);
 await p.evaluate(()=>document.querySelector('.tk-f-knopf').click()); await los(); await w(6000); bild('1-anmeldeseite'); sh('adb shell input keyevent 4'); await w(1500); pr(/abgebrochen/.test(await meld()),'Zurück bricht ab: '+await meld());
 const an=async(n,foto)=>{await los(); const l=await seite(b,/18123\/auth\/authorize/); if(!l){bild('fehler');console.log(await meld());throw new Error('Anmeldeseite fehlt')} await l.waitForSelector('input[autocomplete="username"]',{timeout:60000}); await l.tippe('input[autocomplete="username"]',n); await l.tippe('input[type="password"]','test1234'); await w(1000); if(foto)bild(foto); sh('adb shell input keyevent 66'); await w(6000); if(/abgebrochen/.test(await meld()))console.log('Eingabe',n)};
 await an('sven','2-eingabe'); console.log(await meld()); pr(/3 Geräte/.test(await meld()),'angemeldet'); bild('3-angemeldet'); await p.evaluate(()=>document.querySelector('.tk-fern > button:last-child').click());
 const anzahl=()=>p.evaluate(()=>document.querySelectorAll('.tk-verbunden').length); const warte=async(n,ms)=>{const e=Date.now()+ms;while(Date.now()<e&&(await anzahl())!==n)await w(500);return (await anzahl())===n};
 pr(await warte(3,60000),'drei Geräte verbunden'); bild('4-start');
 pr(await p.evaluate(()=>window.Capacitor.Plugins.TkHaus.anfrage({pfad:'../../states'}).then(()=>false,()=>true)),'andere Pfade gesperrt');
 const prefs=(()=>{try{return sh('adb shell run-as de.devsven.thinkkira cat shared_prefs/tk-haus.xml')}catch{return ''}})(); pr(/zugang/.test(prefs)&&!/18123/.test(prefs),'verschlüsselt gespeichert');
 sh('adb shell am force-stop de.devsven.thinkkira'); await b.close().catch(()=>{}); await w(2000); start(); b=await verbinden(); p=await seite(b,/^https?:\/\/localhost/); await p.waitForSelector('.tk-f-knopf',{timeout:60000}); pr(await warte(3,60000),'nach Neustart von selbst verbunden');
 sh('adb shell input keyevent 3'); await w(60000); start(); await w(6000); pr(await warte(3,40000),'nach 1 Minute im Hintergrund');
 await st('sperren'); pr(await warte(0,60000),'in HA gesperrt: getrennt'); await w(1000); pr(/neu anmelden/.test(await p.innerText('.tk-f-knopf')),'Hinweis '+await p.innerText('.tk-f-knopf')); bild('5-gesperrt');
 console.log(mist?mist+' FEHLER':'ALLES OK'); process.exit(mist?1:0);
})().catch(e=>{console.error(e);try{bild('fehler')}catch{}process.exit(1)});
