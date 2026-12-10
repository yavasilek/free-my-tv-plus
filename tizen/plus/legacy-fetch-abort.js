/* Tizen 4.0/5.0 have fetch, but lack its AbortController. */
(function () {
  'use strict';
  if (typeof window.AbortController === 'function' || typeof window.fetch !== 'function') return;
  var fetch = window.fetch;

  function Signal() {
    this.aborted = false;
    this.listeners = [];
  }
  function Controller() { this.signal = new Signal(); }
  Controller.prototype.abort = function () {
    var signal = this.signal;
    if (signal.aborted) return;
    signal.aborted = true;
    var listeners = signal.listeners.slice();
    signal.listeners.length = 0;
    listeners.forEach(function (cancel) { cancel(); });
  };

  function cancelled() {
    var error = new Error('Request aborted');
    error.name = 'AbortError';
    return error;
  }

  window.AbortController = Controller;
  window.fetch = function (input, options) {
    var signal = options && options.signal;
    if (!(signal instanceof Signal)) return fetch.call(window, input, options);
    if (signal.aborted) return Promise.reject(cancelled());
    var init = {};
    Object.keys(options).forEach(function (key) { if (key !== 'signal') init[key] = options[key]; });

    // Keep native fetch's redirect and credential rules. The older engine
    // cannot cancel the network transfer, so discard its result after abort.
    return new Promise(function (resolve, reject) {
      function cancel() { reject(cancelled()); }
      function remove() {
        var i = signal.listeners.indexOf(cancel);
        if (i >= 0) signal.listeners.splice(i, 1);
      }
      signal.listeners.push(cancel);
      Promise.resolve().then(function () {
        if (signal.aborted) throw cancelled();
        return fetch.call(window, input, init);
      }).then(function (response) {
        remove();
        resolve(response);
      }, function (error) {
        remove();
        reject(error);
      });
    });
  };
})();
