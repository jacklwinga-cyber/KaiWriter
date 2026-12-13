/* Applies the saved theme before the app draws, so the page does not flash.
   A separate file because the site's Content-Security-Policy blocks inline scripts. */
(function () {
  var t = null;
  try { t = localStorage.getItem('kaiwriter-theme'); } catch (e) { /* storage blocked */ }
  if (t !== 'light') document.documentElement.classList.add('dark-theme');
})();
