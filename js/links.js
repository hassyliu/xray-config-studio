/* 分享链接：入站/出站 -> profile -> 链接；链接 -> profile -> 出站
 * 支持 vless:// vmess:// trojan:// ss:// hysteria2:// (hy2://) socks:// http://
 */
(function (XG) {
  'use strict';
  const U = XG.U, C = XG.C;
  const L = (XG.L = {});

  const TYPE_OF = { raw: 'tcp', mkcp: 'kcp', websocket: 'ws', grpc: 'grpc', xhttp: 'xhttp', httpupgrade: 'httpupgrade', hysteria: 'hysteria' };
  const METHOD_OF = { tcp: 'raw', raw: 'raw', kcp: 'mkcp', mkcp: 'mkcp', ws: 'websocket', websocket: 'websocket', grpc: 'grpc', gun: 'grpc', xhttp: 'xhttp', splithttp: 'xhttp', httpupgrade: 'httpupgrade', hysteria: 'hysteria' };

  const firstPort = (p) => {
    if (typeof p === 'number') return p;
    const m = String(p || '').match(/\d+/);
    return m ? Number(m[0]) : 443;
  };
  const hostFmt = (h) => (h && h.includes(':') && !h.startsWith('[') ? `[${h}]` : h);
  const enc = encodeURIComponent;
  const firstHeader = (v) => (Array.isArray(v) ? v[0] : v);

  /* ---------- streamSettings -> 链接参数 ---------- */
  function streamProfile(ss, dir) {
    ss = ss || {};
    const m = ss.method || 'raw';
    const p = { type: TYPE_OF[m] || m, security: ss.security || 'none' };
    if (m === 'raw') {
      const hd = U.get(ss, 'rawSettings.header');
      if (hd && hd.type === 'http') {
        p.headerType = 'http';
        const rq = hd.request || {};
        p.path = (rq.path || [])[0];
        p.host = firstHeader(U.get(rq, 'headers.Host'));
      }
    } else if (m === 'websocket') {
      const w = ss.wsSettings || {};
      p.path = w.path;
      p.host = w.host || U.get(w, 'headers.Host');
    } else if (m === 'httpupgrade') {
      const w = ss.httpupgradeSettings || {};
      p.path = w.path;
      p.host = w.host;
    } else if (m === 'grpc') {
      const g = ss.grpcSettings || {};
      p.serviceName = g.serviceName;
      p.authority = g.authority;
      p.mode = g.multiMode ? 'multi' : 'gun';
    } else if (m === 'xhttp') {
      const x = ss.xhttpSettings || {};
      p.path = x.path;
      p.host = x.host;
      p.mode = x.mode;
      if (x.extra) p.extra = JSON.stringify(x.extra);
    } else if (m === 'mkcp') {
      const k = ss.kcpSettings || {};
      if (k.header && k.header.type) p.headerType = k.header.type;
      if (k.seed) p.seed = k.seed;
    }
    if (p.security === 'tls') {
      const t = ss.tlsSettings || {};
      p.sni = t.serverName;
      p.alpn = (t.alpn || []).join(',');
      p.fp = t.fingerprint || (dir === 'in' ? 'chrome' : undefined);
      if (dir === 'out') {
        if (t.allowInsecure) p.allowInsecure = true;
        if (t.echConfigList) p.ech = t.echConfigList;
        if (t.pinnedPeerCertSha256) p.pcs = t.pinnedPeerCertSha256;
      }
    } else if (p.security === 'reality') {
      const r = ss.realitySettings || {};
      if (dir === 'in') {
        p.sni = (r.serverNames || [])[0];
        p.pbk = C.xrayPub(r.privateKey || '');
        p.sid = (r.shortIds || [])[0] || '';
        p.spx = '/';
        p.fp = 'chrome';
      } else {
        p.sni = r.serverName;
        p.pbk = r.password || r.publicKey;
        p.sid = r.shortId;
        p.spx = r.spiderX;
        p.fp = r.fingerprint || 'chrome';
        p.pqv = r.mldsa65Verify;
      }
    }
    return p;
  }

  /* ---------- 入站 -> profile 列表 ---------- */
  L.inboundProfiles = function (ib, host) {
    const s = ib.settings || {};
    const base = streamProfile(ib.streamSettings, 'in');
    base.address = host || 'YOUR_SERVER';
    base.port = firstPort(ib.port);
    const tag = ib.tag || ib.protocol;
    const users = Array.isArray(s.users) ? s.users : [];
    const nm = (u, i) => `${tag}-${(u && u.email) || i + 1}`;
    const out = [];
    switch (ib.protocol) {
      case 'vless': {
        const encr = C.vlessEncClient(s.decryption || 'none');
        users.forEach((u, i) => out.push(Object.assign({}, base, { proto: 'vless', id: u.id, flow: u.flow || s.flow, encryption: encr || 'none', name: nm(u, i) })));
        break;
      }
      case 'vmess':
        users.forEach((u, i) => out.push(Object.assign({}, base, { proto: 'vmess', id: u.id, scy: 'auto', name: nm(u, i) })));
        break;
      case 'trojan':
        users.forEach((u, i) => out.push(Object.assign({}, base, { proto: 'trojan', password: u.password, name: nm(u, i) })));
        break;
      case 'shadowsocks': {
        const is22 = /^2022-/.test(s.method || '');
        if (users.length)
          users.forEach((u, i) =>
            out.push(Object.assign({}, base, { proto: 'ss', method: is22 ? s.method : u.method || s.method, password: is22 && s.password ? `${s.password}:${u.password}` : u.password, name: nm(u, i) }))
          );
        else out.push(Object.assign({}, base, { proto: 'ss', method: s.method, password: s.password, name: tag }));
        break;
      }
      case 'hysteria':
        (users.length ? users : [{ auth: U.get(ib, 'streamSettings.hysteriaSettings.auth') }]).forEach((u, i) =>
          out.push(Object.assign({}, base, { proto: 'hysteria2', password: u.auth, name: nm(u, i) }))
        );
        break;
      case 'socks':
      case 'http':
        if (users.length) users.forEach((u, i) => out.push(Object.assign({}, base, { proto: ib.protocol, user: u.user, pass: u.pass, name: nm({ email: u.user }, i) })));
        else out.push(Object.assign({}, base, { proto: ib.protocol, name: tag }));
        break;
      default:
        break;
    }
    return out;
  };

  /* ---------- 出站 -> profile ---------- */
  L.outboundProfile = function (ob) {
    const s = ob.settings || {};
    const p = streamProfile(ob.streamSettings, 'out');
    Object.assign(p, { address: s.address, port: s.port, name: ob.tag || ob.protocol });
    switch (ob.protocol) {
      case 'vless':
        return Object.assign(p, { proto: 'vless', id: s.id, flow: s.flow, encryption: s.encryption || 'none' });
      case 'vmess':
        return Object.assign(p, { proto: 'vmess', id: s.id, scy: s.security || 'auto' });
      case 'trojan':
        return Object.assign(p, { proto: 'trojan', password: s.password });
      case 'shadowsocks':
        return Object.assign(p, { proto: 'ss', method: s.method, password: s.password });
      case 'hysteria':
        return Object.assign(p, { proto: 'hysteria2', password: U.get(ob, 'streamSettings.hysteriaSettings.auth') });
      case 'socks':
      case 'http':
        return Object.assign(p, { proto: ob.protocol, user: s.user, pass: s.pass });
      default:
        return null;
    }
  };

  /* ---------- profile -> 链接 ---------- */
  function qs(pairs) {
    return pairs
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}=${enc(v)}`)
      .join('&');
  }
  function stdParams(p, withEnc) {
    const pairs = [];
    if (withEnc) pairs.push(['encryption', p.encryption || 'none']);
    pairs.push(['flow', p.flow], ['security', p.security === 'none' ? 'none' : p.security]);
    if (p.security === 'tls' || p.security === 'reality') pairs.push(['sni', p.sni], ['fp', p.fp], ['alpn', p.alpn]);
    if (p.security === 'reality') pairs.push(['pbk', p.pbk], ['sid', p.sid], ['spx', p.spx], ['pqv', p.pqv]);
    if (p.security === 'tls') pairs.push(['allowInsecure', p.allowInsecure ? '1' : undefined], ['ech', p.ech], ['pcs', p.pcs]);
    pairs.push(['type', p.type || 'tcp'], ['headerType', p.headerType], ['host', p.host], ['path', p.path], ['serviceName', p.serviceName], ['authority', p.authority], ['mode', p.mode], ['seed', p.seed], ['extra', p.extra]);
    return pairs;
  }

  L.toLink = function (p) {
    if (!p) return '';
    const name = '#' + enc(p.name || '');
    const hp = `${hostFmt(p.address || '')}:${p.port || ''}`;
    switch (p.proto) {
      case 'vless':
        return `vless://${enc(p.id || '')}@${hp}?${qs(stdParams(p, true))}${name}`;
      case 'trojan':
        return `trojan://${enc(p.password || '')}@${hp}?${qs(stdParams(p, false))}${name}`;
      case 'vmess': {
        let type = p.headerType || 'none';
        if (p.type === 'grpc' || p.type === 'xhttp') type = p.mode || (p.type === 'grpc' ? 'gun' : 'auto');
        const j = {
          v: '2', ps: p.name || '', add: p.address || '', port: String(p.port || ''), id: p.id || '', aid: '0', scy: p.scy || 'auto',
          net: p.type || 'tcp', type, host: p.host || '', path: p.type === 'grpc' ? p.serviceName || '' : p.path || '',
          tls: p.security === 'tls' ? 'tls' : '', sni: p.sni || '', alpn: p.alpn || '', fp: p.security === 'tls' ? p.fp || '' : '',
        };
        return 'vmess://' + C.encB64(JSON.stringify(j));
      }
      case 'ss': {
        const ui = /^2022-/.test(p.method || '') ? `${enc(p.method)}:${enc(p.password || '')}` : C.b64url(new TextEncoder().encode(`${p.method}:${p.password || ''}`));
        const extra = p.type && p.type !== 'tcp' ? '?' + qs([['type', p.type], ['host', p.host], ['path', p.path], ['security', p.security !== 'none' ? p.security : undefined], ['sni', p.sni]]) : '';
        return `ss://${ui}@${hp}${extra}${name}`;
      }
      case 'hysteria2':
        return `hysteria2://${enc(p.password || '')}@${hp}/?${qs([['sni', p.sni], ['alpn', p.alpn], ['insecure', p.allowInsecure ? '1' : '0']])}${name}`;
      case 'socks':
        return `socks://${p.user ? C.encB64(`${p.user}:${p.pass || ''}`) + '@' : ''}${hp}${name}`;
      case 'http':
        return `http://${p.user ? `${enc(p.user)}:${enc(p.pass || '')}@` : ''}${hp}${name}`;
      default:
        return '';
    }
  };

  /* ---------- 链接 -> profile ---------- */
  function splitUrl(s) {
    const m = s.match(/^([a-z0-9+]+):\/\/(?:([^@/?#]*)@)?(\[[^\]]+\]|[^:/?#]*)(?::(\d+))?\/?(?:\?([^#]*))?(?:#(.*))?$/i);
    if (!m) throw new Error(XG.t('无法解析链接'));
    return { scheme: m[1].toLowerCase(), user: m[2], host: m[3].replace(/^\[|\]$/g, ''), port: m[4] ? Number(m[4]) : undefined, query: new URLSearchParams(m[5] || ''), name: m[6] ? safeDec(m[6]) : '' };
  }
  function safeDec(s) {
    try {
      return decodeURIComponent(s);
    } catch (e) {
      return s;
    }
  }

  L.parseLink = function (raw) {
    const s = String(raw).trim();
    if (/^vmess:\/\//i.test(s)) {
      const j = JSON.parse(C.decB64(s.slice(8)));
      const net = j.net || 'tcp';
      const p = {
        proto: 'vmess', name: j.ps, address: j.add, port: Number(j.port), id: j.id, scy: j.scy || 'auto', type: net,
        host: j.host, path: j.path, security: j.tls === 'tls' ? 'tls' : 'none', sni: j.sni, alpn: j.alpn, fp: j.fp,
      };
      if (net === 'grpc') {
        p.serviceName = j.path;
        p.mode = j.type === 'multi' ? 'multi' : 'gun';
        p.path = undefined;
      } else if (net === 'xhttp') p.mode = j.type && j.type !== 'none' ? j.type : undefined;
      else if (j.type && j.type !== 'none') p.headerType = j.type;
      return p;
    }
    if (/^ss:\/\//i.test(s)) {
      let body = s.slice(5);
      let name = '';
      const hi = body.indexOf('#');
      if (hi >= 0) {
        name = safeDec(body.slice(hi + 1));
        body = body.slice(0, hi);
      }
      if (!body.includes('@')) body = C.decB64(body.split('?')[0]) + (body.includes('?') ? '?' + body.split('?')[1] : '');
      const u = splitUrl('ss://' + body);
      let ui = safeDec(u.user || '');
      if (!ui.includes(':')) {
        try {
          ui = C.decB64(ui);
        } catch (e) {
          /* ignore */
        }
      }
      const ci = ui.indexOf(':');
      const q = u.query;
      return {
        proto: 'ss', name: name || u.name, address: u.host, port: u.port, method: ui.slice(0, ci), password: ui.slice(ci + 1),
        type: q.get('type') || 'tcp', host: q.get('host') || undefined, path: q.get('path') || undefined, security: q.get('security') || 'none', sni: q.get('sni') || undefined,
      };
    }
    const u = splitUrl(s);
    const q = u.query;
    const g = (k) => {
      const v = q.get(k);
      return v === null || v === '' ? undefined : v;
    };
    const common = {
      name: u.name, address: u.host, port: u.port, type: g('type') || 'tcp', security: g('security') || 'none', sni: g('sni') || g('peer'), fp: g('fp'), alpn: g('alpn'),
      pbk: g('pbk'), sid: g('sid'), spx: g('spx'), pqv: g('pqv'), headerType: g('headerType'), host: g('host'), path: g('path'), serviceName: g('serviceName'),
      authority: g('authority'), mode: g('mode'), seed: g('seed'), extra: g('extra'), flow: g('flow'), ech: g('ech'), pcs: g('pcs'),
      allowInsecure: g('allowInsecure') === '1' || g('insecure') === '1' || g('allowInsecure') === 'true',
    };
    switch (u.scheme) {
      case 'vless':
        return Object.assign(common, { proto: 'vless', id: safeDec(u.user || ''), encryption: g('encryption') || 'none' });
      case 'trojan':
        if (common.security === 'none' && !q.get('security')) common.security = 'tls';
        return Object.assign(common, { proto: 'trojan', password: safeDec(u.user || '') });
      case 'hysteria2':
      case 'hy2':
        return Object.assign(common, { proto: 'hysteria2', password: safeDec(u.user || ''), type: 'hysteria', security: 'tls', port: u.port || 443 });
      case 'socks':
      case 'socks5': {
        let ui = safeDec(u.user || '');
        if (ui && !ui.includes(':')) {
          try {
            ui = C.decB64(ui);
          } catch (e) {
            /* ignore */
          }
        }
        const i = ui.indexOf(':');
        return Object.assign(common, { proto: 'socks', user: ui ? ui.slice(0, i) : undefined, pass: ui ? ui.slice(i + 1) : undefined, type: 'tcp' });
      }
      case 'http':
      case 'https': {
        const ui = u.user || '';
        const i = ui.indexOf(':');
        return Object.assign(common, { proto: 'http', user: ui ? safeDec(ui.slice(0, i)) : undefined, pass: ui ? safeDec(ui.slice(i + 1)) : undefined, type: 'tcp', security: u.scheme === 'https' ? 'tls' : 'none' });
      }
      default:
        throw new Error(XG.t('不支持的链接类型：') + u.scheme);
    }
  };

  /* ---------- profile -> 出站（内部格式） ---------- */
  L.toOutbound = function (p, tag) {
    const ob = { tag: tag || 'proxy', protocol: '', settings: { address: p.address, port: Number(p.port) || 443 } };
    const s = ob.settings;
    switch (p.proto) {
      case 'vless':
        ob.protocol = 'vless';
        Object.assign(s, { id: p.id, encryption: p.encryption || 'none' });
        if (p.flow) s.flow = p.flow;
        break;
      case 'vmess':
        ob.protocol = 'vmess';
        Object.assign(s, { id: p.id, security: p.scy || 'auto' });
        break;
      case 'trojan':
        ob.protocol = 'trojan';
        s.password = p.password;
        break;
      case 'ss':
        ob.protocol = 'shadowsocks';
        Object.assign(s, { method: p.method, password: p.password });
        break;
      case 'hysteria2':
        ob.protocol = 'hysteria';
        s.version = 2;
        break;
      case 'socks':
      case 'http':
        ob.protocol = p.proto;
        if (p.user) Object.assign(s, { user: p.user, pass: p.pass });
        break;
      default:
        throw new Error(XG.t('未知协议'));
    }
    const m = p.proto === 'hysteria2' ? 'hysteria' : METHOD_OF[p.type || 'tcp'] || p.type;
    const ss = { method: m, security: p.security || 'none' };
    if (m === 'raw' && p.headerType === 'http') {
      ss.rawSettings = { header: { type: 'http', request: { path: [p.path || '/'], headers: p.host ? { Host: p.host.split(',') } : undefined } } };
    } else if (m === 'websocket') ss.wsSettings = { path: p.path || '/', host: p.host };
    else if (m === 'httpupgrade') ss.httpupgradeSettings = { path: p.path || '/', host: p.host };
    else if (m === 'grpc') ss.grpcSettings = { serviceName: p.serviceName || '', authority: p.authority, multiMode: p.mode === 'multi' || undefined };
    else if (m === 'xhttp') {
      ss.xhttpSettings = { path: p.path || '/', host: p.host, mode: p.mode };
      if (p.extra) {
        try {
          ss.xhttpSettings.extra = JSON.parse(p.extra);
        } catch (e) {
          /* ignore */
        }
      }
    } else if (m === 'mkcp') {
      ss.kcpSettings = {};
      if (p.headerType && p.headerType !== 'none') ss.kcpSettings.header = { type: p.headerType };
      if (p.seed) ss.kcpSettings.seed = p.seed;
    } else if (m === 'hysteria') ss.hysteriaSettings = { version: 2, auth: p.password };
    if (ss.security === 'tls') {
      ss.tlsSettings = { serverName: p.sni, fingerprint: p.fp, alpn: p.alpn ? p.alpn.split(',') : p.proto === 'hysteria2' ? ['h3'] : undefined };
      if (p.allowInsecure) ss.tlsSettings.allowInsecure = true;
      if (p.ech) ss.tlsSettings.echConfigList = p.ech;
      if (p.pcs) ss.tlsSettings.pinnedPeerCertSha256 = p.pcs;
    } else if (ss.security === 'reality') {
      ss.realitySettings = { serverName: p.sni, fingerprint: p.fp || 'chrome', password: p.pbk, shortId: p.sid, spiderX: p.spx, mldsa65Verify: p.pqv };
    }
    if (ss.method === 'raw' && ss.security === 'none' && !ss.rawSettings) delete ob.streamSettings;
    else ob.streamSettings = ss;
    return JSON.parse(JSON.stringify(ob));
  };
})(window.XG);
