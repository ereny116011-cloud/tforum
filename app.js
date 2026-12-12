/* TFORUM — Turbolu Forum
   Ayrı statik site; hesaplar ve forum verisi turboluweb Worker API'sinde.
   Aynı kullanıcı adı/parola turboluweb ile ortaktır. */
(function () {
  'use strict';
  var API = 'https://shrill-salad-a498.ereny116011.workers.dev';
  var icerik = document.getElementById('icerik');

  /* ---------- yardımcılar ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function guvenliResim(src) {
    src = String(src || '');
    return /^(https:\/\/|data:image\/)/.test(src) ? src : '';
  }
  function zaman(ts) {
    var fark = Date.now() - Number(ts || 0);
    var dk = Math.floor(fark / 60000);
    if (dk < 1) return 'az önce';
    if (dk < 60) return dk + ' dk önce';
    var sa = Math.floor(dk / 60);
    if (sa < 24) return sa + ' sa önce';
    var gun = Math.floor(sa / 24);
    if (gun < 30) return gun + ' gün önce';
    return new Date(ts).toLocaleDateString('tr-TR');
  }
  function tamZaman(ts) {
    return new Date(ts).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
  }
  /* Basit biçimlendirme: **kalın**, *eğik*, `kod`, > alıntı, bağlantı.
     Önce kaçış yapılır; HTML enjeksiyonu mümkün değildir. */
  function bicimle(metin) {
    var satirlar = esc(metin).split('\n');
    var html = '';
    var alinti = [];
    function alintiBitir() {
      if (alinti.length) { html += '<blockquote>' + alinti.join('<br>') + '</blockquote>'; alinti = []; }
    }
    satirlar.forEach(function (satir) {
      if (/^&gt;\s?/.test(satir)) { alinti.push(satir.replace(/^&gt;\s?/, '')); return; }
      alintiBitir();
      if (!satir.trim()) return;
      satir = satir
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
      html += '<p>' + satir + '</p>';
    });
    alintiBitir();
    return html;
  }
  function avatarHtml(kullanici, buyuk) {
    var resim = guvenliResim(kullanici && kullanici.icon);
    var harf = esc(String((kullanici && kullanici.username) || '?').charAt(0).toLocaleUpperCase('tr-TR'));
    return '<span class="avatar' + (buyuk ? ' avatar-buyuk' : '') + '">' +
      (resim ? '<img src="' + esc(resim) + '" alt="">' : harf) + '</span>';
  }
  function bildirim(mesaj) {
    var el = document.getElementById('bildirim');
    el.textContent = mesaj;
    el.hidden = false;
    clearTimeout(bildirim._t);
    bildirim._t = setTimeout(function () { el.hidden = true; }, 3200);
  }

  /* ---------- oturum ---------- */
  function tokenAl() {
    try { return localStorage.getItem('tforumToken') || sessionStorage.getItem('tforumToken') || ''; }
    catch (e) { return ''; }
  }
  function tokenKaydet(token, hatirla) {
    try {
      localStorage.removeItem('tforumToken');
      sessionStorage.removeItem('tforumToken');
      (hatirla ? localStorage : sessionStorage).setItem('tforumToken', token);
    } catch (e) {}
  }
  function tokenTemizle() {
    try { localStorage.removeItem('tforumToken'); sessionStorage.removeItem('tforumToken'); } catch (e) {}
  }
  var ben = null; // {username, isAdmin, icon, points}

  function api(yol, secenek) {
    secenek = secenek || {};
    var basliklar = { 'Content-Type': 'application/json' };
    var token = tokenAl();
    if (token) basliklar.Authorization = 'Bearer ' + token;
    return fetch(API + yol, {
      method: secenek.method || 'GET',
      headers: basliklar,
      body: secenek.body ? JSON.stringify(secenek.body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (veri) {
        if (!r.ok) throw new Error(veri.error || 'Bir hata oluştu.');
        return veri;
      });
    });
  }

  function kullaniciAlaniCiz() {
    var alan = document.getElementById('kullaniciAlani');
    if (ben) {
      alan.innerHTML =
        '<span class="kullanici-chip">' + avatarHtml(ben) + esc(ben.username) +
        (ben.isAdmin ? '<span class="rozet rozet-admin">Yönetici</span>' : '') +
        '<button class="btn btn-ghost btn-kucuk" id="cikisBtn" type="button">Çıkış</button></span>';
      document.getElementById('cikisBtn').addEventListener('click', cikisYap);
    } else {
      alan.innerHTML =
        '<button class="btn btn-ghost btn-kucuk" id="girisBtn" type="button">Giriş Yap</button> ' +
        '<button class="btn btn-kucuk" id="kayitBtn" type="button">Kayıt Ol</button>';
      document.getElementById('girisBtn').addEventListener('click', function () { authModal('giris'); });
      document.getElementById('kayitBtn').addEventListener('click', function () { authModal('kayit'); });
    }
  }

  function cikisYap() {
    var token = tokenAl();
    tokenTemizle();
    ben = null;
    kullaniciAlaniCiz();
    if (token) {
      fetch(API + '/api/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: '{}'
      }).catch(function () {});
    }
    bildirim('Çıkış yapıldı.');
    yonlendir();
  }

  /* ---------- giriş / kayıt penceresi ---------- */
  var modalArka = document.getElementById('modalArka');
  var modalKutu = document.getElementById('modalKutu');
  function modalKapat() { modalArka.hidden = true; modalKutu.innerHTML = ''; }
  modalArka.addEventListener('click', function (e) { if (e.target === modalArka) modalKapat(); });

  function authModal(mod) {
    var giris = mod === 'giris';
    modalKutu.innerHTML =
      '<button class="kapat" type="button" aria-label="Kapat">✕</button>' +
      '<h2>' + (giris ? 'Tekrar hoş geldin' : 'Aramıza katıl') + '</h2>' +
      '<p class="alt-yazi">TurboluWeb hesabın TFORUM\'da da geçerli; aynı kullanıcı adı ve parola.</p>' +
      '<div class="sekme-satir">' +
        '<button class="sekme' + (giris ? ' aktif' : '') + '" data-mod="giris" type="button">Giriş Yap</button>' +
        '<button class="sekme' + (!giris ? ' aktif' : '') + '" data-mod="kayit" type="button">Kayıt Ol</button>' +
      '</div>' +
      '<div class="form-hata" id="authHata" hidden></div>' +
      '<form id="authForm">' +
        '<div class="alan"><label for="authKullanici">Kullanıcı adı</label>' +
        '<input id="authKullanici" autocomplete="username" required maxlength="32"></div>' +
        (giris ? '' :
          '<div class="alan"><label for="authEposta">E-posta</label>' +
          '<input id="authEposta" type="email" autocomplete="email" required></div>') +
        '<div class="alan"><label for="authParola">Parola</label>' +
        '<input id="authParola" type="password" autocomplete="' + (giris ? 'current-password' : 'new-password') + '" required minlength="8">' +
        (giris ? '' : '<div class="ipucu">En az 8 karakter.</div>') + '</div>' +
        (giris ?
          '<div class="alan"><label class="hatirla"><input type="checkbox" id="authHatirla" checked>' +
          '<span class="yol"></span><span>Beni hatırla <small>30 gün açık kalsın</small></span></label></div>' : '') +
        '<button class="btn" type="submit" style="width:100%;justify-content:center">' +
          (giris ? 'Giriş Yap' : 'Hesabı Oluştur') + '</button>' +
      '</form>';
    modalArka.hidden = false;
    modalKutu.querySelector('.kapat').addEventListener('click', modalKapat);
    modalKutu.querySelectorAll('[data-mod]').forEach(function (b) {
      b.addEventListener('click', function () { authModal(b.dataset.mod); });
    });
    document.getElementById('authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var hata = document.getElementById('authHata');
      hata.hidden = true;
      var btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      var kullanici = document.getElementById('authKullanici').value.trim();
      var parola = document.getElementById('authParola').value;
      var istek = giris
        ? api('/api/login', { method: 'POST', body: {
            username: kullanici, password: parola,
            remember: document.getElementById('authHatirla').checked } })
        : api('/api/register', { method: 'POST', body: {
            username: kullanici, password: parola,
            email: document.getElementById('authEposta').value.trim(), remember: true } });
      istek.then(function (veri) {
        tokenKaydet(veri.token, giris ? document.getElementById('authHatirla').checked : true);
        return profilYukle();
      }).then(function () {
        modalKapat();
        bildirim('Hoş geldin, ' + ben.username + '!');
        yonlendir();
      }).catch(function (err) {
        hata.textContent = err.message;
        hata.hidden = false;
        btn.disabled = false;
      });
    });
  }

  function profilYukle() {
    if (!tokenAl()) { ben = null; kullaniciAlaniCiz(); return Promise.resolve(); }
    return api('/api/profile').then(function (p) {
      ben = { username: p.username, isAdmin: Boolean(p.isAdmin), icon: p.icon || '', points: p.points || 0 };
    }).catch(function () {
      ben = null;
      tokenTemizle();
    }).then(kullaniciAlaniCiz);
  }

  /* ---------- sayfalar ---------- */
  var kategoriler = [];

  function konuSatiri(t, kategoriGoster) {
    var kat = kategoriler.find(function (c) { return c.slug === t.category; });
    return '<div class="satir">' + avatarHtml(t.author) +
      '<div class="satir-ana"><h3><a href="#/konu/' + esc(t.id) + '">' + esc(t.title) + '</a>' +
      (t.pinned ? '<span class="rozet rozet-sabit">📌 Sabit</span>' : '') +
      (t.solved ? '<span class="rozet rozet-cozuldu">✓ Çözüldü</span>' : '') +
      (t.locked ? '<span class="rozet rozet-kilit">🔒 Kilitli</span>' : '') + '</h3>' +
      '<p>' + (kategoriGoster && kat ? '<span class="rozet rozet-kat">' + esc(kat.icon + ' ' + kat.name) + '</span> ' : '') +
      esc(t.author.username) + ' · ' + zaman(t.createdAt) + '</p></div>' +
      '<div class="satir-sayi"><b>' + t.replyCount + '</b><span>Cevap</span></div>' +
      '<div class="satir-sayi"><b>' + t.views + '</b><span>Görüntülenme</span></div>' +
      '<div class="satir-son"><span>Son mesaj</span><a href="#/konu/' + esc(t.id) + '">' +
      esc(t.lastReplyBy) + '</a><span>' + zaman(t.lastReplyAt) + '</span></div></div>';
  }

  function anaSayfa() {
    icerik.innerHTML = '<div class="yukleniyor">Yükleniyor...</div>';
    Promise.all([
      api('/api/forum/categories'),
      api('/api/forum/topics?sort=hot')
    ]).then(function (sonuclar) {
      var veri = sonuclar[0];
      kategoriler = veri.categories;
      var sonKonular = sonuclar[1].topics.slice(0, 8);
      var html =
        '<section class="karsilama"><div><h1>Turbolu Forum\'a hoş geldin 👋</h1>' +
        '<p>Soru sor, tartış, önerini paylaş. TurboluMC, Bedrock, Turbolu Tıkla ve teknoloji hakkında her şey burada.</p></div>' +
        '<div class="istatistik">' +
          '<div><b>' + veri.stats.topicCount + '</b><span>Konu</span></div>' +
          '<div><b>' + veri.stats.messageCount + '</b><span>Mesaj</span></div>' +
        '</div></section>' +
        '<div class="bolum-baslik"><h2>Forumlar</h2>' +
        '<a class="btn btn-kucuk" href="#/yeni">✏️ Yeni Konu Aç</a></div>' +
        '<div class="liste">' +
        veri.categories.map(function (c) {
          return '<div class="satir"><span class="kat-ikon">' + esc(c.icon) + '</span>' +
            '<div class="satir-ana"><h3><a href="#/kategori/' + esc(c.slug) + '">' + esc(c.name) + '</a></h3>' +
            '<p>' + esc(c.desc) + '</p></div>' +
            '<div class="satir-sayi"><b>' + c.topicCount + '</b><span>Konu</span></div>' +
            '<div class="satir-sayi"><b>' + c.messageCount + '</b><span>Mesaj</span></div>' +
            '<div class="satir-son">' + (c.lastTopic
              ? '<a href="#/konu/' + esc(c.lastTopic.id) + '">' + esc(c.lastTopic.title) + '</a>' +
                '<span>' + esc(c.lastTopic.lastReplyBy) + ' · ' + zaman(c.lastTopic.lastReplyAt) + '</span>'
              : '<span>Henüz konu yok</span>') + '</div></div>';
        }).join('') + '</div>' +
        '<div class="bolum-baslik"><h2>Son Konular</h2><a href="#/son">Tümü →</a></div>' +
        (sonKonular.length
          ? '<div class="liste">' + sonKonular.map(function (t) { return konuSatiri(t, true); }).join('') + '</div>'
          : '<div class="liste"><div class="bos"><span class="buyuk">💬</span>Henüz konu yok. İlk konuyu sen aç!</div></div>');
      icerik.innerHTML = html;
    }).catch(hataGoster);
  }

  function konuListesiSayfasi(secenek) {
    // secenek: {category?, q?, baslik, aciklama?}
    var siralama = 'hot';
    var sayfa = 1;
    function ciz() {
      icerik.innerHTML = '<div class="yukleniyor">Yükleniyor...</div>';
      var params = new URLSearchParams({ sort: siralama, page: String(sayfa) });
      if (secenek.category) params.set('category', secenek.category);
      if (secenek.q) params.set('q', secenek.q);
      Promise.all([
        kategoriler.length ? Promise.resolve() : api('/api/forum/categories').then(function (v) { kategoriler = v.categories; }),
        api('/api/forum/topics?' + params.toString())
      ]).then(function (sonuclar) {
        var veri = sonuclar[1];
        var kat = kategoriler.find(function (c) { return c.slug === secenek.category; });
        var html =
          '<div class="kirinti"><a href="#/">Forumlar</a> › ' + esc(secenek.baslik) + '</div>' +
          '<div class="bolum-baslik"><div><h2 style="font-size:23px">' +
          (kat ? esc(kat.icon + ' ' + kat.name) : esc(secenek.baslik)) + '</h2>' +
          (secenek.aciklama || (kat && kat.desc) ? '<p style="margin:4px 0 0;color:var(--soluk)">' + esc(secenek.aciklama || kat.desc) + '</p>' : '') +
          '</div><a class="btn btn-kucuk" href="#/yeni' + (secenek.category ? '?kategori=' + esc(secenek.category) : '') + '">✏️ Yeni Konu Aç</a></div>' +
          '<div class="bolum-baslik" style="margin-top:0"><div class="sekmeler">' +
            [['hot', '🔥 Aktif'], ['new', '🆕 Yeni'], ['replies', '💬 En Çok Cevap']].map(function (s) {
              return '<button class="sekme' + (siralama === s[0] ? ' aktif' : '') + '" data-sirala="' + s[0] + '" type="button">' + s[1] + '</button>';
            }).join('') +
          '</div><span style="color:var(--soluk);font-size:13px">' + veri.total + ' konu</span></div>' +
          (veri.topics.length
            ? '<div class="liste">' + veri.topics.map(function (t) { return konuSatiri(t, !secenek.category); }).join('') + '</div>'
            : '<div class="liste"><div class="bos"><span class="buyuk">🔍</span>Burada henüz konu yok.</div></div>') +
          (veri.pages > 1
            ? '<div class="sayfalama">' +
              '<button class="btn btn-ghost btn-kucuk" id="oncekiSayfa" ' + (sayfa <= 1 ? 'disabled' : '') + '>← Önceki</button>' +
              '<span style="align-self:center;color:var(--soluk)">Sayfa ' + sayfa + ' / ' + veri.pages + '</span>' +
              '<button class="btn btn-ghost btn-kucuk" id="sonrakiSayfa" ' + (sayfa >= veri.pages ? 'disabled' : '') + '>Sonraki →</button></div>'
            : '');
        icerik.innerHTML = html;
        icerik.querySelectorAll('[data-sirala]').forEach(function (b) {
          b.addEventListener('click', function () { siralama = b.dataset.sirala; sayfa = 1; ciz(); });
        });
        var onceki = document.getElementById('oncekiSayfa');
        var sonraki = document.getElementById('sonrakiSayfa');
        if (onceki) onceki.addEventListener('click', function () { sayfa--; ciz(); });
        if (sonraki) sonraki.addEventListener('click', function () { sayfa++; ciz(); });
      }).catch(hataGoster);
    }
    ciz();
  }

  function konuSayfasi(id) {
    icerik.innerHTML = '<div class="yukleniyor">Yükleniyor...</div>';
    api('/api/forum/topic?id=' + encodeURIComponent(id)).then(function (veri) {
      var t = veri.topic;
      var kat = veri.category || {};
      var benimKonum = ben && ben.username === t.author.username;
      var yonetim = '';
      if (ben && ben.isAdmin) {
        yonetim =
          '<button class="aksiyon" data-mod="' + (t.pinned ? 'unpin' : 'pin') + '">' + (t.pinned ? '📌 Sabiti Kaldır' : '📌 Sabitle') + '</button>' +
          '<button class="aksiyon" data-mod="' + (t.locked ? 'unlock' : 'lock') + '">' + (t.locked ? '🔓 Kilidi Aç' : '🔒 Kilitle') + '</button>';
      }
      if (ben && (ben.isAdmin || benimKonum)) {
        yonetim += '<button class="aksiyon" data-mod="' + (t.solved ? 'unsolved' : 'solved') + '">' +
          (t.solved ? 'Çözüldü İşaretini Kaldır' : '✓ Çözüldü İşaretle') + '</button>';
      }
      var html =
        '<div class="kirinti"><a href="#/">Forumlar</a> › <a href="#/kategori/' + esc(t.category) + '">' +
        esc(kat.name || t.category) + '</a></div>' +
        '<h1 class="konu-baslik">' + esc(t.title) +
        (t.pinned ? '<span class="rozet rozet-sabit">📌 Sabit</span>' : '') +
        (t.solved ? '<span class="rozet rozet-cozuldu">✓ Çözüldü</span>' : '') +
        (t.locked ? '<span class="rozet rozet-kilit">🔒 Kilitli</span>' : '') + '</h1>' +
        (yonetim ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">' + yonetim + '</div>' : '') +
        veri.posts.map(function (p, i) {
          var benim = ben && ben.username === p.author.username;
          return '<article class="mesaj" id="mesaj-' + esc(p.id) + '">' +
            '<div class="mesaj-sol">' + avatarHtml(p.author, true) +
            '<span class="ad">' + esc(p.author.username) + '</span>' +
            (p.author.isAdmin ? '<span class="rozet rozet-admin" style="margin:0">Yönetici</span>' : '') +
            '<span class="puan">⭐ ' + (p.author.points || 0) + ' puan</span></div>' +
            '<div class="mesaj-sag">' +
            '<div class="mesaj-ust"><span title="' + esc(tamZaman(p.createdAt)) + '">' + zaman(p.createdAt) +
            (p.editedAt ? ' · düzenlendi' : '') + '</span><span>#' + (i + 1) + '</span></div>' +
            '<div class="mesaj-govde">' + bicimle(p.body) + '</div>' +
            '<div class="mesaj-alt">' +
              '<button class="aksiyon' + (p.likedByMe ? ' begenildi' : '') + '" data-begen="' + esc(p.id) + '">❤️ ' + p.likeCount + '</button>' +
              (ben && !t.locked ? '<button class="aksiyon" data-alinti="' + esc(p.id) + '">💬 Alıntıla</button>' : '') +
              (benim || (ben && ben.isAdmin)
                ? '<button class="aksiyon" data-duzenle="' + esc(p.id) + '">✏️ Düzenle</button>' +
                  '<button class="aksiyon" data-sil="' + esc(p.id) + '">🗑️ Sil</button>'
                : '') +
            '</div></div></article>';
        }).join('') +
        (t.locked && !(ben && ben.isAdmin)
          ? '<div class="liste"><div class="bos">🔒 Bu konu kilitli, yeni cevap yazılamaz.</div></div>'
          : ben
            ? '<div class="form-kart"><div class="alan"><label for="cevapMetin">Cevabın</label>' +
              '<textarea id="cevapMetin" placeholder="Cevabını yaz... **kalın**, *eğik*, `kod` kullanabilirsin."></textarea></div>' +
              '<div class="form-hata" id="cevapHata" hidden></div>' +
              '<button class="btn" id="cevapGonder" type="button">Cevabı Gönder</button></div>'
            : '<div class="liste"><div class="bos">Cevap yazmak için giriş yapmalısın.<br><br>' +
              '<button class="btn" id="cevapGiris" type="button">Giriş Yap</button></div></div>');
      icerik.innerHTML = html;

      icerik.querySelectorAll('[data-mod]').forEach(function (b) {
        b.addEventListener('click', function () {
          api('/api/forum/moderate', { method: 'POST', body: { topicId: id, action: b.dataset.mod } })
            .then(function () { konuSayfasi(id); })
            .catch(function (e) { bildirim(e.message); });
        });
      });
      icerik.querySelectorAll('[data-begen]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!ben) { authModal('giris'); return; }
          api('/api/forum/like', { method: 'POST', body: { topicId: id, postId: b.dataset.begen } })
            .then(function (v) {
              b.textContent = '❤️ ' + v.likeCount;
              b.classList.toggle('begenildi', v.likedByMe);
            })
            .catch(function (e) { bildirim(e.message); });
        });
      });
      icerik.querySelectorAll('[data-alinti]').forEach(function (b) {
        b.addEventListener('click', function () {
          var post = veri.posts.find(function (p) { return p.id === b.dataset.alinti; });
          var alan = document.getElementById('cevapMetin');
          if (!post || !alan) return;
          alan.value += '> ' + post.author.username + ': ' +
            post.body.split('\n').join('\n> ') + '\n\n';
          alan.focus();
          alan.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      });
      icerik.querySelectorAll('[data-duzenle]').forEach(function (b) {
        b.addEventListener('click', function () {
          var post = veri.posts.find(function (p) { return p.id === b.dataset.duzenle; });
          var yeni = window.prompt('Mesajı düzenle:', post ? post.body : '');
          if (yeni == null || !yeni.trim()) return;
          api('/api/forum/post', { method: 'PUT', body: { topicId: id, postId: b.dataset.duzenle, body: yeni } })
            .then(function () { konuSayfasi(id); })
            .catch(function (e) { bildirim(e.message); });
        });
      });
      icerik.querySelectorAll('[data-sil]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.confirm('Bu mesaj silinsin mi?')) return;
          api('/api/forum/post?topicId=' + encodeURIComponent(id) + '&postId=' + encodeURIComponent(b.dataset.sil),
            { method: 'DELETE' })
            .then(function (v) {
              if (v.topicDeleted) { bildirim('Konu silindi.'); location.hash = '#/'; }
              else konuSayfasi(id);
            })
            .catch(function (e) { bildirim(e.message); });
        });
      });
      var gonder = document.getElementById('cevapGonder');
      if (gonder) {
        gonder.addEventListener('click', function () {
          var metin = document.getElementById('cevapMetin').value.trim();
          var hata = document.getElementById('cevapHata');
          hata.hidden = true;
          gonder.disabled = true;
          api('/api/forum/reply', { method: 'POST', body: { topicId: id, body: metin } })
            .then(function () { konuSayfasi(id); })
            .catch(function (e) {
              hata.textContent = e.message;
              hata.hidden = false;
              gonder.disabled = false;
            });
        });
      }
      var girisBtn = document.getElementById('cevapGiris');
      if (girisBtn) girisBtn.addEventListener('click', function () { authModal('giris'); });
    }).catch(hataGoster);
  }

  function yeniKonuSayfasi(seciliKategori) {
    if (!ben) {
      icerik.innerHTML = '<div class="liste"><div class="bos"><span class="buyuk">✏️</span>' +
        'Konu açmak için giriş yapmalısın.<br><br>' +
        '<button class="btn" id="yeniGiris" type="button">Giriş Yap</button></div></div>';
      document.getElementById('yeniGiris').addEventListener('click', function () { authModal('giris'); });
      return;
    }
    icerik.innerHTML = '<div class="yukleniyor">Yükleniyor...</div>';
    (kategoriler.length ? Promise.resolve() : api('/api/forum/categories').then(function (v) { kategoriler = v.categories; }))
      .then(function () {
        var secenekler = kategoriler
          .filter(function (c) { return !c.adminOnly || ben.isAdmin; })
          .map(function (c) {
            return '<option value="' + esc(c.slug) + '"' + (c.slug === seciliKategori ? ' selected' : '') + '>' +
              esc(c.icon + ' ' + c.name) + '</option>';
          }).join('');
        icerik.innerHTML =
          '<div class="kirinti"><a href="#/">Forumlar</a> › Yeni Konu</div>' +
          '<div class="bolum-baslik"><h2 style="font-size:23px">✏️ Yeni Konu Aç</h2></div>' +
          '<form class="form-kart" id="yeniForm">' +
          '<div class="form-hata" id="yeniHata" hidden></div>' +
          '<div class="alan"><label for="yeniKategori">Kategori</label>' +
          '<select id="yeniKategori">' + secenekler + '</select></div>' +
          '<div class="alan"><label for="yeniBaslik">Başlık</label>' +
          '<input id="yeniBaslik" maxlength="120" required placeholder="Konunu özetleyen bir başlık yaz">' +
          '<div class="ipucu">En az 5 karakter. Soru soruyorsan başlıkta belirtmen cevap almanı hızlandırır.</div></div>' +
          '<div class="alan"><label for="yeniMetin">Mesajın</label>' +
          '<textarea id="yeniMetin" required placeholder="Detayları anlat... **kalın**, *eğik*, `kod` ve &gt; alıntı kullanabilirsin."></textarea>' +
          '<div class="ipucu">En az 10 karakter.</div></div>' +
          '<button class="btn" type="submit">Konuyu Yayınla</button></form>';
        document.getElementById('yeniForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var hata = document.getElementById('yeniHata');
          hata.hidden = true;
          var btn = e.target.querySelector('button[type=submit]');
          btn.disabled = true;
          api('/api/forum/topic', { method: 'POST', body: {
            category: document.getElementById('yeniKategori').value,
            title: document.getElementById('yeniBaslik').value.trim(),
            body: document.getElementById('yeniMetin').value.trim()
          } }).then(function (v) {
            bildirim('Konun yayınlandı!');
            location.hash = '#/konu/' + v.id;
          }).catch(function (err) {
            hata.textContent = err.message;
            hata.hidden = false;
            btn.disabled = false;
          });
        });
      }).catch(hataGoster);
  }

  function hataGoster(err) {
    icerik.innerHTML = '<div class="liste"><div class="bos"><span class="buyuk">⚠️</span>' +
      esc(err && err.message ? err.message : 'Bir hata oluştu.') +
      '<br><br><a class="btn btn-ghost" href="#/">Ana Sayfaya Dön</a></div></div>';
  }

  /* ---------- yönlendirme ---------- */
  function yonlendir() {
    var hash = location.hash || '#/';
    var parcalar = hash.replace(/^#\//, '').split('?');
    var yol = parcalar[0].split('/');
    var sorgu = new URLSearchParams(parcalar[1] || '');
    window.scrollTo(0, 0);
    if (yol[0] === '' ) anaSayfa();
    else if (yol[0] === 'kategori' && yol[1]) konuListesiSayfasi({ category: yol[1], baslik: yol[1] });
    else if (yol[0] === 'konu' && yol[1]) konuSayfasi(yol[1]);
    else if (yol[0] === 'yeni') yeniKonuSayfasi(sorgu.get('kategori') || '');
    else if (yol[0] === 'son') konuListesiSayfasi({ baslik: 'Son Konular' });
    else if (yol[0] === 'ara') konuListesiSayfasi({ q: sorgu.get('q') || '', baslik: 'Arama: ' + (sorgu.get('q') || '') });
    else anaSayfa();
  }
  window.addEventListener('hashchange', yonlendir);

  document.getElementById('araForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = document.getElementById('araInput').value.trim();
    if (q) location.hash = '#/ara?q=' + encodeURIComponent(q);
  });

  var temaBtn = document.getElementById('temaBtn');
  function temaIkonu() {
    temaBtn.textContent = document.documentElement.dataset.theme === 'light' ? '☀️' : '🌙';
  }
  temaBtn.addEventListener('click', function () {
    var yeni = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = yeni;
    try { localStorage.setItem('tforumTema', yeni); } catch (e) {}
    temaIkonu();
  });
  temaIkonu();

  profilYukle().then(yonlendir);
})();
