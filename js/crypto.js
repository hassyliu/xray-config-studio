/* 随机数、UUID、Base64、X25519（REALITY / WireGuard / VLESS Encryption 密钥） */
(function (XG) {
  'use strict';
  const C = (XG.C = {});

  C.rand = (n) => crypto.getRandomValues(new Uint8Array(n));
  C.hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

  C.uuid = function () {
    if (crypto.randomUUID) {
      try {
        return crypto.randomUUID();
      } catch (e) {
        /* 非安全上下文时回退 */
      }
    }
    const b = C.rand(16);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const x = C.hex(b);
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
  };

  C.b64 = function (bytes) {
    let s = '';
    for (const x of bytes) s += String.fromCharCode(x);
    return btoa(s);
  };
  C.b64url = (bytes) => C.b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  C.unb64 = function (s) {
    s = String(s).trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  };
  C.encB64 = (str) => C.b64(new TextEncoder().encode(str));
  C.decB64 = (s) => new TextDecoder().decode(C.unb64(s));

  /* ---------- X25519 (RFC 7748) ---------- */
  const P = 2n ** 255n - 19n;
  const A24 = 121665n;
  const mod = (a) => {
    a %= P;
    return a < 0n ? a + P : a;
  };
  function pow(b, e) {
    let r = 1n;
    b = mod(b);
    while (e > 0n) {
      if (e & 1n) r = (r * b) % P;
      b = (b * b) % P;
      e >>= 1n;
    }
    return r;
  }
  function le2big(b) {
    let r = 0n;
    for (let i = b.length - 1; i >= 0; i--) r = (r << 8n) | BigInt(b[i]);
    return r;
  }
  function big2le(n) {
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      out[i] = Number(n & 255n);
      n >>= 8n;
    }
    return out;
  }
  function clamp(k) {
    k = Uint8Array.from(k);
    k[0] &= 248;
    k[31] &= 127;
    k[31] |= 64;
    return k;
  }
  function scalarMult(kBytes, uBytes) {
    const k = le2big(clamp(kBytes));
    const ub = Uint8Array.from(uBytes);
    ub[31] &= 127;
    const x1 = le2big(ub);
    let x2 = 1n, z2 = 0n, x3 = x1, z3 = 1n, swap = 0n;
    for (let t = 254; t >= 0; t--) {
      const kt = (k >> BigInt(t)) & 1n;
      swap ^= kt;
      if (swap) {
        [x2, x3] = [x3, x2];
        [z2, z3] = [z3, z2];
      }
      swap = kt;
      const A = mod(x2 + z2), AA = (A * A) % P;
      const B = mod(x2 - z2), BB = (B * B) % P;
      const E = mod(AA - BB);
      const Cc = mod(x3 + z3), Dd = mod(x3 - z3);
      const DA = (Dd * A) % P, CB = (Cc * B) % P;
      x3 = mod((DA + CB) * (DA + CB));
      z3 = mod(x1 * mod((DA - CB) * (DA - CB)));
      x2 = (AA * BB) % P;
      z2 = mod(E * (AA + A24 * E));
    }
    if (swap) {
      [x2, x3] = [x3, x2];
      [z2, z3] = [z3, z2];
    }
    return big2le(mod(x2 * pow(z2, P - 2n)));
  }
  const BASE = new Uint8Array(32);
  BASE[0] = 9;

  C.x25519 = function () {
    const priv = clamp(C.rand(32));
    return { priv, pub: scalarMult(priv, BASE) };
  };
  C.x25519pub = (priv) => scalarMult(priv, BASE);
  C._scalarMult = scalarMult;

  // Xray 格式：base64 RawURL（无填充）
  C.xrayKeys = function () {
    const k = C.x25519();
    return { privateKey: C.b64url(k.priv), password: C.b64url(k.pub) };
  };
  C.xrayPub = function (priv) {
    try {
      const b = C.unb64(priv);
      if (b.length !== 32) return '';
      return C.b64url(scalarMult(b, BASE));
    } catch (e) {
      return '';
    }
  };

  // WireGuard 格式：标准 base64
  C.wgKeys = function () {
    const k = C.x25519();
    return { secretKey: C.b64(k.priv), publicKey: C.b64(k.pub) };
  };
  C.wgPub = function (priv) {
    try {
      const b = C.unb64(priv);
      if (b.length !== 32) return '';
      return C.b64(scalarMult(b, BASE));
    } catch (e) {
      return '';
    }
  };

  /* ---------- 其他生成器 ---------- */
  C.shortId = (hexLen) => C.hex(C.rand(Math.max(1, (hexLen || 16) >> 1)));
  C.shortIds = () => [C.shortId(16), C.shortId(8), C.shortId(4)];
  C.password = (n) => C.b64url(C.rand(n || 16));
  C.randPath = () => '/' + C.hex(C.rand(6));
  C.ss2022Len = (method) => (/2022-blake3-aes-128/.test(method || '') ? 16 : 32);
  C.ssKey = function (method) {
    if (/^2022-/.test(method || '')) return C.b64(C.rand(C.ss2022Len(method)));
    return C.password(16);
  };
  C.mldsaSeed = () => C.b64url(C.rand(32));

  // VLESS Encryption（X25519 认证变体，无需 ML-KEM 密钥）
  C.vlessEnc = function (mode, rtt) {
    const k = C.xrayKeys();
    mode = mode || 'native';
    return {
      decryption: `mlkem768x25519plus.${mode}.600s.${k.privateKey}`,
      encryption: `mlkem768x25519plus.${mode}.${rtt || '0rtt'}.${k.password}`,
    };
  };
  // 由服务端 decryption 推导客户端 encryption（仅 X25519 变体可推导）
  C.vlessEncClient = function (dec) {
    if (!dec || dec === 'none') return 'none';
    const p = String(dec).split('.');
    if (p.length < 4) return '';
    const pub = C.xrayPub(p[p.length - 1]);
    if (!pub) return '';
    p[2] = '0rtt';
    p[p.length - 1] = pub;
    return p.join('.');
  };
})(window.XG);
