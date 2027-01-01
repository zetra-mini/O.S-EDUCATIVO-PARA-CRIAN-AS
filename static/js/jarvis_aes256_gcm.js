/**
 * Modulo Universal AES-256-GCM + PBKDF2-HMAC-SHA256 (FIPS 197 + NIST SP 800-38D)
 * Interoperavel bit a bit com Python (seguranca_aes.py), Android Java e iOS Swift.
 *
 * - Usa WebCrypto nativo (crypto.subtle) em HTTPS / localhost.
 * - Fallback puro FIPS-197 + GHASH + SHA-256 quando acessado via Wi-Fi LAN HTTP
 *   (http://192.168.x.x:8000), onde Chrome e Safari iOS desabilitam crypto.subtle.
 */
(function (global) {
  'use strict';

  var DEFAULT_AAD = 'jarvis-sync-v1';
  var DEFAULT_ITER = 100000;

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str));
    }
    var s = unescape(encodeURIComponent(String(str)));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder().decode(bytes);
    }
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  function bytesToB64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    var bin = atob(String(b64));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function randomBytes(n) {
    var out = new Uint8Array(n);
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      global.crypto.getRandomValues(out);
    } else {
      for (var i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
    }
    return out;
  }

  function timingSafeEqual(a, b) {
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= (a[i] ^ b[i]);
    return diff === 0;
  }

  // ---------------- SHA-256 + HMAC-SHA256 + PBKDF2-HMAC-SHA256 puro ----------------
  var SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256(msg) {
    var len = msg.length;
    var bitLenHi = Math.floor((len * 8) / 0x100000000);
    var bitLenLo = (len * 8) >>> 0;
    var padLen = ((len + 9 + 63) & ~63);
    var buf = new Uint8Array(padLen);
    buf.set(msg);
    buf[len] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, bitLenHi, false);
    dv.setUint32(padLen - 4, bitLenLo, false);

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Uint32Array(64);

    for (var off = 0; off < padLen; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (var i2 = 16; i2 < 64; i2++) {
        var s0 = ((w[i2 - 15] >>> 7) | (w[i2 - 15] << 25)) ^ ((w[i2 - 15] >>> 18) | (w[i2 - 15] << 14)) ^ (w[i2 - 15] >>> 3);
        var s1 = ((w[i2 - 2] >>> 17) | (w[i2 - 2] << 15)) ^ ((w[i2 - 2] >>> 19) | (w[i2 - 2] << 13)) ^ (w[i2 - 2] >>> 10);
        w[i2] = (w[i2 - 16] + s0 + w[i2 - 7] + s1) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var j = 0; j < 64; j++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + SHA_K[j] + w[j]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    var out = new Uint8Array(32);
    var odv = new DataView(out.buffer);
    odv.setUint32(0, h0, false); odv.setUint32(4, h1, false);
    odv.setUint32(8, h2, false); odv.setUint32(12, h3, false);
    odv.setUint32(16, h4, false); odv.setUint32(20, h5, false);
    odv.setUint32(24, h6, false); odv.setUint32(28, h7, false);
    return out;
  }

  function hmacSha256Precomputed(keyBytes) {
    var k = keyBytes.length > 64 ? sha256(keyBytes) : keyBytes;
    var ipad = new Uint8Array(64);
    var opad = new Uint8Array(64);
    for (var i = 0; i < 64; i++) {
      var kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    return function (data) {
      var inner = new Uint8Array(64 + data.length);
      inner.set(ipad);
      inner.set(data, 64);
      var ih = sha256(inner);
      var outer = new Uint8Array(96);
      outer.set(opad);
      outer.set(ih, 64);
      return sha256(outer);
    };
  }

  var _pureKeyCache = Object.create(null);
  var _pureKeyOrder = [];
  var _webKeyCache = Object.create(null);
  var _webKeyOrder = [];
  var MAX_KEY_CACHE = 8;

  function _cachePut(map, order, k, v) {
    if (!Object.prototype.hasOwnProperty.call(map, k)) {
      order.push(k);
      while (order.length > MAX_KEY_CACHE) {
        var old = order.shift();
        delete map[old];
      }
    }
    map[k] = v;
  }

  function limparCacheChaves() {
    _pureKeyCache = Object.create(null);
    _pureKeyOrder = [];
    _webKeyCache = Object.create(null);
    _webKeyOrder = [];
  }

  // Um bloco SHA-256 sobre um estado já pronto: h (8 palavras, entra e sai) e w (64 palavras, com as 16 do bloco)
  var SHA_K32 = new Int32Array(SHA_K);
  function sha256Bloco(h, w) {
    for (var t = 16; t < 64; t++) {
      var x = w[t - 15], y = w[t - 2];
      var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], z = h[7];
    for (var j = 0; j < 64; j++) {
      var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      var t1 = (z + S1 + ((e & f) ^ (~e & g)) + SHA_K32[j] + w[j]) | 0;
      var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      var t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      z = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + z) | 0;
  }

  // Laço síncrono enxuto (sem closure nem await por dentro): no Safari/iPhone o JIT compila direto para código nativo.
  function pbkdf2VoltasSync(dentro, fora, u, soma, w, h, qtd) {
    for (var volta = 0; volta < qtd; volta++) {
      // Passo interno: SHA-256(ipad || u)
      w[0] = u[0]; w[1] = u[1]; w[2] = u[2]; w[3] = u[3];
      w[4] = u[4]; w[5] = u[5]; w[6] = u[6]; w[7] = u[7];
      w[8] = -2147483648; // 0x80000000
      w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0; w[15] = 768;
      h[0] = dentro[0]; h[1] = dentro[1]; h[2] = dentro[2]; h[3] = dentro[3];
      h[4] = dentro[4]; h[5] = dentro[5]; h[6] = dentro[6]; h[7] = dentro[7];
      sha256Bloco(h, w);

      // Passo externo: SHA-256(opad || hash_interno)
      w[0] = h[0]; w[1] = h[1]; w[2] = h[2]; w[3] = h[3];
      w[4] = h[4]; w[5] = h[5]; w[6] = h[6]; w[7] = h[7];
      w[8] = -2147483648;
      w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0; w[15] = 768;
      h[0] = fora[0]; h[1] = fora[1]; h[2] = fora[2]; h[3] = fora[3];
      h[4] = fora[4]; h[5] = fora[5]; h[6] = fora[6]; h[7] = fora[7];
      sha256Bloco(h, w);

      u[0] = h[0]; u[1] = h[1]; u[2] = h[2]; u[3] = h[3];
      u[4] = h[4]; u[5] = h[5]; u[6] = h[6]; u[7] = h[7];
      soma[0] ^= h[0]; soma[1] ^= h[1]; soma[2] ^= h[2]; soma[3] ^= h[3];
      soma[4] ^= h[4]; soma[5] ^= h[5]; soma[6] ^= h[6]; soma[7] ^= h[7];
    }
  }

  // Sem WebCrypto (endereço da casa em http) a conta do PIN é feita aqui. Cada volta são só 2 blocos SHA-256,
  // a partir do começo já calculado da chave e sem criar memória: no iPhone entrar fica instantâneo.
  async function pbkdf2Sha256PureCached(senha, saltB64, saltBytes, iterations) {
    var cacheKey = String(senha) + '|' + String(saltB64) + '|' + String(iterations);
    if (_pureKeyCache[cacheKey]) return _pureKeyCache[cacheKey];
    var chave = utf8ToBytes(senha);
    if (chave.length > 64) chave = sha256(chave);
    var w = new Int32Array(64);
    function comecoDaChave(mascara) {
      for (var i = 0; i < 16; i++) {
        w[i] = (((chave[4 * i] || 0) << 24) | ((chave[4 * i + 1] || 0) << 16) |
                ((chave[4 * i + 2] || 0) << 8) | (chave[4 * i + 3] || 0)) ^ mascara;
      }
      var h0 = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
      sha256Bloco(h0, w);
      return h0;
    }
    var dentro = comecoDaChave(0x36363636), fora = comecoDaChave(0x5c5c5c5c);

    var bloco = new Uint8Array(saltBytes.length + 4);
    bloco.set(saltBytes);
    bloco[saltBytes.length + 3] = 1; // bloco 1 = 32 bytes (256 bits)
    var primeiroBytes = hmacSha256Precomputed(utf8ToBytes(senha))(bloco);
    var primeiro = new DataView(primeiroBytes.buffer, primeiroBytes.byteOffset, primeiroBytes.byteLength);
    var u = new Int32Array(8);
    for (var k = 0; k < 8; k++) u[k] = primeiro.getInt32(4 * k, false);
    var soma = new Int32Array(u);

    var h = new Int32Array(8);
    var restantes = Math.max(0, iterations - 1);
    var lote = 25000;
    while (restantes > 0) {
      var agora = restantes > lote ? lote : restantes;
      pbkdf2VoltasSync(dentro, fora, u, soma, w, h, agora);
      restantes -= agora;
      if (restantes > 0 && typeof setTimeout === 'function') {
        await new Promise(function (resolve) { setTimeout(resolve, 0); });
      }
    }
    var out = new Uint8Array(32);
    var saida = new DataView(out.buffer);
    for (var m = 0; m < 8; m++) saida.setInt32(4 * m, soma[m], false);
    _cachePut(_pureKeyCache, _pureKeyOrder, cacheKey, out);
    return out;
  }

  // ---------------- AES-256-GCM puro (FIPS 197 + NIST SP 800-38D) ----------------
  var SBOX = new Uint8Array([
    0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
    0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
    0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
    0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
    0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
    0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
    0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
    0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
    0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
    0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
    0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
    0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
    0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
    0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
    0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
    0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
  ]);
  var RCON = new Uint8Array([0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36]);

  function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff; }

  function expandKey256(key) {
    var rk = new Uint8Array(240);
    rk.set(key);
    for (var i = 8; i < 60; i++) {
      var prev = (i - 1) * 4;
      var t0 = rk[prev], t1 = rk[prev + 1], t2 = rk[prev + 2], t3 = rk[prev + 3];
      if (i % 8 === 0) {
        var tmp = t0;
        t0 = SBOX[t1] ^ RCON[(i / 8) - 1];
        t1 = SBOX[t2]; t2 = SBOX[t3]; t3 = SBOX[tmp];
      } else if (i % 8 === 4) {
        t0 = SBOX[t0]; t1 = SBOX[t1]; t2 = SBOX[t2]; t3 = SBOX[t3];
      }
      var p = (i - 8) * 4;
      var dst = i * 4;
      rk[dst] = rk[p] ^ t0; rk[dst + 1] = rk[p + 1] ^ t1;
      rk[dst + 2] = rk[p + 2] ^ t2; rk[dst + 3] = rk[p + 3] ^ t3;
    }
    return rk;
  }

  function encryptBlock256(rk, block) {
    var s = new Uint8Array(16);
    for (var i = 0; i < 16; i++) s[i] = block[i] ^ rk[i];
    var t = new Uint8Array(16);
    for (var rnd = 1; rnd <= 14; rnd++) {
      t[0]=SBOX[s[0]]; t[1]=SBOX[s[5]]; t[2]=SBOX[s[10]]; t[3]=SBOX[s[15]];
      t[4]=SBOX[s[4]]; t[5]=SBOX[s[9]]; t[6]=SBOX[s[14]]; t[7]=SBOX[s[3]];
      t[8]=SBOX[s[8]]; t[9]=SBOX[s[13]]; t[10]=SBOX[s[2]]; t[11]=SBOX[s[7]];
      t[12]=SBOX[s[12]]; t[13]=SBOX[s[1]]; t[14]=SBOX[s[6]]; t[15]=SBOX[s[11]];
      var off = rnd * 16;
      if (rnd < 14) {
        for (var c = 0; c < 16; c += 4) {
          var a0 = t[c], a1 = t[c + 1], a2 = t[c + 2], a3 = t[c + 3];
          var x = a0 ^ a1 ^ a2 ^ a3;
          s[c] = a0 ^ x ^ xtime(a0 ^ a1) ^ rk[off + c];
          s[c + 1] = a1 ^ x ^ xtime(a1 ^ a2) ^ rk[off + c + 1];
          s[c + 2] = a2 ^ x ^ xtime(a2 ^ a3) ^ rk[off + c + 2];
          s[c + 3] = a3 ^ x ^ xtime(a3 ^ a0) ^ rk[off + c + 3];
        }
      } else {
        for (var k = 0; k < 16; k++) s[k] = t[k] ^ rk[off + k];
      }
    }
    return s;
  }

  function gfMul128(xBytes, yBytes) {
    var z = new Uint8Array(16);
    var v = new Uint8Array(yBytes);
    for (var i = 0; i < 128; i++) {
      var bit = (xBytes[i >> 3] >> (7 - (i & 7))) & 1;
      if (bit) {
        for (var j = 0; j < 16; j++) z[j] ^= v[j];
      }
      var lsb = v[15] & 1;
      for (var k = 15; k > 0; k--) v[k] = ((v[k] >>> 1) | ((v[k - 1] & 1) << 7)) & 0xff;
      v[0] = (v[0] >>> 1) ^ (lsb ? 0xe1 : 0);
    }
    return z;
  }

  function ghash(hBytes, aad, ct) {
    var y = new Uint8Array(16);
    var sources = [aad, ct];
    for (var sIdx = 0; sIdx < sources.length; sIdx++) {
      var src = sources[sIdx];
      for (var i = 0; i < src.length; i += 16) {
        var blk = new Uint8Array(16);
        var end = Math.min(src.length, i + 16);
        for (var j = i; j < end; j++) blk[j - i] = src[j];
        for (var k = 0; k < 16; k++) y[k] ^= blk[k];
        y = gfMul128(y, hBytes);
      }
    }
    var lenBlk = new Uint8Array(16);
    var dv = new DataView(lenBlk.buffer);
    dv.setUint32(0, Math.floor((aad.length * 8) / 0x100000000), false);
    dv.setUint32(4, (aad.length * 8) >>> 0, false);
    dv.setUint32(8, Math.floor((ct.length * 8) / 0x100000000), false);
    dv.setUint32(12, (ct.length * 8) >>> 0, false);
    for (var m = 0; m < 16; m++) y[m] ^= lenBlk[m];
    return gfMul128(y, hBytes);
  }

  function gctr(rk, nonce, data) {
    var out = new Uint8Array(data.length);
    var cb = new Uint8Array(16);
    cb.set(nonce, 0);
    var dv = new DataView(cb.buffer);
    var ctr = 2;
    for (var i = 0; i < data.length; i += 16) {
      dv.setUint32(12, ctr >>> 0, false);
      var ks = encryptBlock256(rk, cb);
      var end = Math.min(data.length, i + 16);
      for (var j = i; j < end; j++) out[j] = data[j] ^ ks[j - i];
      ctr = (ctr + 1) >>> 0;
    }
    return out;
  }

  function aesGcmEncryptPure(key, iv, plain, aad) {
    var rk = expandKey256(key);
    var h = encryptBlock256(rk, new Uint8Array(16));
    var j0 = new Uint8Array(16); j0.set(iv, 0); j0[15] = 1;
    var ct = gctr(rk, iv, plain);
    var gh = ghash(h, aad, ct);
    var mask = encryptBlock256(rk, j0);
    var out = new Uint8Array(ct.length + 16);
    out.set(ct, 0);
    for (var i = 0; i < 16; i++) out[ct.length + i] = gh[i] ^ mask[i];
    return out;
  }

  function aesGcmDecryptPure(key, iv, ctTag, aad) {
    if (iv.length !== 12 || ctTag.length < 16) return null;
    var rk = expandKey256(key);
    var h = encryptBlock256(rk, new Uint8Array(16));
    var j0 = new Uint8Array(16); j0.set(iv, 0); j0[15] = 1;
    var ct = ctTag.subarray(0, ctTag.length - 16);
    var tag = ctTag.subarray(ctTag.length - 16);
    var gh = ghash(h, aad, ct);
    var mask = encryptBlock256(rk, j0);
    var expected = new Uint8Array(16);
    for (var i = 0; i < 16; i++) expected[i] = gh[i] ^ mask[i];
    if (!timingSafeEqual(tag, expected)) return null;
    return gctr(rk, iv, ct);
  }

  // ---------------- API publica (WebCrypto nativo com fallback puro) ----------------
  function hasWebCrypto() {
    return !!(global.crypto && global.crypto.subtle && typeof global.crypto.subtle.importKey === 'function');
  }

  async function derivarChaveWebCrypto(senha, saltB64, saltBytes, iter) {
    var cacheKey = String(senha) + '|' + String(saltB64) + '|' + String(iter);
    if (_webKeyCache[cacheKey]) return _webKeyCache[cacheKey];
    var baseKey = await global.crypto.subtle.importKey(
      'raw', utf8ToBytes(senha), { name: 'PBKDF2' }, false, ['deriveKey']
    );
    var derived = await global.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: iter, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    _cachePut(_webKeyCache, _webKeyOrder, cacheKey, derived);
    return derived;
  }

  async function criptografarEnvelope(obj, senha, saltB64, aad, iter) {
    var aadStr = aad || DEFAULT_AAD;
    var it = Number(iter) || DEFAULT_ITER;
    var saltBytes = b64ToBytes(saltB64);
    var iv = randomBytes(12);
    var plain = utf8ToBytes(JSON.stringify(obj));
    var aadBytes = utf8ToBytes(aadStr);
    var ctTag;

    if (hasWebCrypto()) {
      var key = await derivarChaveWebCrypto(senha, saltB64, saltBytes, it);
      var buf = await global.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv, additionalData: aadBytes, tagLength: 128 },
        key,
        plain
      );
      ctTag = new Uint8Array(buf);
    } else {
      var rawKey = await pbkdf2Sha256PureCached(senha, saltB64, saltBytes, it);
      ctTag = aesGcmEncryptPure(rawKey, iv, plain, aadBytes);
    }

    return {
      enc: 'AES-256-GCM',
      v: 1,
      kdf: 'PBKDF2-SHA256',
      iter: it,
      salt: saltB64,
      iv: bytesToB64(iv),
      aad: aadStr,
      ct: bytesToB64(ctTag)
    };
  }

  async function descriptografarEnvelope(envelope, senha, aadEsperado) {
    try {
      if (!envelope || envelope.enc !== 'AES-256-GCM' || Number(envelope.v) !== 1 || !senha) {
        return null;
      }
      var aadStr = String(envelope.aad || '');
      if (aadEsperado && aadStr !== aadEsperado) return null;
      var it = Number(envelope.iter) || DEFAULT_ITER;
      var saltBytes = b64ToBytes(envelope.salt);
      var iv = b64ToBytes(envelope.iv);
      var ctTag = b64ToBytes(envelope.ct);
      var aadBytes = utf8ToBytes(aadStr);
      var pt;

      if (hasWebCrypto()) {
        var key = await derivarChaveWebCrypto(senha, envelope.salt, saltBytes, it);
        var buf = await global.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: iv, additionalData: aadBytes, tagLength: 128 },
          key,
          ctTag
        );
        pt = new Uint8Array(buf);
      } else {
        var rawKey = await pbkdf2Sha256PureCached(senha, envelope.salt, saltBytes, it);
        pt = aesGcmDecryptPure(rawKey, iv, ctTag, aadBytes);
        if (!pt) return null;
      }
      return JSON.parse(bytesToUtf8(pt));
    } catch (e) {
      return null;
    }
  }

  var api = {
    criptografarEnvelope: criptografarEnvelope,
    descriptografarEnvelope: descriptografarEnvelope,
    hasWebCrypto: hasWebCrypto,
    limparCacheChaves: limparCacheChaves
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.JarvisAES256 = api;
})(typeof window !== 'undefined' ? window : globalThis);
