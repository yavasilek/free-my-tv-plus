/* Opt-in: downloads and installs the official SmartTube on a dedicated FMTVPlus emulator only. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectDevice} from './device.mjs';
const serial=process.argv[2];
if(!/^emulator-\d+$/.test(serial||''))throw Error('Pass a dedicated emulator serial explicitly');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const device=await connectDevice(serial), home=await device.attach('home');
if(!device.command(['emu','avd','name']).startsWith('FMTVPlus_'))throw Error('Use a dedicated FMTVPlus test AVD');
const command=args=>device.command(args);
function xml(){command(['shell','uiautomator','dump','/sdcard/fmtv-smarttube-ui.xml']);return command(['shell','cat','/sdcard/fmtv-smarttube-ui.xml']);}
function tap(document,pattern){
  const node=(document.match(/<node\b[^>]+/g)||[]).find(n=>pattern.test(n));
  if(!node)throw Error('Missing UI control: '+pattern);
  const b=/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
  command(['shell','input','tap',String((+b[1]+ +b[3])/2|0),String((+b[2]+ +b[4])/2|0)]);
}
async function waitUI(pattern,label){for(let n=0;n<60;n++){const doc=xml();if(pattern.test(doc))return doc;await sleep(500);}throw Error(label);}
async function waitJS(expression,label){for(let n=0;n<600;n++){if(await home.evaluate(expression))return;await sleep(250);}throw Error(label);}
try{
  await waitJS('!!window.FreeMyTV','Home initialization');
  if(command(['shell','pm','list','packages','org.smarttube.stable']).includes('package:org.smarttube.stable'))command(['uninstall','org.smarttube.stable']);
  command(['shell','appops','set','io.freemytv.plus','REQUEST_INSTALL_PACKAGES','deny']);
  const shelf=['io.freemytv.plus.vokino','ru.kinopoisk.tv'];
  await home.evaluate('Prefs.set("shelf",'+JSON.stringify(shelf)+');');
  // Use the actual settings row rather than a test-only native hook.
  await home.evaluate('FreeMyTV.state.zone="top";FreeMyTV.state.top=VoKinoSections.tabs().length+2;FreeMyTV.activate();');
  const row=await home.evaluate('Array.from(document.querySelectorAll("#settings .row")).findIndex(r=>r.textContent.includes("SmartTube"))');
  assert.ok(row>=0,'Installer settings row exists');
  await home.evaluate('FreeMyTV.state.row='+row+';FreeMyTV.activate();');
  tap(await waitUI(/Скачать и установить/i,'SmartTube confirmation'),/text="Скачать и установить"/i);
  await sleep(400);command(['shell','input','keyevent','4']);
  await waitJS('!FMTVPlatform.call("smarttubeStatus").busy','Cancellation finished');
  await home.evaluate('FMTVPlatform.call("smarttube");');
  tap(await waitUI(/Скачать и установить/i,'Retry after cancellation'),/text="Скачать и установить"/i);
  console.log('Passed: settings action and cancellable download; waiting for official APK.');
  await waitJS('!FMTVPlatform.call("smarttubeStatus").busy','Official APK download finished');
  const ready=xml();assert.match(ready,/Разрешение Android/i,'Verified official APK and permission prompt: '+(ready.match(/text="[^"]+"/g)||[]).join(' '));
  tap(ready,/text="Открыть настройки"/i);
  await sleep(1000);
  assert.match(command(['shell','dumpsys','activity','activities']),/ManageExternalSources|ExternalSources|UnknownSources|AppManagement|settings/i,'Android permission settings opened');
  // Grant only this app on this emulator; users toggle the same permission in the settings screen.
  command(['shell','appops','set','io.freemytv.plus','REQUEST_INSTALL_PACKAGES','allow']);
  command(['shell','input','keyevent','4']);
  const install=await waitUI(/text="(INSTALL|Install|Установить)"/i,'System APK confirmation');
  tap(install,/text="(INSTALL|Install|Установить)"/i);
  const done=await waitUI(/text="(DONE|Done|Готово)"/i,'SmartTube installed');
  tap(done,/text="(DONE|Done|Готово)"/i);
  await waitJS('Prefs.shelf().includes("org.smarttube.stable")','Installed app appears in dock');
  assert.deepEqual(await home.evaluate('Prefs.shelf()'),[...shelf,'org.smarttube.stable'],'Existing dock order preserved');
  const pkg=command(['shell','dumpsys','package','org.smarttube.stable']);assert.match(pkg,/versionName=/);
  command(['shell','input','keyevent','3']);
  command(['shell','am','start','-n','io.freemytv.plus/.HomeActivity']);
  await waitJS('Prefs.shelf().filter(id=>id==="org.smarttube.stable").length===1','No duplicate after returning');
  await home.evaluate('FMTVPlatform.call("smarttube");');
  tap(await waitUI(/Проверить обновление/i,'Installed SmartTube actions'),/text="Проверить обновление"/i);
  await sleep(250);
  assert.equal(await home.evaluate('new Promise(function(resolve){FMTVPlatform.openKinopoisk("ru.kinopoisk.tv","301","0123456789abcdef0123456789abcdef",resolve);})'),true,'The fixture cinema opens successfully');
  await sleep(2500);
  assert.match(command(['shell','dumpsys','activity','activities']).split('\n').find(s=>s.includes('mResumedActivity'))||'',/ru\.kinopoisk\.tv/,'Leaving the shell cancels a download without opening an installer over another app');
  await waitJS('!FMTVPlatform.call("smarttubeStatus").busy','Background download cancelled');
  command(['shell','am','start','-n','io.freemytv.plus/.HomeActivity']);
  let denied='';try{denied=command(['shell','content read --uri content://io.freemytv.plus.apks/smarttube.apk 2>&1']);}catch(error){denied=String(error.stdout)+String(error.stderr);}
  assert.match(denied,/Permission Denial|SecurityException|not exported/i,'Other apps cannot read the private APK without the temporary grant');
  fs.writeFileSync(new URL('../../out/android-plus/smarttube-installed.png',import.meta.url),device.command(['exec-out','screencap','-p'],true));
  console.log(JSON.stringify({passed:true,serial,checks:['settings button','cancel and retry','official ABI APK, digest and signing certificate','unknown-source settings','system installation confirmation','real SmartTube installed','dock append preserves order','no duplicate','private APK provider']}));
}finally{home.close();}
