(function () {
  'use strict';
  const exclude = document.getElementById('privacy-exclude-device');
  const include = document.getElementById('privacy-include-device');
  const status = document.getElementById('privacy-exclude-status');
  if (!exclude || !include || !status) return;
  function isExcluded() {
    return /(?:^|;\\s*)hz_exclude=1(?:;|$)/.test(document.cookie || '');
  }
  function render() {
    const excluded = isExcluded();
    exclude.hidden = excluded;
    include.hidden = !excluded;
    status.textContent = excluded
      ? 'هذا المتصفح مستبعد من عدّ الاستخدام.'
      : 'هذا المتصفح مشمول في عدّ الاستخدام.';
  }
  exclude.addEventListener('click', function () {
    document.cookie = 'hz_exclude=1; Max-Age=31536000; Path=/; SameSite=Lax; Secure';
    render();
  });
  include.addEventListener('click', function () {
    document.cookie = 'hz_exclude=; Max-Age=0; Path=/; SameSite=Lax; Secure';
    render();
  });
  render();
})();
