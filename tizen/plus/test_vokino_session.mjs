import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {webcrypto} from 'node:crypto';
const read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8'),flush=()=>new Promise(r=>setImmediate(r));
const pm={exports:{}};vm.runInNewContext(read('./vokino-session-protocol.js'),{module:pm});const protocol=pm.exports;
const bm={exports:{}};vm.runInNewContext(read('./vokino-session-broker.js'),{module:bm,exports:bm.exports,require:n=>{assert.equal(n,'./vokino-session-protocol.js');return protocol;}});
let disk=null;const store={read:()=>disk,write:v=>disk=JSON.parse(JSON.stringify(v))};let broker=bm.exports.create(store,()=>1000);
const player={appId:protocol.player,isTrusted:true},home={appId:protocol.home,isTrusted:true},service={appId:protocol.service,isTrusted:true};
const first={version:1,state:'connected',base:'http://api.vokino.pro/v2',token:'FAKE_FIRST_SESSION'};
assert.equal(protocol.session({...first,base:'https://api.vokino.pro.evil.test/v2'}),null);assert.equal(protocol.session({...first,base:'https://user:password@api.vokino.pro/v2'}),null);assert.equal(protocol.session({...first,base:'https://api.vokino.pro/v2?token=private'}),null);
assert.equal(broker.handle({op:'put',session:first},home),null,'The home client cannot pretend to be the source widget');
assert.equal(broker.handle({op:'put',session:first},{...player,isTrusted:false}),null,'Unsigned or differently signed senders are rejected');
assert.equal(broker.handle({op:'get'},player),null,'The source widget cannot read stored credentials back');
assert.equal(broker.handle({op:'put',session:first,request:'one'},player).request,'one');assert.equal(disk.session.base,'https://api.vokino.pro/v2');
assert.equal(JSON.stringify(broker.status()).includes(first.token),false,'The public status response excludes the session');
broker=bm.exports.create(store,()=>2000);assert.equal(broker.handle({op:'get'},home).session.token,first.token,'Session survives broker restart');
const oldRevision=broker.snapshot().revision;broker.handle({op:'put',session:first},player);assert.equal(broker.snapshot().revision,oldRevision,'Repeated storage polls do not rewrite the session');
const broken=bm.exports.create({read:()=>disk,write(){throw new Error('Full disk');}},()=>3000);assert.throws(()=>broken.handle({op:'put',session:{...first,token:'FAKE_SECOND_SESSION'}},player));assert.equal(broken.snapshot().session.token,first.token,'A failed write cannot acknowledge an unpersisted session');
function storageClass(){return class Storage{constructor(){this.values=new Map();}getItem(k){return this.values.get(k)||null;}setItem(k,v){this.values.set(k,String(v));}removeItem(k){this.values.delete(k);}};}
const Storage=storageClass(),localStorage=new Storage();let receiver,producerListener;const timers=[],intervals=[],network=[],events=[];
const box={console,URL,Number,Promise,Uint8Array,TextEncoder,crypto:webcrypto,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},Date,localStorage,
 document:{hidden:false,addEventListener(){}},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},setInterval:(fn,ms)=>{intervals.push({fn,ms});return intervals.length;},clearTimeout(){},
 dispatchEvent:e=>events.push(e),VoKinoProgress:{cancel(){events.push('cancel');}},VoKinoBridge:{refresh(v){assert.equal(v,true);events.push('refresh');}},FMTVSessionProtocol:protocol,
 tizen:{application:{getAppInfo(){}},messageport:{requestTrustedLocalMessagePort(){return {addMessagePortListener:fn=>receiver=fn};},requestTrustedRemoteMessagePort(id,name){assert.equal(id,protocol.service);return {sendMessage:data=>{network.push(data);receiver(protocol.encode(broker.handle(protocol.decode(data),home)),service);}};}}}};
