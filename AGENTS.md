# AGENTS.md — TFORUM

- Statik site, build yok. Dosyalar: `index.html`, `style.css`, `app.js`.
- Hash yönlendirme: `#/` ana sayfa, `#/kategori/<slug>`, `#/konu/<id>`,
  `#/yeni`, `#/son`, `#/ara?q=...`
- Arka uç turboluweb deposundaki Worker'dır (`worker/src/index.js`,
  `/api/forum/*` uçları). Forum API değişikliği orada yapılır ve Worker
  ayrıca deploy edilir; bu depoya push yalnızca statik siteyi günceller.
- API içeriği `innerHTML` içine kaçışsız basılmaz; `esc()` ve `bicimle()`
  kullanılır. Bağlantılar yalnızca http/https.
- Oturum: "Beni hatırla" açıkken token localStorage (30 gün), kapalıyken
  sessionStorage (12 saat + sekme ömrü). turboluweb ile aynı davranış.
- CSS/JS değişince `index.html` içindeki `?v=N` sürümünü artır.
