/* A device-local preference, independent of song, transposition and sharing. */
(function () {
  'use strict';
  const key = 'zpj_theme';
  const defaults = { dark: '#22c55e', light: '#166534' };
  const colorKey = mode => mode === 'light' ? 'zpj_chordColor_light' : 'zpj_chordColor';
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => value === 'light' ? 'light' : 'dark';
  let mode = normalize(read(key));
  const color = () => {
    const saved = read(colorKey(mode));
    return /^#[0-9a-f]{6}$/i.test(saved || '') ? saved : defaults[mode];
  };
  function apply(notify = true) {
    document.documentElement.dataset.zpjTheme = mode;
    document.documentElement.style.setProperty('--chordColor', color());
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'light' ? '#f5f7fb' : '#0f1729');
    if (notify) window.dispatchEvent(new Event('zpj-theme-change'));
  }
  window.ZPJTheme = Object.freeze({
    get mode() { return mode; },
    get chordColor() { return color(); },
    setMode(value) { mode = normalize(value); write(key, mode); apply(); },
    setChordColor(value) {
      write(colorKey(mode), /^#[0-9a-f]{6}$/i.test(value || '') ? value : defaults[mode]);
      apply();
    },
    reset() {
      write(colorKey('dark'), defaults.dark);
      write(colorKey('light'), defaults.light);
      this.setMode('dark');
    }
  });
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === colorKey(mode) || e.key === null) {
      mode = normalize(read(key));
      apply();
    }
  });
  apply(false);
})();
