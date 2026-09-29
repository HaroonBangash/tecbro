import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const profile=`${process.env.TEMP}/hh-${Date.now()}`;
const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--hide-scrollbars','--force-prefers-reduced-motion','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let endpoint=null;
for(let i=0;i<80;i++){try{const l=readFileSync(`${profile}/DevToolsActivePort`,'utf8').split(String.fromCharCode(10));if(l[0]&&l[1]){endpoint=`http://127.0.0.1:${l[0].trim()}`;break;}}catch{}await sleep(250);}
let ws;for(let i=0;i<40;i++){try{const list=await (await fetch(`${endpoint}/json`)).json();const pg=list.find(t=>t.type==='page');if(pg){ws=new WebSocket(pg.webSocketDebuggerUrl);break;}}catch{}await sleep(250);}
await new Promise(r=>ws.addEventListener('open',r));
let id=0;const pend=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}});
const send=(m,p={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method:m,params:p}));});
const ev=async e=>(await send('Runtime.evaluate',{expression:e,returnByValue:true})).result?.result?.value;
await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
await send('Network.setCacheDisabled',{cacheDisabled:true});
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
const HERO = `(() => {
  const pick = sels => { for (const s of sels) { const e = document.querySelector(s); if (e) return e; } return null; };
  const hero = pick(['.hero', '.elementor-element-917733f']);
  if (!hero) return 'no hero';
  const hr = hero.getBoundingClientRect();
  const rows = [['HERO', Math.round(hr.top + window.scrollY), Math.round(hr.height)]];
  for (const el of hero.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.height < 30 || r.width < 60) continue;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 22);
    const tag = el.tagName.toLowerCase();
    if (!t && tag !== 'img') continue;
    rows.push([tag + ' ' + (t || 'img'), Math.round(r.top + window.scrollY), Math.round(r.height)]);
  }
  return rows.slice(0, 14).map(r => r[0] + ' top' + r[1] + ' h' + r[2]).join(' || ');
})()`;
const REPORT = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('body > *, main > *, main > * > *')) {
    const r = el.getBoundingClientRect();
    if (r.height < 60 || r.width < window.innerWidth * 0.8) continue;
    const t = (el.innerText || '').replace(/\s+/g,' ').trim().slice(0, 34);
    out.push(Math.round(r.height) + '  ' + t);
  }
  return out.join(' || ');
})()`;
for (const [name, url] of [['wordpress','http://127.0.0.1:8090/'],['next','http://127.0.0.1:3000/']]) {
  await send('Page.navigate',{url});
  for(let i=0;i<50;i++){const s=await ev('document.readyState+"|"+(document.body?document.body.children.length:0)');if(typeof s==='string'&&s.startsWith('complete')&&+s.split('|')[1]>0)break;await sleep(400);}
  await ev('window.scrollTo(0,document.body.scrollHeight);window.scrollTo(0,0);');
  await sleep(2500);
  console.log('\n=== '+name+' ===');
  const r = await ev(REPORT);
  for (const line of String(r).split(' || ')) console.log('  '+line);
}
ws.close();proc.kill();process.exit(0);
