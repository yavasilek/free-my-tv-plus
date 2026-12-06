/* Private persistent mailbox. No HTTP routes and no logging of session packets. */
'use strict';
var protocol = require('./vokino-session-protocol.js');

function create(storage, clock) {
  var saved = storage.read(), session = saved && protocol.session(saved.session);
  var epoch = session && typeof saved.epoch === 'string' ? saved.epoch : String(clock()) + '-' + String(Math.random()).slice(2);
  var revision = session && Number.isInteger(saved.revision) ? saved.revision : 0;
  var updatedAt = session ? saved.updatedAt : 0;
  function snapshot() { return {op: 'session', epoch: epoch, revision: revision, updatedAt: updatedAt, session: session}; }
  return {
    handle: function (packet, remote) {
      if (!packet) return null;
      if (packet.op === 'get' && protocol.trusted(remote, protocol.home)) return snapshot();
      if (packet.op !== 'put' || !protocol.trusted(remote, protocol.player)) return null;
      var next = protocol.session(packet.session);
      if (!next) return null;
      if (JSON.stringify(next) !== JSON.stringify(session)) {
        var at = clock(), rev = revision + 1;
        storage.write({epoch: epoch, revision: rev, updatedAt: at, session: next});
        session = next; revision = rev; updatedAt = at;
      }
      return {op: 'ack', epoch: epoch, revision: revision, request: packet.request};
    },
    snapshot: snapshot,
    status: function () { return {ready: true, state: session ? session.state : 'unpaired', revision: revision, updatedAt: updatedAt}; }
  };
}
exports.create = create;
exports.start = function () {
  var result = {ready: false}, broker, port;
  tizen.filesystem.resolve('wgt-private', function (directory) {
    try {
      var fs = require('fs'), path = decodeURIComponent(directory.toURI().replace(/^file:\/\//, '')) + '/fmtv-vokino-session.json';
      broker = create({
        read: function () { try { return JSON.parse(fs.readFileSync(path, 'utf8')); } catch (e) { return null; } },
        write: function (value) {
          fs.writeFileSync(path + '.tmp', JSON.stringify(value), {encoding: 'utf8', mode: 384});
          fs.renameSync(path + '.tmp', path);
        }
      }, Date.now);
      port = tizen.messageport.requestTrustedLocalMessagePort(protocol.brokerPort);
      port.addMessagePortListener(function (data, remote) {
        try {
          var packet = protocol.decode(data);
          result.lastMessage = {decoded: !!packet, trusted: !!remote && remote.isTrusted === true,
            peerAllowed: !!remote && (remote.appId === protocol.player || remote.appId === protocol.home)};
          var response = broker.handle(packet, remote);
          if (!response) return;
          remote.sendMessage(protocol.encode(response), port);
          if (packet.op === 'put') {
            try { tizen.messageport.requestTrustedRemoteMessagePort(protocol.home, protocol.homePort).sendMessage(protocol.encode(broker.snapshot()), port); } catch (e) {}
          }
        } catch (e) { result.error = e.name || 'StorageError'; }
      });
      result.ready = true;
    } catch (e) { result.error = e.name || 'BridgeError'; }
  }, function (error) { result.error = error.name || 'StorageError'; }, 'rw');
  return {status: function () {
    var state = broker && result.ready ? broker.status() : {ready: false};
    if (result.error) state.error = result.error;
    if (result.lastMessage) state.lastMessage = result.lastMessage;
    return state;
  }};
};
