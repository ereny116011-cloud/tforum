/* Giriş ekranlarının sağ panelindeki akışkan ışık perdesi.
   Düşük çözünürlüklü tek bir tampon hesaplanır, her tuvale büyütülerek çizilir.
   Hem sayfa açılışında var olan hem de sonradan eklenen (modal) tuvalleri bulur.
   DOM'u değiştirmez; yalnızca çizim yapar. */
(function () {
  'use strict';

  if (window.TurboluAuthVisual) return;

  var dusukGuc = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
    (navigator.connection && navigator.connection.saveData) ||
    Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 480;
  var BUF_W = dusukGuc ? 112 : 160;
  var BUF_H = dusukGuc ? 64 : 90;
  var buf = document.createElement('canvas');
  buf.width = BUF_W;
  buf.height = BUF_H;
  var bctx = buf.getContext('2d');
  var img = bctx.createImageData(BUF_W, BUF_H);
  var veri = img.data;

  /* Aydınlık temada ışık patlamasın diye renkler daha derin ve alfa düşük. */
  var paletler = {
    koyu: { dusuk: [22, 110, 66], orta: [52, 220, 190], yuksek: [150, 235, 195], guc: 1, alfaUs: 0.8 },
    /* Aydınlıkta kenarlar beyaza erimesin diye alfa eğrisi daha dolgun,
       renkler daha doygun. */
    acik: { dusuk: [14, 84, 48], orta: [8, 145, 105], yuksek: [34, 197, 140], guc: 0.88, alfaUs: 0.5 }
  };

  var hareket = window.matchMedia('(prefers-reduced-motion: reduce)');
  var zaman = 0;
  var sonCizim = 0;
  var raf = 0;
  var tuvalListesi = [];
  var kareAraligi = dusukGuc ? 50 : 1000 / 30;
  var yavasKare = 0;

  /* Sabit ön hesaplar: merkez parlaması ve kenar karartması kareden kareye
     değişmez; palet 256 basamaklı tabloya alınır. */
  var merkez = new Float32Array(BUF_W * BUF_H);
  var kenar = new Float32Array(BUF_W * BUF_H);
  var sutunFaktoru = new Float32Array(BUF_W);
  (function onHesap() {
    for (var y = 0; y < BUF_H; y++) {
      var ny = y / (BUF_H - 1);
      for (var x = 0; x < BUF_W; x++) {
        var nx = x / (BUF_W - 1);
        var i = y * BUF_W + x;
        var mx = nx - 0.58;
        var my = ny - 0.30;
        merkez[i] = 0.55 * Math.exp(-(mx * mx * 7 + my * my * 5));
        var ex = nx - 0.5;
        var ey = ny - 0.5;
        kenar[i] = Math.max(0, 1 - 0.6 * (ex * ex + ey * ey) * 1.9);
      }
    }
  })();
  var paletTablo = new Uint8Array(256 * 4);
  var paletTema = null;
  function paletKur(acik) {
    var p = acik ? paletler.acik : paletler.koyu;
    for (var i = 0; i < 256; i++) {
      var v = i / 255;
      var k = Math.min(1, v * 1.35);
      var r, g, b;
      if (k < 0.62) {
        var m1 = k / 0.62;
        r = p.dusuk[0] + (p.orta[0] - p.dusuk[0]) * m1;
        g = p.dusuk[1] + (p.orta[1] - p.dusuk[1]) * m1;
        b = p.dusuk[2] + (p.orta[2] - p.dusuk[2]) * m1;
      } else {
        var m2 = (k - 0.62) / 0.38;
        r = p.orta[0] + (p.yuksek[0] - p.orta[0]) * m2;
        g = p.orta[1] + (p.yuksek[1] - p.orta[1]) * m2;
        b = p.orta[2] + (p.yuksek[2] - p.orta[2]) * m2;
      }
      paletTablo[i * 4] = r;
      paletTablo[i * 4 + 1] = g;
      paletTablo[i * 4 + 2] = b;
      paletTablo[i * 4 + 3] = Math.round(Math.pow(v, p.alfaUs) * 235 * p.guc);
    }
    paletTema = acik;
  }

  function acikMi() {
    return document.documentElement.classList.contains('light');
  }

  /* Boyut yalnızca gerektiğinde ölçülür; bulanık degrade için retina
     çözünürlüğü gereksiz olduğundan DPR 1 ile sınırlı. */
  function boyutla(t) {
    var rect = t.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) { t.gorunur = false; return false; }
    var g = Math.max(1, Math.round(rect.width));
    var y = Math.max(1, Math.round(rect.height));
    if (t.canvas.width !== g || t.canvas.height !== y) {
      t.canvas.width = g;
      t.canvas.height = y;
    }
    t.boyutGerekli = false;
    return true;
  }

  function kareCiz() {
    var gorunen = [];
    for (var j = tuvalListesi.length - 1; j >= 0; j--) {
      var item = tuvalListesi[j];
      if (!item.canvas.isConnected) { tuvalListesi.splice(j, 1); continue; }
      if (item.gorunur === false) continue;
      if (item.boyutGerekli && !boyutla(item)) continue;
      gorunen.push(item);
    }
    if (!gorunen.length) return false;

    var acik = acikMi();
    if (paletTema !== acik) paletKur(acik);
    var t = zaman;

    for (var x = 0; x < BUF_W; x++) {
      sutunFaktoru[x] = 0.94 + 0.06 * Math.sin((x / (BUF_W - 1)) * 22 - t * 1.6);
    }

    for (var y = 0; y < BUF_H; y++) {
      var ny = y / (BUF_H - 1);
      var c1 = 0.50 + 0.26 * Math.sin(ny * 3.1 + t * 0.23) + 0.10 * Math.sin(ny * 7.3 - t * 0.41);
      var c2 = 0.72 + 0.20 * Math.sin(ny * 2.4 - t * 0.19 + 1.7) + 0.07 * Math.sin(ny * 9.1 + t * 0.53);
      var c3 = 0.30 + 0.18 * Math.sin(ny * 3.7 + t * 0.17 + 3.4);
      var satir = (0.30 + 0.70 * Math.pow(1 - ny, 1.15)) *
        (0.88 + 0.12 * Math.sin(ny * 34 + t * 2.1));
      var satirBasi = y * BUF_W;

      for (var xx = 0; xx < BUF_W; xx++) {
        var nx = xx / (BUF_W - 1);
        var d1 = (nx - c1) / 0.115;
        var d2 = (nx - c2) / 0.09;
        var d3 = (nx - c3) / 0.13;
        var i = satirBasi + xx;
        var v = (Math.exp(-d1 * d1) * 0.95 +
                 Math.exp(-d2 * d2) * 0.62 +
                 Math.exp(-d3 * d3) * 0.42) * satir * sutunFaktoru[xx];
        v = (v + merkez[i]) * kenar[i];
        if (v > 1) v = 1;
        var kaynak = ((v * 255) | 0) * 4;
        var hedef = i * 4;
        veri[hedef] = paletTablo[kaynak];
        veri[hedef + 1] = paletTablo[kaynak + 1];
        veri[hedef + 2] = paletTablo[kaynak + 2];
        veri[hedef + 3] = paletTablo[kaynak + 3];
      }
    }

    bctx.putImageData(img, 0, 0);

    for (var g = 0; g < gorunen.length; g++) {
      var it = gorunen[g];
      it.ctx.clearRect(0, 0, it.canvas.width, it.canvas.height);
      it.ctx.drawImage(buf, 0, 0, it.canvas.width, it.canvas.height);
    }
    return true;
  }

  function dongu(simdi) {
    raf = window.requestAnimationFrame(dongu);
    if (document.hidden) return;
    if (simdi - sonCizim < kareAraligi) return;
    /* Aralığı biriktirerek ilerlet: 60 Hz ekranda 30 fps düzgün dağılır,
       kareler erken/geç gelip titreme yapmaz. */
    sonCizim = sonCizim ? sonCizim + kareAraligi : simdi;
    if (simdi - sonCizim > kareAraligi * 2) sonCizim = simdi;
    zaman = (simdi / 1000) % 400;
    var baslangic = performance.now();
    var cizildi = kareCiz();
    var sure = performance.now() - baslangic;
    /* Cihaz zorlanıyorsa kare hızını kademeli düşür. */
    if (cizildi && sure > 14) {
      yavasKare++;
      if (yavasKare >= 20 && kareAraligi < 66) {
        kareAraligi = kareAraligi < 50 ? 50 : 66;
        yavasKare = 0;
      }
    } else if (yavasKare > 0) {
      yavasKare--;
    }
  }

  function tekKare() {
    kareCiz();
  }

  function baslat() {
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
    if (!tuvalListesi.length || document.hidden) return;
    if (hareket.matches) {
      tekKare();
      return;
    }
    sonCizim = 0;
    raf = window.requestAnimationFrame(dongu);
  }

  /* Görünmeyen tuval çizilmez. */
  var gorunurlukIzleyici = null;
  if (window.IntersectionObserver) {
    gorunurlukIzleyici = new IntersectionObserver(function (kayitlar) {
      var degisti = false;
      for (var i = 0; i < kayitlar.length; i++) {
        for (var j = 0; j < tuvalListesi.length; j++) {
          if (tuvalListesi[j].canvas === kayitlar[i].target) {
            var gorunur = kayitlar[i].isIntersecting;
            if (tuvalListesi[j].gorunur !== gorunur) {
              tuvalListesi[j].gorunur = gorunur;
              if (gorunur) tuvalListesi[j].boyutGerekli = true;
              degisti = true;
            }
          }
        }
      }
      if (degisti) baslat();
    }, { rootMargin: '80px' });
  }

  function tara(kok) {
    var kok_ = kok || document;
    if (!kok_.querySelectorAll) return;
    var bulunanlar = kok_.querySelectorAll('.auth-visual canvas, .site-vapor canvas');
    var eklendi = false;
    for (var i = 0; i < bulunanlar.length; i++) {
      var canvas = bulunanlar[i];
      if (canvas.dataset.turboluVisual) continue;
      if (!canvas.getContext) continue;
      var ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) continue;
      canvas.dataset.turboluVisual = '1';
      tuvalListesi.push({ canvas: canvas, ctx: ctx, gorunur: true, boyutGerekli: true });
      if (gorunurlukIzleyici) gorunurlukIzleyici.observe(canvas);
      eklendi = true;
    }
    if (eklendi) baslat();
  }

  function izle() {
    if (!window.MutationObserver) return;
    new MutationObserver(function (kayitlar) {
      for (var i = 0; i < kayitlar.length; i++) {
        var eklenenler = kayitlar[i].addedNodes;
        for (var j = 0; j < eklenenler.length; j++) {
          var dugum = eklenenler[j];
          if (dugum.nodeType !== 1) continue;
          if (dugum.matches && dugum.matches('.auth-visual canvas, .site-vapor canvas')) {
            tara(dugum.parentNode);
          } else if (dugum.querySelectorAll) {
            tara(dugum);
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  var boyutZamanlayici = 0;
  window.addEventListener('resize', function () {
    window.clearTimeout(boyutZamanlayici);
    boyutZamanlayici = window.setTimeout(function () {
      for (var i = 0; i < tuvalListesi.length; i++) {
        tuvalListesi[i].boyutGerekli = true;
      }
      if (hareket.matches) tekKare();
    }, 150);
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    } else {
      baslat();
    }
  });

  if (hareket.addEventListener) {
    hareket.addEventListener('change', baslat);
  } else if (hareket.addListener) {
    hareket.addListener(baslat);
  }

  /* Tema değişirse paleti hemen yeniden uygula. */
  if (window.MutationObserver) {
    new MutationObserver(function () {
      paletTema = null;
      tekKare();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  window.TurboluAuthVisual = { baslat: tara };

  /* Site geneli arka plan perdesi: giriş ekranındaki buhar/ışık efektinin
     sakin hali. Her sayfaya bir kez eklenir; yalnızca çizim yapar. */
  function arkaPlanKur() {
    if (window.TURBOLU_VAPOR_BG === false) return;
    if (!document.body) return;
    if (document.querySelector('.site-vapor')) return;
    var kap = document.createElement('div');
    kap.className = 'site-vapor';
    kap.setAttribute('aria-hidden', 'true');
    var tuval = document.createElement('canvas');
    kap.appendChild(tuval);
    document.body.insertBefore(kap, document.body.firstChild);
  }

  function hazir() {
    arkaPlanKur();
    tara(document);
    izle();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hazir);
  } else {
    hazir();
  }
})();
