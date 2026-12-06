/* Local Android test transport: only an explicitly named adb serial is touched. */
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {homedir, platform} from 'node:os';
const require = createRequire(new URL('../../tizen/plus/package.json', import.meta.url));
const WebSocket = require('playwright-core/lib/utilsBundle').ws;
export async function connectDevice(serial = 'emulator-5580', port = 9223) {
  const env = typeof process === 'undefined' ? {} : process.env;
  const adb = env.ADB || (platform() === 'win32' ? (env.LOCALAPPDATA || homedir() + '/AppData/Local') + '/Android/Sdk/platform-tools/adb.exe' : 'adb');
  function command(args, binary = false) { return execFileSync(adb, ['-s', serial, ...args], {encoding: binary ? undefined : 'utf8', timeout: 25000}); }
  let targets;
  for (let attempt=0;attempt<35;attempt++) try {
    const pid = command(['shell', 'pidof', 'io.freemytv.plus']).trim().split(/\s+/)[0];
    if (!/^\d+$/.test(pid)) throw Error('Plus is not running on ' + serial);
    command(['forward', 'tcp:' + port, 'localabstract:webview_devtools_remote_' + pid]);
    targets = await (await fetch('http://127.0.0.1:' + port + '/json', {signal:AbortSignal.timeout(500)})).json();
    if (targets.length) break;
  } catch(e) {if(attempt===34)throw e;await new Promise(resolve=>setTimeout(resolve,150));}
  function target(host) { return targets.find(t => t.url.startsWith('https://' + (host === 'dream' ? 'home' : host) + '.fmtv.local/') && (host === 'dream' ? t.url.includes('?dream=1') : !t.url.includes('?dream=1'))); }
  async function attach(host = 'home') {
    const chosen = target(host); if (!chosen) throw Error('Missing ' + host + ' WebView');
    const ws = new WebSocket(chosen.webSocketDebuggerUrl), pending = new Map(); let id = 0;
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    ws.on('message', data => { const m = JSON.parse(data); if (!pending.has(m.id)) return; const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result); });
    function call(method, params = {}) { return new Promise((resolve, reject) => { const number = ++id, timer = setTimeout(() => { pending.delete(number); reject(Error('CDP timeout: ' + method)); }, 10000); pending.set(number, {resolve, reject, timer}); ws.send(JSON.stringify({id: number, method, params})); }); }
    async function evaluate(expression) { const r = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw Error(r.exceptionDetails.text); return r.result.value; }
    return {call, evaluate, close: () => ws.close()};
  }
  return {command, attach, targets};
}
