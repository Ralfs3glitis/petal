// Tiny IndexedDB key-value store, shared by the page and the service worker.
// Classic script on purpose (the service worker loads it with importScripts). Exposes globalThis.PetalKV.
// Keys used: 'state' (people + settings), 'schedule' (reminder list), 'delivered' ({ entryId: eventDay }).
(function (root) {
  var DB_NAME = 'petal';
  var STORE = 'kv';
  var dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve, reject) {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
        req.onsuccess = function () {
          var db = req.result;
          db.onversionchange = function () { db.close(); dbPromise = null; };
          resolve(db);
        };
        req.onerror = function () { dbPromise = null; reject(req.error); };
      });
    }
    return dbPromise;
  }

  function run(mode, work) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode);
        var result;
        var req = work(tx.objectStore(STORE));
        if (req) req.onsuccess = function () { result = req.result; };
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error('IndexedDB transaction failed')); };
      });
    });
  }

  root.PetalKV = {
    get: function (key) { return run('readonly', function (s) { return s.get(key); }); },
    set: function (key, value) { return run('readwrite', function (s) { s.put(value, key); }); },
    // Several keys in ONE transaction: either all are written or none.
    setMany: function (entries) { return run('readwrite', function (s) { entries.forEach(function (e) { s.put(e[1], e[0]); }); }); },
  };
})(typeof self !== 'undefined' ? self : globalThis);
