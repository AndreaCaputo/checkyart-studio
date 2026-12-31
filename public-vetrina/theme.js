// Puts the saved theme on the page before it is drawn (see THEME_KEY in src/vetrina/main.tsx).
try {
  var t = localStorage.getItem('checkyart.site.theme')
  if (t && /^[a-z]+$/.test(t)) document.documentElement.setAttribute('data-theme', t)
} catch (e) {}
