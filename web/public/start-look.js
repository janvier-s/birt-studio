// Before the first image: the theme and the motion chosen in the settings (see src/lib/look.ts, which takes over).
// A file of its own, as the page runs no script written inside it.
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem('birt-studio-theme');
    var dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', dark);
    // Kept by look.ts at the last visit: colours, zoom, and those of Birtie
    root.style.cssText = localStorage.getItem('birt-studio-first-look-' + (dark ? 'dark' : 'light')) || '';
    root.classList.toggle('less-motion', localStorage.getItem('birt-studio-motion') === 'reduced');
    // High contrast: chosen in the settings (see src/lib/look.ts), or asked by the system
    root.classList.toggle('more-contrast', localStorage.getItem('birt-studio-contrast') === 'more' || matchMedia('(prefers-contrast: more)').matches);
  } catch (e) {
    // No storage: the look of the computer
  }
})();
