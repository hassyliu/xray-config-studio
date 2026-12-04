/* 字段风格转换
 * 内部格式 = 最新文档风格：streamSettings.method / rawSettings / users / 扁平出站 / tunnel / reality.password+target
 * 经典风格 = 3x-ui 与旧版 Xray：network(tcp/kcp/ws) / tcpSettings / clients / vnext+servers / dokodemo-door / publicKey+dest
 */
(function (XG) {
  'use strict';
  const U = XG.U;
  const D = (XG.D = {});

  const NET_IN = {
    tcp: 'raw', raw: 'raw', kcp: 'mkcp', mkcp: 'mkcp', ws: 'websocket', websocket: 'websocket',
    splithttp: 'xhttp', xhttp: 'xhttp', grpc: 'grpc', gun: 'grpc', httpupgrade: 'httpupgrade',
    hysteria: 'hysteria', xdrive: 'xdrive', masque: 'masque',
  };
  const NET_CLASSIC = { raw: 'tcp', mkcp: 'kcp', websocket: 'ws' };
  const USER_PROTOS = ['vless', 'vmess', 'trojan', 'shadowsocks'];
  const X3UI_USER_KEYS = ['limitIp', 'totalGB', 'expiryTime', 'enable', 'tgId', 'subId', 'comment', 'reset', 'created_at', 'updated_at'];
  const clean = (o) => JSON.parse(JSON.stringify(o));

  D.NET_IN = NET_IN;
  D.NET_CLASSIC = NET_CLASSIC;

  /* ---------- 导入：任意风格 -> 内部 ---------- */
  D.normStream = function (ss) {
    if (!U.isObj(ss)) return ss;
    if (ss.network !== undefined && ss.method === undefined) {
      ss.method = NET_IN[ss.network] || ss.network;
      delete ss.network;
    } else if (ss.method) ss.method = NET_IN[ss.method] || ss.method;
    U.rename(ss, 'tcpSettings', 'rawSettings');
    U.rename(ss, 'splithttpSettings', 'xhttpSettings');
    const r = ss.realitySettings;
    if (U.isObj(r)) {
      U.rename(r, 'publicKey', 'password');
      U.rename(r, 'dest', 'target');
    }
    return ss;
  };

  const parseMaybe = (v) => {
    if (typeof v !== 'string') return v;
    try {
      return v.trim() ? JSON.parse(v) : undefined;
    } catch (e) {
      return v;
    }
  };

  D.normInbound = function (ib) {
    if (!U.isObj(ib)) return ib;
    // 3x-ui 数据库导出：settings 等字段为字符串
    ['settings', 'streamSettings', 'sniffing', 'allocate'].forEach((k) => {
      if (typeof ib[k] === 'string') {
        const v = parseMaybe(ib[k]);
        if (v === undefined) delete ib[k];
        else ib[k] = v;
      }
    });
    ['id', 'up', 'down', 'total', 'remark', 'enable', 'expiryTime', 'clientStats', 'trafficReset', 'lastTrafficResetTime', 'userId', 'allTime'].forEach((k) => {
      if (k in ib && !['settings', 'streamSettings'].includes(k)) delete ib[k];
    });
    const s = ib.settings;
    if (ib.protocol === 'dokodemo-door') {
      ib.protocol = 'tunnel';
      if (U.isObj(s)) {
        U.rename(s, 'address', 'rewriteAddress');
        U.rename(s, 'port', 'rewritePort');
        U.rename(s, 'network', 'allowedNetwork');
      }
    }
    if (U.isObj(s)) {
      U.rename(s, 'clients', 'users');
      if (['socks', 'http'].includes(ib.protocol)) U.rename(s, 'accounts', 'users');
      if (Array.isArray(s.users))
        s.users.forEach((u) => {
          if (!U.isObj(u)) return;
          X3UI_USER_KEYS.forEach((k) => delete u[k]);
          if (u.alterId === 0) delete u.alterId;
          if (u.flow === '') delete u.flow;
          if (u.security === 'auto' && ib.protocol === 'vmess') delete u.security;
        });
    }
    D.normStream(ib.streamSettings);
    return ib;
  };

  D.normOutbound = function (ob) {
    if (!U.isObj(ob)) return ob;
    const p = ob.protocol;
    const s = ob.settings;
    if (U.isObj(s)) {
      if ((p === 'vless' || p === 'vmess') && Array.isArray(s.vnext)) {
        const v = s.vnext[0] || {};
        const u = (v.users || [])[0] || {};
        const rest = Object.assign({}, s);
        delete rest.vnext;
        const flat = { address: v.address, port: v.port, id: u.id };
        if (p === 'vless') Object.assign(flat, { encryption: u.encryption, flow: u.flow || undefined });
        else Object.assign(flat, { security: u.security, experiments: u.experiments });
        Object.assign(flat, { level: u.level, email: u.email });
        ob.settings = clean(Object.assign(flat, rest));
      } else if (['trojan', 'shadowsocks', 'socks', 'http'].includes(p) && Array.isArray(s.servers)) {
        const v = s.servers[0] || {};
        const rest = Object.assign({}, s);
        delete rest.servers;
        let flat = { address: v.address, port: v.port };
        if (p === 'trojan') Object.assign(flat, { password: v.password, email: v.email, level: v.level, flow: v.flow || undefined });
        else if (p === 'shadowsocks') Object.assign(flat, { method: v.method, password: v.password, email: v.email, level: v.level, uot: v.uot, UoTVersion: v.UoTVersion });
        else {
          const u = (v.users || [])[0] || {};
          Object.assign(flat, { user: u.user, pass: u.pass, level: u.level });
        }
        ob.settings = clean(Object.assign(flat, rest));
      } else if (p === 'dns') {
        U.rename(s, 'network', 'rewriteNetwork');
        U.rename(s, 'address', 'rewriteAddress');
        U.rename(s, 'port', 'rewritePort');
      }
    }
    D.normStream(ob.streamSettings);
    return ob;
  };

  D.normConfig = function (cfg) {
    const c = U.clone(cfg) || {};
    if (Array.isArray(c.inbounds)) c.inbounds.forEach(D.normInbound);
    if (Array.isArray(c.outbounds)) c.outbounds.forEach(D.normOutbound);
    if (c.routing && Array.isArray(c.routing.rules))
      c.routing.rules.forEach((r) => {
        if (r.type === 'field') delete r.type;
        U.rename(r, 'source', 'sourceIP');
      });
    if (c.dns && Array.isArray(c.dns.servers)) c.dns.servers = c.dns.servers.map((x) => (typeof x === 'string' ? { address: x } : x));
    if (U.isObj(c.fakedns)) c.fakedns = [c.fakedns];
    if (c.log) U.rename(c.log, 'logLevel', 'loglevel');
    return c;
  };

  /* ---------- 导出：内部 -> 目标风格 ---------- */
  function classicStream(ss) {
    if (!U.isObj(ss)) return ss;
    if (ss.method !== undefined) {
      ss.network = NET_CLASSIC[ss.method] || ss.method;
      delete ss.method;
    }
    U.rename(ss, 'rawSettings', 'tcpSettings');
    const r = ss.realitySettings;
    if (U.isObj(r)) {
      U.rename(r, 'password', 'publicKey');
      U.rename(r, 'target', 'dest');
    }
    return U.reorder(ss, ['network', 'security']);
  }

  function classicIn(ib) {
    const s = ib.settings;
    if (ib.protocol === 'tunnel') {
      ib.protocol = 'dokodemo-door';
      if (U.isObj(s)) {
        U.rename(s, 'rewriteAddress', 'address');
        U.rename(s, 'rewritePort', 'port');
        U.rename(s, 'allowedNetwork', 'network');
      }
    }
    if (U.isObj(s)) {
      if (USER_PROTOS.includes(ib.protocol)) U.rename(s, 'users', 'clients');
      if (['socks', 'http'].includes(ib.protocol)) U.rename(s, 'users', 'accounts');
      if (ib.protocol === 'vless' && s.decryption === undefined) s.decryption = 'none';
    }
    if (ib.streamSettings) ib.streamSettings = classicStream(ib.streamSettings);
    return ib;
  }

  function pick(s, keys) {
    const o = {};
    keys.forEach((k) => {
      if (s[k] !== undefined) o[k] = s[k];
      delete s[k];
    });
    return o;
  }

  function classicOut(ob) {
    const p = ob.protocol;
    const s = ob.settings;
    if (U.isObj(s)) {
      if (p === 'vless' || p === 'vmess') {
        const srv = pick(s, ['address', 'port']);
        const user = p === 'vless' ? pick(s, ['id', 'encryption', 'flow', 'level', 'email']) : pick(s, ['id', 'security', 'level', 'email', 'experiments']);
        if (p === 'vless' && user.encryption === undefined) user.encryption = 'none';
        if (s.multiplex) {
          const n = Number(s.multiplex.concurrency || 0);
          if (!ob.mux) ob.mux = { enabled: n > 0, concurrency: n };
          delete s.multiplex;
        }
        ob.settings = Object.assign({ vnext: [Object.assign(srv, { users: [user] })] }, s);
      } else if (p === 'trojan' || p === 'shadowsocks') {
        const keys = p === 'trojan' ? ['address', 'port', 'password', 'email', 'level', 'flow'] : ['address', 'port', 'method', 'password', 'email', 'level', 'uot', 'UoTVersion'];
        ob.settings = Object.assign({ servers: [pick(s, keys)] }, s);
      } else if (p === 'socks' || p === 'http') {
        const srv = pick(s, ['address', 'port']);
        const u = pick(s, ['user', 'pass', 'level']);
        delete s.email;
        if (u.user !== undefined || u.pass !== undefined) srv.users = [u];
        ob.settings = Object.assign({ servers: [srv] }, s);
      } else if (p === 'dns') {
        U.rename(s, 'rewriteNetwork', 'network');
        U.rename(s, 'rewriteAddress', 'address');
        U.rename(s, 'rewritePort', 'port');
      }
    }
    if (ob.streamSettings) ob.streamSettings = classicStream(ob.streamSettings);
    return ob;
  }

  const TOP = ['log', 'api', 'dns', 'fakedns', 'inbounds', 'outbounds', 'routing', 'policy', 'stats', 'metrics', 'observatory', 'burstObservatory', 'reverse', 'version', 'env', 'geodata'];
  const IN_KEYS = ['tag', 'listen', 'port', 'protocol', 'settings', 'streamSettings', 'sniffing'];
  const OUT_KEYS = ['tag', 'protocol', 'sendThrough', 'settings', 'streamSettings', 'proxySettings', 'mux', 'targetStrategy'];
  const SS_KEYS = ['method', 'network', 'security'];

  D.exportInbound = function (ib, dialect) {
    let o = U.clone(ib);
    if (dialect === 'classic') o = classicIn(o);
    else if (o.streamSettings) o.streamSettings = U.reorder(o.streamSettings, SS_KEYS);
    return U.reorder(o, IN_KEYS);
  };
  D.exportOutbound = function (ob, dialect) {
    let o = U.clone(ob);
    if (dialect === 'classic') o = classicOut(o);
    else if (o.streamSettings) o.streamSettings = U.reorder(o.streamSettings, SS_KEYS);
    return U.reorder(o, OUT_KEYS);
  };

  D.exportConfig = function (cfg, dialect) {
    const c = U.clone(cfg) || {};
    if (c.dns && Array.isArray(c.dns.servers))
      c.dns.servers = c.dns.servers.map((x) => (U.isObj(x) && Object.keys(x).length === 1 && typeof x.address === 'string' ? x.address : x));
    if (Array.isArray(c.inbounds)) c.inbounds = c.inbounds.map((x) => D.exportInbound(x, dialect));
    if (Array.isArray(c.outbounds)) c.outbounds = c.outbounds.map((x) => D.exportOutbound(x, dialect));
    if (c.routing) {
      if (Array.isArray(c.routing.rules)) {
        c.routing.rules = c.routing.rules.map((r) => {
          const o = U.clone(r);
          if (dialect === 'classic') {
            U.rename(o, 'sourceIP', 'source');
            return Object.assign({ type: 'field' }, o);
          }
          return o;
        });
      }
      c.routing = U.reorder(c.routing, ['domainStrategy', 'rules', 'balancers']);
    }
    if (Array.isArray(c.fakedns) && !c.fakedns.length) delete c.fakedns;
    Object.keys(c).forEach((k) => {
      if (k !== 'stats' && U.isObj(c[k]) && !Object.keys(c[k]).length) delete c[k];
    });
    return U.reorder(c, TOP);
  };
})(window.XG);
