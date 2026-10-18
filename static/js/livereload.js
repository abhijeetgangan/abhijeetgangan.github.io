(function () {
  'use strict';
  var meta = document.querySelector('meta[name="generator"]');
  if (!meta || typeof fetch !== 'function') return;

  function poll() {
    fetch(location.pathname, { cache: 'no-store' })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var now = new DOMParser().parseFromString(html, 'text/html').querySelector('meta[name="generator"]');
        if (now && now.content !== meta.content) location.reload();
        else setTimeout(poll, 1000);
      })
      .catch(function () {});
  }
  setTimeout(poll, 1000);
})();
