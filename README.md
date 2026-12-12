# TFORUM — Turbolu Forum

Turbolu Studios topluluk forumu. Ayrı statik site olarak yayınlanır:
<https://tforum.wasmer.app/>

- Derleme adımı yoktur; HTML/CSS/vanilla JS doğrudan sunulur.
- Hesaplar ve forum verisi turboluweb Cloudflare Worker API'sindedir
  (`https://shrill-salad-a498.ereny116011.workers.dev`, `/api/forum/*`).
  TurboluWeb hesabıyla aynı kullanıcı adı/parola kullanılır.
- Yerel önizleme: depo kökünde `python -m http.server 8080`
  (Worker CORS listesinde localhost:8080 ve localhost:8765 vardır).
- Arayüz dili Türkçe. CSS/JS bağlantılarında `?v=N` önbellek kırma kullanılır;
  dosya değişince sürümü artır.

- Lisans: GNU General Public License v3.0 (`LICENSE`).