box.window=box;vm.createContext(box);vm.runInContext(read('./vokino-session.js'),box);
await box.VoKinoSession.accept(broker.snapshot(),service);let account=JSON.parse(localStorage.getItem('fmtv.vokino.account'));assert.equal(account.token,first.token);assert.equal(account.source,'vokino-plus');assert.ok(account.key.length===16);
const firstPacket=broker.snapshot();broker.handle({op:'put',session:{...first,token:'FAKE_NEW_LOGIN_TOKEN'}},player);await box.VoKinoSession.accept(broker.snapshot(),service);assert.equal(JSON.parse(localStorage.getItem('fmtv.vokino.account')).token,'FAKE_NEW_LOGIN_TOKEN','A repeated login updates the local account');
await box.VoKinoSession.accept(firstPacket,service);assert.equal(JSON.parse(localStorage.getItem('fmtv.vokino.account')).token,'FAKE_NEW_LOGIN_TOKEN','Old replies cannot restore a revoked token');
await box.VoKinoSession.accept({...broker.snapshot(),session:first},{...service,isTrusted:false});assert.equal(JSON.parse(localStorage.getItem('fmtv.vokino.account')).token,'FAKE_NEW_LOGIN_TOKEN');
broker.handle({op:'put',session:{version:1,state:'signed-out'}},player);await box.VoKinoSession.accept(broker.snapshot(),service);assert.equal(localStorage.getItem('fmtv.vokino.account'),null,'Logout removes the paired account');
assert.equal(JSON.stringify(events).includes(first.token),false,'DOM events never carry credentials');
const PlayerStorage=storageClass(),playerStorage=new PlayerStorage(),sourceTimers=[],sourceIntervals=[];playerStorage.setItem('auth_token','FAKE_PLAYER_START_TOKEN');
const source={URL,Storage:PlayerStorage,localStorage:playerStorage,FMTVSessionProtocol:protocol,Date,console,App:{domain_url:'http://api.vokino.pro/v2'},setTimeout:fn=>{sourceTimers.push(fn);return 1;},setInterval:fn=>{sourceIntervals.push(fn);return 1;},document:{hidden:false,addEventListener(){}},addEventListener(){},
 tizen:{application:{launch(id,ok){assert.equal(id,protocol.service);ok();},getCurrentApplication(){return {getRequestedAppControl:()=>null};}},messageport:{requestTrustedLocalMessagePort(){return {addMessagePortListener:fn=>producerListener=fn};},requestTrustedRemoteMessagePort(){return {sendMessage:data=>{const packet=protocol.decode(data),reply=broker.handle(packet,player);producerListener(protocol.encode(reply),service);}};}}}};source.window=source;vm.createContext(source);vm.runInContext(read('./vokino-plus/session.js'),source);source.FMTVVoKinoSession.publish();assert.equal(broker.snapshot().session.token,'FAKE_PLAYER_START_TOKEN');
playerStorage.setItem('auth_token','FAKE_PLAYER_RELOGIN_TOKEN');while(sourceTimers.length)sourceTimers.shift()();assert.equal(broker.snapshot().session.token,'FAKE_PLAYER_RELOGIN_TOKEN','The actual storage-write hook publishes relogin without user action');
playerStorage.setItem('auth_token','');while(sourceTimers.length)sourceTimers.shift()();assert.equal(broker.snapshot().session.state,'signed-out');
assert.equal(JSON.stringify(source.FMTVVoKinoSession.status()).includes('FAKE_'),false);
broker.handle({op:'put',session:{...first,token:'FAKE_PRIVATE_FILE_TOKEN'}},player);
let privateReads=0;
box.tizen.messageport.requestTrustedRemoteMessagePort=()=>{throw new Error('Same-package message reply unavailable');};
box.tizen.filesystem={resolve(path,ok,fail,mode){assert.equal(path,'wgt-private/fmtv-vokino-session.json');assert.equal(mode,'r');privateReads++;ok({readAsText:done=>done(JSON.stringify(disk))});}};
await new Promise(resolve=>box.VoKinoSession.refresh(resolve));
assert.equal(privateReads,1);assert.equal(JSON.parse(localStorage.getItem('fmtv.vokino.account')).token,'FAKE_PRIVATE_FILE_TOKEN','The private package file remains usable when service/UI port replies are unavailable');
assert.equal(box.VoKinoSession.status().state,'connected');
box.tizen.filesystem.resolve=(path,ok)=>ok({readAsText:done=>done('{broken')});
await new Promise(resolve=>box.VoKinoSession.refresh(resolve));
assert.equal(JSON.parse(localStorage.getItem('fmtv.vokino.account')).token,'FAKE_PRIVATE_FILE_TOKEN','An incomplete private read cannot replace the last valid session');
console.log('Passed: trusted peer isolation, API allowlist, private restart persistence, token rotation, logout, stale replies, write failures and automatic VoKino storage hooks.');
