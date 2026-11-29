// "Hey Jarvis" — detecção da palavra de ativação 100% no aparelho (openWakeWord + onnxruntime-web).
// Nenhum áudio sai do computador enquanto o Jarvis só está esperando ser chamado.
(function (root) {
  "use strict";
  var CHUNK = 1280, CONTEXT = 480, MELS = 32, MEL_WIN = 76, FEATS = 16, DIM = 96; // bloco de 80 ms a 16 kHz

  // ganho automático para voz distante: aumenta o áudio fraco (até 8x) sem estourar o que já é alto
  function makeGain() {
    var peak = 0.05;
    return function (x) {
      var m = 0, i;
      for (i = 0; i < x.length; i++) { var a = Math.abs(x[i]); if (a > m) m = a; }
      peak = Math.max(m, peak * 0.97);
      var g = Math.max(1, Math.min(8, 0.5 / Math.max(peak, 0.001)));
      var out = new Float32Array(x.length);
      for (i = 0; i < x.length; i++) out[i] = Math.max(-1, Math.min(1, x[i] * g));
      return out;
    };
  }

  // ort: biblioteca onnxruntime; models: { mel, emb, word } (URL ou bytes)
  function create(ort, models, opts) {
    opts = opts || {};
    var threshold = opts.threshold || 0.4, cooldown = opts.cooldownMs || 2000;
    var now = opts.now || function () { return Date.now(); };
    var gain = opts.gain === false ? function (x) { return x; } : makeGain();
    var mel, emb, word, tail, mels, feats, seen, last;
    function reset() {
      tail = new Float32Array(CONTEXT); mels = []; feats = []; seen = 0; last = -1e12;
      for (var i = 0; i < MEL_WIN; i++) mels.push(new Float32Array(MELS).fill(1));
      for (var j = 0; j < FEATS; j++) feats.push(new Float32Array(DIM));
    }
    function run(s, data, dims) {
      var feed = {}; feed[s.inputNames[0]] = new ort.Tensor("float32", data, dims);
      return s.run(feed).then(function (r) { return r[s.outputNames[0]]; });
    }
    function step(chunk) {
      var x = gain(chunk), input = new Float32Array(CONTEXT + CHUNK), i;
      input.set(tail);
      for (i = 0; i < CHUNK; i++) input[CONTEXT + i] = x[i] * 32767; // o modelo espera a escala de 16 bits
      tail = input.slice(CHUNK);
      return run(mel, input, [1, input.length]).then(function (m) {
        var frames = m.data.length / MELS;
        for (var f = 0; f < frames; f++) {
          var row = new Float32Array(MELS);
          for (var k = 0; k < MELS; k++) row[k] = m.data[f * MELS + k] / 10 + 2;
          mels.push(row);
        }
        mels = mels.slice(-MEL_WIN);
        var flat = new Float32Array(MEL_WIN * MELS);
        mels.forEach(function (r, n) { flat.set(r, n * MELS); });
        return run(emb, flat, [1, MEL_WIN, MELS, 1]);
      }).then(function (e) {
        feats.push(Float32Array.from(e.data)); feats = feats.slice(-FEATS);
        var flat = new Float32Array(FEATS * DIM);
        feats.forEach(function (r, n) { flat.set(r, n * DIM); });
        return run(word, flat, [1, FEATS, DIM]);
      }).then(function (s) {
        var score = s.data[0];
        if (++seen < 6) return { score: 0, hit: false }; // aquecimento
        var hit = score >= threshold && now() - last > cooldown;
        if (hit) last = now();
        return { score: score, hit: hit };
      });
    }
    var queue = Promise.resolve();
    var detector = {
      setThreshold: function (v) { threshold = v; },
      reset: function () { reset(); },
      // chunk: Float32Array com 1280 amostras (-1..1) a 16 kHz
      process: function (chunk) { var p = queue.then(function () { return step(chunk); }); queue = p.catch(function () {}); return p; },
    };
    return Promise.all([models.mel, models.emb, models.word].map(function (m) { return ort.InferenceSession.create(m); }))
      .then(function (s) { mel = s[0]; emb = s[1]; word = s[2]; reset(); return detector; });
  }

  // remove o chamado do começo da transcrição: "Hey Jarvis, abre o YouTube" -> "abre o YouTube"
  // fromWake: a gravação começa no meio do chamado, então também tira o resto da palavra ("...vis, abre")
  function stripWake(t, fromWake) {
    var s = String(t || "").replace(/^[\s,.!¡¿?-]*(?:(?:hey|ei|e aí|e ai|oi|ok|okay|olá|ola|hei|rei)[\s,.!]+)?(?:j[aá]r?v[iaeí]s?|jarbas|garvis|djarvis)(?![\wÀ-ú])[\s,.!?:;-]*/i, "");
    if (fromWake) s = s.replace(/^[\s,.!-]*(?:r?vis|is)(?![\wÀ-ú])[\s,.!?:;-]*/i, "");
    return s.trim();
  }

  var api = { create: create, stripWake: stripWake, makeGain: makeGain, CHUNK: CHUNK };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.JarvisWake = api;
})(typeof window !== "undefined" ? window : this);
