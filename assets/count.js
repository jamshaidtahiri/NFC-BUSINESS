/* Tells the shop's report that this page was opened. Nothing about the person is sent or kept on the phone. */
(function () {
  'use strict';
  const d = document.currentScript && document.currentScript.dataset; if (!d || !d.url || !d.key) return;
  fetch(d.url + '/rest/v1/rpc/page_open', { method: 'POST', keepalive: true, headers: { apikey: d.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_shop: d.shop }) }).catch(function () { /* the page works without it */ });
})();
