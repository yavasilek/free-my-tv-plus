import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const read = name => fs.readFileSync(new URL('web/' + name, import.meta.url), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const values = new Map(), requests = [], calls = [], events = [], timers = [];
let session = {}, refreshes = 0;
const installed = [
  {id:'io.freemytv.plus.vokino',service:'vokino'},
  {id:'com.google.android.youtube.tv',service:'youtube'},
  {id:'com.teamsmart.videomanager.tv',service:'youtube',preferred:true},
  {id:'ru.kinopoisk.tv',service:'kinopoisk'}, {id:'ru.ivi.client',service:'ivi'}];
const bus = new EventTarget(), document = new EventTarget();
class CustomEvent extends Event {constructor(name, options){super(name);this.detail=options.detail;}}
const box = {console, Promise, Headers, Response, URL, Uint8Array, TextEncoder, crypto:webcrypto, DOMException, Event, CustomEvent,
  AbortController, atob, document, location:{href:'https://home.fmtv.local/index.html',origin:'https://home.fmtv.local'},
  setTimeout:(fn,delay)=>{timers.push({fn,delay});return timers.length;},clearTimeout(){},setInterval(){return 1;},
  fetch:async()=>new Response('local asset'),
  localStorage:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)},
  dispatchEvent:event=>{events.push(event.detail);return bus.dispatchEvent(event);},
  FmtvAndroid:{call(action,text){const data=JSON.parse(text);calls.push({action,data});return JSON.stringify(action==='apps'?installed:action==='session'?session:action==='launch'?{ok:true}:{});},request(id,url,options){requests.push({id,url,options:JSON.parse(options)});}},
  VoKinoBridge:{refresh:()=>refreshes++},VoKinoProgress:{cancel(){}},Data:{settingsChanged(){}},Date};
box.window=box;vm.createContext(box);vm.runInContext(read('platform.js'),box);
assert.equal(box.TV.tvPlus(),'','Samsung TV Plus is not an Android input');
let hub=true;box.TV.smartHub(ok=>hub=ok);assert.equal(hub,false,'Samsung Smart Hub has a safe Android fallback');
assert.deepEqual(Array.from(box.FMTVPlatform.defaultShelf()),['io.freemytv.plus.vokino','com.teamsmart.videomanager.tv','ru.kinopoisk.tv','ru.ivi.client']);
assert.equal(box.FMTVPlatform.catalogApp('kinopoisk',['ru.kinopoisk.tv']),'ru.kinopoisk.tv');
assert.equal(box.FMTVPlatform.catalogApp('kinopoisk',[]),'');
let accepted=false;box.FMTVPlatform.openKinopoisk('ru.kinopoisk.tv','301','0123456789abcdef0123456789abcdef',ok=>accepted=ok);
assert.equal(accepted,true);assert.equal(calls.at(-1).data.service,'kinopoisk');
const json=box.fetch('https://api.vokino.pro/v2/list');box.AndroidPlus.complete(requests.at(-1).id,{status:200,body:'{"type":"list"}'});assert.equal((await(await json).json()).type,'list');
const empty=box.fetch('http://homeassistant.local:8123/api/webhook/FAKE',{method:'POST'});box.AndroidPlus.complete(requests.at(-1).id,{status:204,body:''});assert.equal((await empty).status,204,'HA 204 responses resolve without an invalid Response body');
const binary=box.fetch('http://homeassistant.local:8765/myshows/poster');box.AndroidPlus.complete(requests.at(-1).id,{status:200,body:'AQIDBA==',binary:true,headers:{'Content-Type':'image/png'}});assert.deepEqual([...new Uint8Array(await(await binary).arrayBuffer())],[1,2,3,4]);
const control=new AbortController(),aborted=box.fetch('https://api.vokino.pro/v2/slow',{signal:control.signal});control.abort();await assert.rejects(aborted,{name:'AbortError'});assert.equal(calls.at(-1).action,'cancel');
const failed=box.fetch('https://api.vokino.pro/v2/list?token=FAKE_PRIVATE_VALUE');box.AndroidPlus.complete(requests.at(-1).id,{error:true});await assert.rejects(failed,error=>!error.message.includes('FAKE_PRIVATE_VALUE'));
assert.equal(await(await box.fetch('https://home.fmtv.local/icon/example.png')).text(),'local asset');
vm.runInContext(read('session.js'),box);
session={state:'connected',base:'https://api.vokino.pro/v2',token:'FAKE_ANDROID_LOGIN_A'};await new Promise(resolve=>box.VoKinoSession.refresh(resolve));
const first=JSON.parse(values.get('fmtv.vokino.account'));assert.equal(first.source,'vokino-plus');assert.equal(first.key.length,16);
session={...session,token:'FAKE_ANDROID_LOGIN_B'};await new Promise(resolve=>box.VoKinoSession.refresh(resolve));assert.notEqual(JSON.parse(values.get('fmtv.vokino.account')).key,first.key);assert.ok(refreshes>=2);
session={state:'signed-out'};await new Promise(resolve=>box.VoKinoSession.refresh(resolve));assert.equal(values.has('fmtv.vokino.account'),false);
assert.equal(JSON.stringify(events).includes('FAKE_ANDROID_LOGIN'),false,'Session events contain status only');
vm.runInContext(read('settings.js'),box);
assert.equal(box.AndroidSettings.apply({climate:'http://public.example/api/webhook/FAKE',relay:'',helper:'',key:''}),false);
assert.equal(box.AndroidSettings.apply({climate:'http://192.168.2.59:8123/api/webhook/'+'a'.repeat(32),relay:'',helper:'http://homeassistant.local:8765/',key:'FAKE_HELPER_KEY_'+'a'.repeat(32)}),true);
assert.ok(values.has('fmtv.home.climate.v1'));assert.ok(values.has('fmtv.myshows.catalog.v1'));
assert.equal(box.AndroidSettings.apply({climate:'',relay:'http://homeassistant.local:8123/api/webhook/'+'a'.repeat(24),helper:'',key:''}),true,'Existing 24-character progress webhook IDs remain supported');
let savedShelf=['io.freemytv.plus.vokino','ru.ivi.client'], installedNotice=true;
installed.push({id:'org.smarttube.stable',service:'youtube',preferred:true});
box.Prefs={shelf:()=>savedShelf,set:(key,value)=>{assert.equal(key,'shelf');savedShelf=Array.from(value);}};
box.FreeMyTV={poke(){}};
const nativeCall=box.FmtvAndroid.call;
box.FmtvAndroid.call=(action,text)=>action==='smarttubeInstalled'?JSON.stringify({installed:installedNotice?(installedNotice=false,true):false}):nativeCall(action,text);
box.AndroidPlus.resume();assert.deepEqual(savedShelf,['io.freemytv.plus.vokino','ru.ivi.client','org.smarttube.stable'],'An explicit installation appends SmartTube without removing or reordering favorites');
box.AndroidPlus.resume();assert.equal(savedShelf.filter(id=>id==='org.smarttube.stable').length,1,'Returning again cannot duplicate the tile');
console.log('Passed: Android installed apps/favorites, native card launch, JSON/204/binary transport, abort, sanitized errors, private session rotation/logout, Home Assistant setup and SmartTube installation dock refresh.');
