import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./legacy-fetch-abort.js', import.meta.url), 'utf8');
const calls = [];
let respond;
const fetch = (url, options) => {
  calls.push({url, options});
  return new Promise(resolve => { respond = resolve; });
};
const legacy = {fetch};
vm.runInNewContext(source, {window: legacy});
const controller = new legacy.AbortController();
const request = legacy.fetch('https://example.test', {
  redirect: 'error', credentials: 'omit', cache: 'no-store', signal: controller.signal
});
await Promise.resolve();
assert.deepEqual({...calls[0].options}, {redirect: 'error', credentials: 'omit', cache: 'no-store'});
controller.abort();
await assert.rejects(request, {name: 'AbortError'});
respond({ok: true});
assert.equal(controller.signal.aborted, true);
await assert.rejects(legacy.fetch('https://example.test', {signal: controller.signal}), {name: 'AbortError'});
assert.equal(calls.length, 1, 'An aborted request never starts');

const good = new legacy.AbortController();
const normal = legacy.fetch('https://example.test', {signal: good.signal});
await Promise.resolve();
const response = {ok: true};
respond(response);
assert.equal(await normal, response);
assert.equal(good.signal.listeners.length, 0);

const modern = {fetch, AbortController};
vm.runInNewContext(source, {window: modern});
assert.equal(modern.fetch, fetch);
assert.equal(modern.AbortController, AbortController);
console.log('Passed: legacy Fetch abort, late responses and original HTTP policies.');
