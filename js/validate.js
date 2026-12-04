/* 配置检查：常见错误与兼容性提示 */
(function (XG) {
  'use strict';
  const U = XG.U, C = XG.C, S = XG.S, t = XG.t;
  const V = (XG.V = {});

  V.check = function (cfg, meta) {
    const out = [];
    const add = (lv, where, msg, nav) => out.push({ lv, where, msg, nav });
    const ins = cfg.inbounds || [];
    const outs = cfg.outbounds || [];
    const dialect = meta.dialect;

    const dupCheck = (arr, kind, sec) => {
      const seen = {};
      arr.forEach((x, i) => {
        if (!x.tag) return;
        if (seen[x.tag] !== undefined) add('error', `${kind} #${i + 1}`, t('标签 "{0}" 重复', x.tag), [sec, i]);
        seen[x.tag] = i;
      });
    };
    dupCheck(ins, t('入站'), 'inbounds');
    dupCheck(outs, t('出站'), 'outbounds');

    if (!outs.length) add('warn', t('出站'), t('没有任何出站，流量将无处可去'), ['outbounds']);
    else if (['blackhole', 'dns'].includes(outs[0].protocol)) add('warn', t('出站 #1'), t('第一个出站（默认出站）是 {0}，未匹配规则的流量都会走它', outs[0].protocol), ['outbounds', 0]);

    const ports = {};
    ins.forEach((ib, i) => {
      const w = t('入站 #{0} {1}', i + 1, ib.tag || '');
      const nav = ['inbounds', i];
      const s = ib.settings || {};
      const ss = ib.streamSettings || {};
      const m = ss.method || 'raw';
      const sec = ss.security || 'none';
      if (ib.protocol !== 'tun' && (ib.port === undefined || ib.port === '')) add('error', w, t('未设置端口'), nav);
      if (ib.port !== undefined && ib.protocol !== 'tun') {
        const key = (ib.listen || '0.0.0.0') + '|' + ib.port + '|' + (m === 'hysteria' || m === 'mkcp' ? 'udp' : 'tcp');
        if (ports[key] !== undefined) add('error', w, t('与入站 #{0} 端口 {1} 冲突', ports[key] + 1, ib.port), nav);
        ports[key] = i;
      }
      if (['vless', 'vmess', 'trojan', 'hysteria', 'masque'].includes(ib.protocol) && !(s.users && s.users.length)) add('error', w, t('没有任何用户'), nav);
      if (ib.protocol === 'vless') {
        if (s.decryption === undefined && dialect === 'new') add('warn', w, t('VLESS 入站需要 decryption（通常为 "none"）'), nav);
        (s.users || []).forEach((u, j) => {
          if (!u.id) add('error', w, t('用户 #{0} 缺少 id', j + 1), nav);
          if (u.flow && u.flow.startsWith('xtls-rprx-vision')) {
            if (!['raw', 'xhttp'].includes(m)) add('error', w, t('用户 #{0} 使用 Vision 流控，但传输为 {1}（仅支持 RAW）', j + 1, m), nav);
            if (sec === 'none' && (s.decryption || 'none') === 'none') add('warn', w, t('Vision 流控需要 TLS / REALITY 或 VLESS Encryption'), nav);
          }
        });
      }
      if (ib.protocol === 'shadowsocks') {
        const mth = s.method || '';
        if (!mth) add('error', w, t('未设置加密方式'), nav);
        if (/^2022-/.test(mth)) {
          const need = C.ss2022Len(mth);
          const chk = (pw, label) => {
            try {
              const n = C.unb64(pw || '').length;
              if (n !== need) add('error', w, t('{0}长度为 {1} 字节，{2} 需要 {3} 字节的 base64 密钥', label, n, mth, need), nav);
            } catch (e) {
              add('error', w, t('{0}不是有效的 base64', label), nav);
            }
          };
          if (s.password !== undefined || !(s.users && s.users.length)) chk(s.password, t('密钥'));
          (s.users || []).forEach((u, j) => chk(u.password, t('用户 #{0} 密钥', j + 1)));
        } else if (!s.password && !(s.users && s.users.length)) add('error', w, t('未设置密码'), nav);
      }
      if (ib.protocol === 'socks' && s.auth === 'password' && !(s.users && s.users.length)) add('error', w, t('SOCKS 已启用密码认证但没有账号'), nav);
      if (sec === 'reality') {
        const r = ss.realitySettings || {};
        if (!['raw', 'xhttp', 'grpc'].includes(m)) add('error', w, t('REALITY 不支持 {0} 传输', m), nav);
        if (!r.privateKey) add('error', w, t('REALITY 缺少 privateKey'), nav);
        else if (!C.xrayPub(r.privateKey)) add('error', w, t('REALITY privateKey 格式无效（需 32 字节 base64url）'), nav);
        if (!r.target) add('error', w, t('REALITY 缺少 target（dest）'), nav);
        if (!(r.serverNames && r.serverNames.length)) add('error', w, t('REALITY 缺少 serverNames'), nav);
        if (!(r.shortIds && r.shortIds.length)) add('error', w, t('REALITY 缺少 shortIds'), nav);
        (r.shortIds || []).forEach((sid) => {
          if (!/^([0-9a-fA-F]{2}){0,8}$/.test(sid)) add('error', w, t('shortId "{0}" 无效：需为偶数长度十六进制、最长 16 位', sid), nav);
        });
      }
      if (sec === 'tls') {
        const tl = ss.tlsSettings || {};
        if (!(tl.certificates && tl.certificates.length)) add('warn', w, t('TLS 入站未配置证书'), nav);
      }
      if (['hysteria', 'masque'].includes(m) && sec !== 'tls') add('error', w, t('{0} 传输必须使用 TLS', m), nav);
      if (ib.protocol === 'hysteria' && m !== 'hysteria') add('error', w, t('Hysteria2 入站需要 hysteria 传输'), nav);
      if (ib.protocol === 'masque' && m !== 'masque') add('error', w, t('MASQUE 入站需要 masque 传输'), nav);
      if (s.fallbacks && s.fallbacks.length && (m !== 'raw' || sec === 'reality')) add('warn', w, t('回落仅在 RAW + TLS/none 下生效'), nav);
      if (dialect === 'classic' && ['tun', 'masque'].includes(ib.protocol)) add('warn', w, t('{0} 为新版特性，经典/旧版 Xray 不支持', ib.protocol), nav);
      if (dialect === 'classic' && ['xdrive', 'masque'].includes(m)) add('warn', w, t('{0} 传输为新版特性', m), nav);
      if (dialect === 'classic' && ss.finalmask) add('warn', w, t('finalmask 为新版特性'), nav);
    });

    outs.forEach((ob, i) => {
      const w = t('出站 #{0} {1}', i + 1, ob.tag || '');
      const nav = ['outbounds', i];
      const s = ob.settings || {};
      const ss = ob.streamSettings || {};
      const m = ss.method || 'raw';
      const sec = ss.security || 'none';
      if (['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria', 'masque'].includes(ob.protocol)) {
        if (!s.address) add('error', w, t('缺少服务器地址'), nav);
        if (!s.port) add('error', w, t('缺少端口'), nav);
      }
      if (['vless', 'vmess'].includes(ob.protocol) && !s.id) add('error', w, t('缺少 UUID'), nav);
      if (ob.protocol === 'trojan' && !s.password) add('error', w, t('缺少密码'), nav);
      if (ob.protocol === 'vless' && s.flow && s.flow.startsWith('xtls-rprx-vision') && !['raw', 'xhttp'].includes(m)) add('error', w, t('Vision 流控仅支持 RAW 传输'), nav);
      if (sec === 'reality') {
        const r = ss.realitySettings || {};
        if (!r.password) add('error', w, t('REALITY 缺少公钥 password（publicKey）'), nav);
        if (!r.serverName) add('warn', w, t('REALITY 未设置 serverName'), nav);
        if (r.shortId && !/^([0-9a-fA-F]{2}){0,8}$/.test(r.shortId)) add('error', w, t('shortId 格式无效'), nav);
      }
      if (sec === 'tls' && U.get(ss, 'tlsSettings.allowInsecure')) add('warn', w, t('allowInsecure 已弃用且不安全，建议改用 pinnedPeerCertSha256'), nav);
      if (ob.protocol === 'hysteria' && m !== 'hysteria') add('error', w, t('Hysteria2 出站需要 hysteria 传输'), nav);
      if (['hysteria', 'masque'].includes(m) && sec !== 'tls') add('error', w, t('{0} 传输必须使用 TLS', m), nav);
      const dp = U.get(ss, 'sockopt.dialerProxy');
      if (dp && !outs.some((o) => o.tag === dp)) add('error', w, t('dialerProxy 指向不存在的出站 "{0}"', dp), nav);
      if (dp && dp === ob.tag) add('error', w, t('dialerProxy 不能指向自身'), nav);
      const pt = U.get(ob, 'proxySettings.tag');
      if (pt && dialect === 'classic' && !outs.some((o) => o.tag === pt)) add('error', w, t('proxySettings.tag 指向不存在的出站 "{0}"', pt), nav);
      if (ob.protocol === 'wireguard') {
        if (!s.secretKey || !C.wgPub(s.secretKey)) add('error', w, t('WireGuard 私钥无效'), nav);
        (s.peers || []).forEach((p, j) => !p.publicKey && add('error', w, t('对端 #{0} 缺少公钥', j + 1), nav));
      }
      if (ob.protocol === 'loopback' && s.inboundTag && !ins.some((x) => x.tag === s.inboundTag)) add('warn', w, t('loopback 指向不存在的入站 "{0}"', s.inboundTag), nav);
    });

    const r = cfg.routing || {};
    const outTags = outs.map((o) => o.tag);
    const inTags = ins.map((o) => o.tag);
    if (cfg.api && cfg.api.tag && !cfg.api.listen) inTags.push(cfg.api.tag);
    if (cfg.dns && cfg.dns.tag) inTags.push(cfg.dns.tag);
    const balTags = (r.balancers || []).map((b) => b.tag);
    const special = cfg.api && cfg.api.tag ? [cfg.api.tag] : [];
    (r.rules || []).forEach((rule, i) => {
      const w = t('路由规则 #{0}{1}', i + 1, rule.ruleTag ? ' ' + rule.ruleTag : '');
      const nav = ['routing'];
      if (!rule.outboundTag && !rule.balancerTag) add('error', w, t('未指定 outboundTag 或 balancerTag'), nav);
      if (rule.outboundTag && !outTags.includes(rule.outboundTag) && !special.includes(rule.outboundTag)) add('error', w, t('出站 "{0}" 不存在', rule.outboundTag), nav);
      if (rule.balancerTag && !balTags.includes(rule.balancerTag)) add('error', w, t('负载均衡 "{0}" 不存在', rule.balancerTag), nav);
      if (rule.outboundTag && rule.balancerTag) add('warn', w, t('同时设置了 outboundTag 与 balancerTag，balancerTag 将被忽略'), nav);
      (rule.inboundTag || []).forEach((tg) => !inTags.includes(tg) && add('warn', w, t('入站 "{0}" 不存在', tg), nav));
      const conds = ['domain', 'ip', 'port', 'sourcePort', 'localPort', 'network', 'sourceIP', 'localIP', 'user', 'inboundTag', 'protocol', 'attrs', 'process', 'vlessRoute'];
      if (!conds.some((k) => rule[k] !== undefined)) add('warn', w, t('没有任何匹配条件（将匹配所有流量）'), nav);
      if (rule.protocol && !ins.some((ib) => U.get(ib, 'sniffing.enabled'))) add('warn', w, t('protocol 匹配需要入站开启嗅探'), nav);
    });
    (r.balancers || []).forEach((b, i) => {
      const w = t('负载均衡 #{0} {1}', i + 1, b.tag || '');
      if (!b.tag) add('error', w, t('缺少 tag'), ['routing']);
      if (!(b.selector && b.selector.length)) add('error', w, t('缺少 selector'), ['routing']);
      else if (!b.selector.some((p) => outTags.some((tg) => tg && tg.startsWith(p)))) add('warn', w, t('selector 没有匹配任何出站'), ['routing']);
      const st = U.get(b, 'strategy.type');
      if ((st === 'leastPing' || st === 'leastLoad') && !cfg.observatory && !cfg.burstObservatory) add('warn', w, t('{0} 需要配置 observatory 或 burstObservatory', st), ['observatory']);
    });

    const pol = cfg.policy || {};
    const lv = pol.levels || {};
    const wantsUserStats = Object.values(lv).some((x) => x && (x.statsUserUplink || x.statsUserDownlink || x.statsUserOnline));
    const wantsSys = Object.values(pol.system || {}).some(Boolean);
    if ((wantsUserStats || wantsSys) && !cfg.stats) add('warn', t('策略'), t('已开启统计项，但未启用 stats 对象'), ['api']);
    if (cfg.api && !cfg.api.listen && cfg.api.tag) {
      const hasIn = ins.some((x) => x.tag === cfg.api.tag);
      const hasRule = (r.rules || []).some((x) => x.outboundTag === cfg.api.tag);
      if (!hasIn || !hasRule) add('warn', 'API', t('未设置 api.listen 时，需要 tag 同名的入站（tunnel）和路由规则'), ['api']);
    }
    if ((cfg.dns && (cfg.dns.servers || []).some((x) => (x.address || x) === 'fakedns')) && !(cfg.fakedns && cfg.fakedns.length)) add('warn', 'DNS', t('使用了 fakedns 服务器但未配置 FakeDNS 地址池'), ['fakedns']);

    return out;
  };
})(window.XG);
