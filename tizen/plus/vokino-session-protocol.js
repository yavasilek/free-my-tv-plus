/* MIT: TV-local session protocol. Contains no account credentials. */
(function (root) {
  'use strict';
  var protocol = {
    home: 'FreeMyTVio.FreeMyTV', service: 'FreeMyTVio.Autostart', player: 'FMTVVoKi01.VoKino',
    brokerPort: 'FMTV_VOKINO_BROKER_V1', homePort: 'FMTV_VOKINO_HOME_V1', playerPort: 'FMTV_VOKINO_PLAYER_V1'
  };
  protocol.trusted = function (remote, id) { return !!remote && remote.isTrusted === true && remote.appId === id; };
  protocol.session = function (value) {
    if (!value || value.version !== 1) return null;
    if (value.state === 'signed-out') return {version: 1, state: 'signed-out'};
    if (value.state !== 'connected' || typeof value.token !== 'string' ||
        !/^[\x21-\x7e]{8,8192}$/.test(value.token) || typeof value.base !== 'string' ||
        !/^https?:\/\/api\.vokino\.(pro|co|org|tv)\/v2$/.test(value.base)) return null;
    return {version: 1, state: 'connected', base: value.base.replace(/^http:/, 'https:'), token: value.token};
  };
  protocol.decode = function (data) {
    if (!Array.isArray(data) || data.length !== 1 || data[0].key !== 'packet' ||
        typeof data[0].value !== 'string' || data[0].value.length > 16384) return null;
    try { return JSON.parse(data[0].value); } catch (e) { return null; }
  };
  protocol.encode = function (packet) { return [{key: 'packet', value: JSON.stringify(packet)}]; };
  if (typeof module !== 'undefined' && module.exports) module.exports = protocol;
  else root.FMTVSessionProtocol = protocol;
})(typeof window === 'undefined' ? this : window);
