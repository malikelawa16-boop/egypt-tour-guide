(function () {
  var PROXY = 'https://egypt-guide-proxy.vercel.app', synth = window.speechSynthesis, cur = null, curBtn = null, cache = {}, files = {};
  function note(t) { var n = document.getElementById('audio-note'); if (n) n.textContent = t || ''; }
  function reset() {
    if (synth) { try { synth.cancel(); } catch (e) {} }
    if (cur) { try { cur.pause(); } catch (e) {} cur = null; }
    if (curBtn) { curBtn.textContent = '🔊 استمع للشرح'; curBtn = null; }
  }
  function chunk(t, max) {
    var out = [], c = '', ss = t.match(/[^.!?؟\n]+[.!?؟]*\n?/g) || [t];
    ss.forEach(function (r) {
      var s = r.replace(/\s+/g, ' ').trim(); if (!s) return;
      while (s.length > max) { var k = s.lastIndexOf(' ', max); if (k < max / 2) k = max; out.push(s.slice(0, k).trim()); s = s.slice(k).trim(); }
      if (!s) return;
      if ((c + ' ' + s).trim().length > max) { if (c) out.push(c); c = s; } else c = c ? c + ' ' + s : s;
    });
    if (c) out.push(c); return out;
  }
  function wav(b64, rate) {
    var bin = atob(b64), n = bin.length, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    function str(o, x) { for (var i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n, true);
    var u = new Uint8Array(buf); for (var i = 0; i < n; i++) u[44 + i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function mp3(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: 'audio/mpeg' });
  }
  function slug() { var m = /\/landmarks\/([a-z0-9-]+)\.html$/.exec(location.pathname); return m ? m[1] : ''; }
  // The guide recordings are pre-generated: landmarks/audio/<slug>.js holds one
  // base64 MP3. Loaded only when the button is pressed, then cached.
  function recording(s) {
    return new Promise(function (res, rej) {
      if (window.GUIDE_AUDIO && window.GUIDE_AUDIO[s]) return res(window.GUIDE_AUDIO[s]);
      var el = document.createElement('script');
      el.src = 'audio/' + s + '.js';
      el.onload = function () { var b = window.GUIDE_AUDIO && window.GUIDE_AUDIO[s]; b ? res(b) : rej(new Error('empty')); };
      el.onerror = function () { rej(new Error('missing')); };
      document.head.appendChild(el);
    });
  }
  async function tts(text) {
    if (cache[text]) return cache[text];
    var r = await fetch(PROXY + '/v1beta/models/gemini-2.5-flash-preview-tts:generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } }) });
    if (!r.ok) throw new Error('tts');
    var d = await r.json(), parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
    var p = parts.find(function (x) { return x.inlineData || x.inline_data; }); if (!p) throw new Error('empty');
    var inl = p.inlineData || p.inline_data, m = /rate=(\d+)/.exec(inl.mimeType || '');
    return (cache[text] = wav(inl.data, m ? +m[1] : 24000));
  }
  function play(u) { return new Promise(function (res, rej) { var a = new Audio(u); cur = a; a.onended = function () { res(); }; a.onerror = function () { rej(new Error('play')); }; var p = a.play(); if (p && p.catch) p.catch(rej); }); }
  function local(text) {
    return new Promise(function (res) {
      if (!synth) return res(false);
      var v = (synth.getVoices() || []).find(function (x) { return /^ar/i.test(x.lang); });
      if (!v) return res(false);
      var u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.onend = function () { res(true); }; u.onerror = function () { res(false); };
      synth.speak(u);
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-listen]'); if (!b) return;
    var was = curBtn === b; reset(); note(''); if (was) return;
    var el = document.getElementById(b.getAttribute('data-listen')), text = el ? el.innerText.trim() : ''; if (!text) return;
    curBtn = b; b.textContent = '■ إيقاف';
    (async function () {
      try {
        var s = slug();
        if (s) {
          try {
            if (!files[s]) files[s] = URL.createObjectURL(mp3(await recording(s)));
            if (curBtn !== b) return;
            b.textContent = '■ إيقاف';
            await play(files[s]);
            return;
          } catch (err) { /* no recording on this page yet: use the fallbacks */ }
          if (curBtn !== b) return;
        }
        if (await local(text)) return;
        if (curBtn !== b) return;
        b.textContent = '⏳ جاري التحميل...';
        var cs = chunk(text, 420);
        for (var i = 0; i < cs.length; i++) { var u = await tts(cs[i]); if (curBtn !== b) return; b.textContent = '■ إيقاف'; await play(u); if (curBtn !== b) return; }
      } catch (err) { if (curBtn === b) note('تعذر تشغيل الصوت دلوقتي. جرب تاني بعد شوية.'); }
      finally { if (curBtn === b) reset(); }
    })();
  });
})();
