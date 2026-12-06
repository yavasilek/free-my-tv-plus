/* Explicit emulator-only acceptance test. Never signs in or marks real MyShows episodes. */
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import {connectDevice} from './device.mjs';
const serial = process.argv[2] || 'emulator-5580';
if (!/^emulator-\d+$/.test(serial)) throw Error('Acceptance tests only run on an explicitly named emulator');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [], sockets = [];
let device, home, provider, dream;
async function reconnect(host='home') {
  for(let n=0;n<40;n++) try {device=await connectDevice(serial);const view=await device.attach(host);sockets.push(view);return view;} catch(e){if(n===39)throw e;await sleep(150);}
}
async function wait(fn, label) {for(let n=0;n<240;n++){if(await fn())return;await sleep(150);}throw Error(label);}
function front(){return device.command(['shell','dumpsys','activity','activities']).split('\n').find(line=>line.includes('mResumedActivity'))||'';}
function key(code,long=false){device.command(['shell','input','keyevent',...(long?['--longpress']:[]),String(code)]);}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0XcAAAAASUVORK5CYII=','base64');
const keyId='a'.repeat(32),redirectId='r'.repeat(32);
const server=http.createServer((req,res)=>{
  if(req.url.startsWith('/api/webhook/'+redirectId)){res.writeHead(302,{Location:'http://example.invalid/never'});res.end();return;}
  if(req.url.startsWith('/myshows/poster')){res.writeHead(200,{'Content-Type':'image/png'});res.end(png);return;}
  if(req.method==='POST'){res.writeHead(204);res.end();return;}
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({version:1,weather:{temperature:5.5,condition:'cloudy'},rooms:[{name:'Тестовая комната',temperature:22.5,humidity:45}]}));
});
await new Promise(resolve=>server.listen(8769,'127.0.0.1',resolve));
try {
  home=await reconnect();await wait(()=>home.evaluate('!!window.FreeMyTV'),'home initialization');
  assert.equal(await home.evaluate('TV.name'),'android');
  assert.ok(await home.evaluate('FMTVPlatform.call("apps").some(a=>a.id==="ru.kinopoisk.tv")'),'Install the three fixture apps first');
  await home.evaluate('Prefs.set("shelf",FMTVPlatform.defaultShelf());VoKinoBridge.setFavorites(Prefs.shelf());FreeMyTV.refreshTopControls();');
  assert.equal(await home.evaluate('TopControls.kinopoiskApp()'),'ru.kinopoisk.tv');
  assert.equal(await home.evaluate('TopControls.iviApp()'),'ru.ivi.client');
  checks.push('native installed-app discovery and service/favorite gating');
  assert.equal(await home.evaluate('fetch("http://10.0.2.2:8769/api/webhook/'+keyId+'").then(r=>r.json()).then(r=>r.rooms[0].temperature)'),22.5);
  assert.equal(await home.evaluate('fetch("http://10.0.2.2:8769/api/webhook/'+keyId+'",{method:"POST",body:"fixture"}).then(r=>r.status)'),204);
  assert.equal(await home.evaluate('fetch("http://10.0.2.2:8769/myshows/poster",{headers:{Authorization:"Bearer FAKE_HELPER_KEY"}}).then(r=>r.blob()).then(r=>r.size)'),png.length);
  assert.equal(await home.evaluate('fetch("http://10.0.2.2:8769/api/webhook/'+redirectId+'").then(()=>false,()=>true)'),true);
  checks.push('native HA JSON/204, authenticated binary posters and redirect refusal');
  await home.evaluate('VoKinoSearch.open();');
  await wait(()=>home.evaluate('document.activeElement.id==="vokino-search-query"'),'keyboard input focus');
  await home.evaluate('document.getElementById("vokino-search-query").value="Matrix";document.getElementById("vokino-search-query").dispatchEvent(new Event("input",{bubbles:true}));');
  await wait(()=>home.evaluate('VoKinoBridge.searchState.query==="Matrix"&&!VoKinoBridge.searchState.loading'),'live search');
  assert.ok(await home.evaluate('VoKinoBridge.searchState.items.length>0'));
  await wait(()=>home.evaluate('innerHeight<900'),'keyboard resize');
  assert.equal(await home.evaluate('innerWidth'),1920);
  checks.push('first live search without Enter and fullscreen TV IME resize');
  key(4);await home.evaluate('VoKinoSearch.close();');
  await home.evaluate('window.__nativeFetch=window.fetch;window.fetch=function(url,options){if(String(url).includes("kinopoiskapiunofficial.tech"))return Promise.resolve(new Response(JSON.stringify({kinopoiskHDId:"0123456789abcdef0123456789abcdef"}),{status:200}));return window.__nativeFetch(url,options);};KinopoiskCatalog.setKey("FAKE_ANDROID_KINOPOISK_TEST_KEY");KinopoiskCatalog.launch({id:"301",title:"Fixture"},function(){});');
  await wait(()=>front().includes('ru.kinopoisk.tv/'),'Kinopoisk native intent');key(4);
  await wait(()=>front().includes('io.freemytv.plus/.HomeActivity'),'return from Kinopoisk');
  await home.evaluate('IviCatalog.launch({id:"67139",title:"Fixture",type:"video"},function(){});');
  await wait(()=>front().includes('ru.ivi.client/'),'Ivi native intent');key(4);
  await wait(()=>front().includes('io.freemytv.plus/.HomeActivity'),'return from Ivi');
  await home.evaluate('TV.launch("com.teamsmart.videomanager.tv",null,function(){});');
  await wait(()=>front().includes('com.teamsmart.videomanager.tv/'),'SmartTube launch');key(4);
  checks.push('native cinema deep links, SmartTube launch and Android Back return');
  await home.evaluate('TV.launch("io.freemytv.plus.vokino",null,function(){});');
  await wait(()=>front().includes('io.freemytv.plus/.VoKinoActivity'),'VoKino activity');
  provider=await reconnect('vokino');await wait(()=>provider.evaluate('!!window.App&&!!window.AndroidVoKino'),'provider initialization');
  assert.equal(await provider.evaluate('typeof FmtvAndroid'),'undefined');
  assert.equal(await provider.evaluate('FmtvSession.publish(JSON.stringify({state:"connected",base:"https://other.invalid/v2",token:"FAKE_BAD_TOKEN"}))'),false);
  await provider.evaluate('localStorage.setItem("auth_token","FAKE_ANDROID_TEST_LOGIN_A");');await sleep(150);key(4,true);
  await wait(()=>front().includes('io.freemytv.plus/.HomeActivity'),'long Back return');
  await wait(()=>home.evaluate('JSON.parse(localStorage.getItem("fmtv.vokino.account")||"{}").token==="FAKE_ANDROID_TEST_LOGIN_A"'),'automatic session import');
  assert.equal(await home.evaluate('typeof FmtvSession'),'undefined');
  checks.push('real provider loading, bridge isolation, native storage-write hook and automatic account import');
  await home.evaluate('TV.launch("io.freemytv.plus.vokino",null,function(){});');provider=await reconnect('vokino');
  await provider.evaluate('FmtvSession.publish(JSON.stringify({state:"connected",base:"https://api.vokino.pro/v2",token:"FAKE_ANDROID_TEST_LOGIN_B"}));');key(4,true);
  await wait(()=>home.evaluate('JSON.parse(localStorage.getItem("fmtv.vokino.account")||"{}").token==="FAKE_ANDROID_TEST_LOGIN_B"'),'token rotation');
  for(const socket of sockets)try{socket.close();}catch{}
  device.command(['shell','am','force-stop','io.freemytv.plus']);device.command(['shell','am','start','-n','io.freemytv.plus/.HomeActivity']);home=await reconnect();
  await wait(()=>home.evaluate('window.VoKinoSession&&VoKinoSession.status().state==="connected"'),'persistent session restart');
  assert.equal(await home.evaluate('JSON.parse(localStorage.getItem("fmtv.vokino.account")||"{}").token'),'FAKE_ANDROID_TEST_LOGIN_B');
  checks.push('token rotation and APK-private persistence across process restart');
  await home.evaluate('AndroidSettings.apply({climate:"http://10.0.2.2:8769/api/webhook/'+keyId+'",relay:"",helper:"",key:""});VoKinoSections.enable("history",false);VoKinoSections.enable("favorites",false);VoKinoSections.enable("popular",true);Prefs.set("saver","photos");Prefs.set("saverWatch",true);location.reload();');
  await wait(()=>home.evaluate('!!window.HomeClimate&&document.body.innerText.includes("Тестовая комната")'),'room readings');
  device.command(['shell','settings','put','secure','screensaver_components','io.freemytv.plus/.PlusDream']);
  device.command(['shell','am','start','-n','com.android.systemui/.Somnambulator']);dream=await reconnect('dream');
  await wait(()=>dream.evaluate('!!window.FreeMyTV&&document.getElementById("saver").classList.contains("on")'),'native Dream photo mode');
  await wait(()=>dream.evaluate('[].some.call(document.querySelectorAll("#saver .photo"),n=>n.style.backgroundImage.includes("https:"))'),'screensaver photos');
  assert.ok(await dream.evaluate('document.body.innerText.includes("Тестовая комната")'));
  key(23);await wait(()=>front().includes('io.freemytv.plus/.VoKinoActivity'),'watch from Android Dream');
  checks.push('native Android Dream with photos, clock, weather, room readings and OK card launch');
  console.log(JSON.stringify({passed:true,serial,checks}));
} finally {
  for(const socket of sockets)try{socket.close();}catch{}
  server.closeAllConnections();server.close();
}
