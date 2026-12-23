(function () {
  try {
    var stored = window.localStorage.getItem('langualab:theme:v1');
    var mode = stored === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
  } catch (e) {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
  }
})();
