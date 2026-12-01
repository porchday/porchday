// Apply the browser-local color scheme before first paint (the CSP disallows inline scripts).
// Mirrors parseColorScheme in src/color-scheme.ts, which takes over after startup.
(function () {
  var preference = 'system', root = document.documentElement;
  try { preference = localStorage.getItem('porchday.color-scheme.v1') || 'system'; } catch (error) { /* storage blocked */ }
  if (preference !== 'light' && preference !== 'dark') preference = 'system';
  var dark = preference === 'dark';
  if (preference === 'system') try { dark = matchMedia('(prefers-color-scheme: dark)').matches; } catch (error) { /* unsupported */ }
  root.dataset.colorScheme = dark ? 'dark' : 'light';
  root.dataset.colorPreference = preference;
  root.dataset.siteBackground = 'clean';
  // Seasonal palettes must also be selected before the first stylesheet paints.
  try {
    var appearance = JSON.parse(localStorage.getItem('porchday.site-appearance.v1') || 'null');
    if (appearance && appearance.v === 1 && Object.keys(appearance).length === 2 &&
        ['clean', 'christmas', 'hanukkah', 'winter'].indexOf(appearance.mode) !== -1)
      root.dataset.siteBackground = appearance.mode;
  } catch (error) { /* malformed or blocked storage keeps the default */ }
})();
