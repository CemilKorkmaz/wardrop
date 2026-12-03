// Public HTTPS landing page used by WhatsApp/SMS shares.
// Deployed with verify_jwt=false; it only serves static HTML and never reads
// the Wardrop database. The recipient still has to sign in to view a closet.
declare const Deno: { serve: (handler: () => Response) => void };

const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Wardrop dolabını aç</title>
  <style>
    :root { color-scheme: light; --ink:#302329; --muted:#8c7d84; --primary:#9e5e73; --bg:#faf7f6; --line:#ece3e4; }
    * { box-sizing: border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; padding:24px; background:var(--bg); color:var(--ink); font-family:system-ui,-apple-system,"Segoe UI",sans-serif; }
    main { width:100%; max-width:430px; padding:30px 24px; border:1px solid var(--line); border-radius:28px; background:white; text-align:center; box-shadow:0 16px 45px rgba(93,59,72,.09); }
    .logo { width:64px; height:64px; display:grid; place-items:center; margin:0 auto 16px; border-radius:22px; background:#f2e1e5; color:var(--primary); font-size:32px; }
    h1 { margin:0 0 10px; font-size:27px; letter-spacing:-.6px; }
    p { margin:0; color:var(--muted); line-height:1.55; font-size:14px; }
    .actions { display:grid; gap:10px; margin-top:24px; }
    a { min-height:52px; display:flex; align-items:center; justify-content:center; border-radius:999px; padding:0 20px; text-decoration:none; font-weight:700; font-size:15px; }
    .primary { color:white; background:linear-gradient(135deg,#ac6c80,#884a60); }
    .secondary { color:var(--primary); background:#f2e1e5; }
    small { display:block; margin-top:18px; color:var(--muted); line-height:1.5; }
    #status { margin-top:14px; min-height:20px; font-size:12px; }
  </style>
</head>
<body>
  <main>
    <div class="logo">✦</div>
    <h1>Wardrop dolabını aç</h1>
    <p>Arkadaşının paylaştığı dolabı Wardrop uygulamasında görüntüle.</p>
    <div class="actions">
      <a id="open" class="primary" href="#">Uygulamada aç</a>
      <a class="secondary" href="https://github.com/CemilKorkmaz/wardrop/releases/latest">Wardrop’u indir</a>
    </div>
    <p id="status"></p>
    <small>Uygulama yüklüyse “Uygulamada aç” düğmesine dokun. Yüklü değilse Wardrop’un güncel sürümünü indirebilirsin.</small>
  </main>
  <script>
    (function () {
      var params = new URLSearchParams(window.location.search);
      var id = (params.get('u') || '').trim();
      var status = document.getElementById('status');
      var open = document.getElementById('open');
      var download = 'https://github.com/CemilKorkmaz/wardrop/releases/latest';
      if (!id) {
        status.textContent = 'Bu paylaşım bağlantısında dolap bilgisi bulunamadı.';
        open.style.display = 'none';
        return;
      }
      var deepLink = 'wardrop://friend/' + encodeURIComponent(id);
      var intentLink = 'intent://friend/' + encodeURIComponent(id) +
        '#Intent;scheme=wardrop;package=com.wardrop.app;S.browser_fallback_url=' +
        encodeURIComponent(download) + ';end';
      var userAgent = navigator.userAgent || '';
      var isAndroid = /Android/i.test(userAgent);
      var isIOS = /iPhone|iPad|iPod/i.test(userAgent);
      open.href = isAndroid ? intentLink : deepLink;
      function openApp() {
        status.textContent = 'Wardrop açılıyor…';
        if (isAndroid) {
          window.location.href = intentLink;
          return;
        }
        window.location.href = deepLink;
        if (isIOS) {
          window.setTimeout(function () {
            if (!document.hidden) window.location.href = download;
          }, 1600);
        }
      }
      if (isAndroid || isIOS) {
        try {
          if (!window.sessionStorage.getItem('wardrop-open-attempted')) {
            window.sessionStorage.setItem('wardrop-open-attempted', '1');
            window.setTimeout(openApp, 500);
          }
        } catch (_) {
          window.setTimeout(openApp, 500);
        }
      }
    })();
  </script>
</body>
</html>`;

Deno.serve(() => new Response(html, {
  headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
  },
}));