/* 预设模板与新建项默认值（内部格式） */
(function (XG) {
  'use strict';
  const U = XG.U, C = XG.C;
  const T = (XG.T = {});

  const SNIFF = () => ({ enabled: true, destOverride: ['http', 'tls', 'quic'], routeOnly: true });
  const CERT = () => [{ certificateFile: '/etc/ssl/xray/fullchain.pem', keyFile: '/etc/ssl/xray/privkey.pem' }];
  const direct = () => ({ tag: 'direct', protocol: 'freedom' });
  const block = () => ({ tag: 'block', protocol: 'blackhole' });

  T.blank = () => ({
    log: { loglevel: 'warning' },
    inbounds: [],
    outbounds: [direct(), block()],
    routing: { domainStrategy: 'AsIs' },
  });

  function server(inbounds) {
    return {
      log: { loglevel: 'warning' },
      inbounds,
      outbounds: [direct(), block()],
      routing: {
        domainStrategy: 'AsIs',
        rules: [
          { ruleTag: 'block-private', ip: ['geoip:private'], outboundTag: 'block' },
          { ruleTag: 'block-bt', protocol: ['bittorrent'], outboundTag: 'block' },
        ],
      },
    };
  }

  function realityIn(method, extra) {
    const k = C.xrayKeys();
    return Object.assign(
      {
        tag: 'vless-reality',
        listen: '0.0.0.0',
        port: 443,
        protocol: 'vless',
        settings: { users: [{ id: C.uuid(), flow: method === 'raw' ? 'xtls-rprx-vision' : undefined, email: 'user1' }], decryption: 'none' },
        streamSettings: {
          method,
          security: 'reality',
          realitySettings: { target: 'www.microsoft.com:443', serverNames: ['www.microsoft.com'], privateKey: k.privateKey, shortIds: C.shortIds() },
        },
        sniffing: SNIFF(),
      },
      extra || {}
    );
  }

  T.clientBase = function (proxies) {
    const outs = proxies.length ? proxies : [T.proxyPlaceholder()];
    return {
      log: { loglevel: 'warning' },
      dns: {
        servers: [
          { address: 'https://1.1.1.1/dns-query', domains: ['geosite:geolocation-!cn'] },
          { address: '223.5.5.5', domains: ['geosite:cn'], expectedIPs: ['geoip:cn'], skipFallback: true },
          { address: 'localhost' },
        ],
        queryStrategy: 'UseIP',
      },
      inbounds: [
        { tag: 'socks-in', listen: '127.0.0.1', port: 10808, protocol: 'socks', settings: { udp: true }, sniffing: SNIFF() },
        { tag: 'http-in', listen: '127.0.0.1', port: 10809, protocol: 'http', sniffing: SNIFF() },
      ],
      outbounds: [...outs, direct(), block()],
      routing: {
        domainStrategy: 'IPIfNonMatch',
        rules: [
          { ruleTag: 'private-direct', ip: ['geoip:private'], outboundTag: 'direct' },
          { ruleTag: 'ads-block', domain: ['geosite:category-ads-all'], outboundTag: 'block' },
          { ruleTag: 'cn-domain', domain: ['geosite:cn'], outboundTag: 'direct' },
          { ruleTag: 'cn-ip', ip: ['geoip:cn'], outboundTag: 'direct' },
        ],
      },
    };
  };

  T.proxyPlaceholder = () => ({
    tag: 'proxy',
    protocol: 'vless',
    settings: { address: 'YOUR_SERVER', port: 443, id: C.uuid(), encryption: 'none', flow: 'xtls-rprx-vision' },
    streamSettings: { method: 'raw', security: 'reality', realitySettings: { serverName: 'www.microsoft.com', fingerprint: 'chrome', password: XG.t('服务端公钥'), shortId: '' } },
  });

  T.list = [
    {
      id: 'vless-reality-vision',
      kind: 'server',
      name: 'VLESS + REALITY + Vision',
      desc: '当前最推荐的直连方案：RAW 传输 + XTLS Vision，无需域名与证书',
      build: () => server([realityIn('raw')]),
    },
    {
      id: 'vless-xhttp-reality',
      kind: 'server',
      name: 'VLESS + XHTTP + REALITY',
      desc: 'XHTTP 传输 + REALITY，抗封锁能力强，支持上下行分离',
      build: () => {
        const c = server([realityIn('xhttp', { tag: 'vless-xhttp-reality' })]);
        c.inbounds[0].streamSettings.xhttpSettings = { path: C.randPath(), mode: 'auto' };
        return c;
      },
    },
    {
      id: 'vless-xhttp-tls',
      kind: 'server',
      name: 'VLESS + XHTTP + TLS（可过 CDN）',
      desc: '需要域名与证书，可套 Cloudflare 等 CDN',
      build: () =>
        server([
          {
            tag: 'vless-xhttp-tls',
            listen: '0.0.0.0',
            port: 443,
            protocol: 'vless',
            settings: { users: [{ id: C.uuid(), email: 'user1' }], decryption: 'none' },
            streamSettings: {
              method: 'xhttp',
              security: 'tls',
              xhttpSettings: { path: C.randPath(), mode: 'auto' },
              tlsSettings: { serverName: 'your.domain.com', alpn: ['h2', 'http/1.1'], certificates: CERT() },
            },
            sniffing: SNIFF(),
          },
        ]),
    },
    {
      id: 'vmess-ws-tls',
      kind: 'server',
      name: 'VMess + WebSocket + TLS',
      desc: '兼容性最好的经典 CDN 方案',
      build: () =>
        server([
          {
            tag: 'vmess-ws-tls',
            listen: '0.0.0.0',
            port: 443,
            protocol: 'vmess',
            settings: { users: [{ id: C.uuid(), email: 'user1' }] },
            streamSettings: { method: 'websocket', security: 'tls', wsSettings: { path: C.randPath() }, tlsSettings: { serverName: 'your.domain.com', certificates: CERT() } },
            sniffing: SNIFF(),
          },
        ]),
    },
    {
      id: 'trojan-tls',
      kind: 'server',
      name: 'Trojan + TLS + 回落',
      desc: 'Trojan over RAW TLS，非 Trojan 流量回落到本机 80 端口网站',
      build: () =>
        server([
          {
            tag: 'trojan-tls',
            listen: '0.0.0.0',
            port: 443,
            protocol: 'trojan',
            settings: { users: [{ password: C.password(16), email: 'user1' }], fallbacks: [{ dest: 80 }] },
            streamSettings: { method: 'raw', security: 'tls', tlsSettings: { serverName: 'your.domain.com', alpn: ['h2', 'http/1.1'], certificates: CERT() } },
            sniffing: SNIFF(),
          },
        ]),
    },
    {
      id: 'ss2022',
      kind: 'server',
      name: 'Shadowsocks 2022',
      desc: '2022-blake3-aes-128-gcm，TCP + UDP',
      build: () =>
        server([
          {
            tag: 'ss2022',
            listen: '0.0.0.0',
            port: U.randPort(),
            protocol: 'shadowsocks',
            settings: { method: '2022-blake3-aes-128-gcm', password: C.ssKey('2022-blake3-aes-128-gcm'), network: 'tcp,udp' },
            sniffing: SNIFF(),
          },
        ]),
    },
    {
      id: 'hysteria2',
      kind: 'server',
      name: 'Hysteria2',
      desc: '基于 QUIC 的 Hysteria2（新版 Xray 原生支持），需证书',
      build: () =>
        server([
          {
            tag: 'hysteria2',
            listen: '0.0.0.0',
            port: 443,
            protocol: 'hysteria',
            settings: { version: 2, users: [{ auth: C.password(16), email: 'user1' }] },
            streamSettings: { method: 'hysteria', security: 'tls', hysteriaSettings: { version: 2 }, tlsSettings: { serverName: 'your.domain.com', alpn: ['h3'], certificates: CERT() } },
            sniffing: SNIFF(),
          },
        ]),
    },
    {
      id: 'multi',
      kind: 'server',
      name: '多协议合集',
      desc: 'REALITY Vision + XHTTP REALITY + SS2022，共用直连/阻断与统计',
      build: () => {
        const c = server([realityIn('raw'), realityIn('xhttp', { tag: 'vless-xhttp-reality', port: 8443 })]);
        c.inbounds[1].streamSettings.xhttpSettings = { path: C.randPath() };
        c.inbounds.push({
          tag: 'ss2022',
          listen: '0.0.0.0',
          port: U.randPort(),
          protocol: 'shadowsocks',
          settings: { method: '2022-blake3-aes-128-gcm', password: C.ssKey('2022-blake3-aes-128-gcm'), network: 'tcp,udp' },
          sniffing: SNIFF(),
        });
        c.stats = {};
        c.policy = { levels: { 0: { statsUserUplink: true, statsUserDownlink: true } }, system: { statsInboundUplink: true, statsInboundDownlink: true, statsOutboundUplink: true, statsOutboundDownlink: true } };
        c.api = { tag: 'api', listen: '127.0.0.1:10085', services: ['HandlerService', 'StatsService', 'LoggerService'] };
        return c;
      },
    },
    {
      id: 'client-basic',
      kind: 'client',
      name: '客户端：分流（国内直连）',
      desc: '本地 SOCKS 10808 / HTTP 10809，国内直连、广告拦截、DNS 分流',
      build: () => T.clientBase([]),
    },
    {
      id: 'client-tun',
      kind: 'client',
      name: '客户端：TUN 全局',
      desc: '新版 Xray 原生 TUN，自动路由表 + DNS 劫持（需管理员权限）',
      build: () => {
        const c = T.clientBase([]);
        c.inbounds.unshift({
          tag: 'tun-in',
          protocol: 'tun',
          settings: { name: 'xray0', mtu: 1500, gateway: ['172.19.0.1/30'], dns: ['172.19.0.2'], autoSystemRoutingTable: ['0.0.0.0/0', '::/0'], autoOutboundsInterface: 'auto' },
          sniffing: SNIFF(),
        });
        c.outbounds.push({ tag: 'dns-out', protocol: 'dns' });
        c.routing.rules.unshift({ ruleTag: 'dns-hijack', inboundTag: ['tun-in'], port: 53, outboundTag: 'dns-out' });
        return c;
      },
    },
    {
      id: 'client-balancer',
      kind: 'client',
      name: '客户端：多节点负载均衡',
      desc: 'leastPing 自动选优 + burstObservatory 探测',
      build: () => {
        const a = T.proxyPlaceholder();
        a.tag = 'proxy-a';
        const b = T.proxyPlaceholder();
        b.tag = 'proxy-b';
        const c = T.clientBase([a, b]);
        c.routing.balancers = [{ tag: 'auto', selector: ['proxy-'], strategy: { type: 'leastPing' }, fallbackTag: 'proxy-a' }];
        c.routing.rules.push({ ruleTag: 'default', network: 'tcp,udp', balancerTag: 'auto' });
        c.burstObservatory = { subjectSelector: ['proxy-'], pingConfig: { destination: 'https://connectivitycheck.gstatic.com/generate_204', interval: '1m', sampling: 3, timeout: '5s' } };
        return c;
      },
    },
  ];

  /* ---------- 新建入站/出站的默认值 ---------- */
  T.inSettings = function (proto) {
    switch (proto) {
      case 'vless':
        return { settings: { users: [{ id: C.uuid(), email: 'user1' }], decryption: 'none' }, sniffing: SNIFF() };
      case 'vmess':
        return { settings: { users: [{ id: C.uuid(), email: 'user1' }] }, sniffing: SNIFF() };
      case 'trojan':
        return { settings: { users: [{ password: C.password(16), email: 'user1' }] }, streamSettings: { method: 'raw', security: 'tls', tlsSettings: { certificates: CERT() } }, sniffing: SNIFF() };
      case 'shadowsocks':
        return { settings: { method: '2022-blake3-aes-128-gcm', password: C.ssKey('2022-blake3-aes-128-gcm'), network: 'tcp,udp' }, sniffing: SNIFF() };
      case 'hysteria':
        return {
          settings: { version: 2, users: [{ auth: C.password(16), email: 'user1' }] },
          streamSettings: { method: 'hysteria', security: 'tls', hysteriaSettings: { version: 2 }, tlsSettings: { alpn: ['h3'], certificates: CERT() } },
          sniffing: SNIFF(),
        };
      case 'socks':
        return { settings: { auth: 'noauth', udp: true }, sniffing: SNIFF() };
      case 'http':
        return { settings: {}, sniffing: SNIFF() };
      case 'tunnel':
        return { settings: { rewriteAddress: '1.1.1.1', rewritePort: 53, allowedNetwork: 'tcp,udp' } };
      case 'wireguard':
        return { settings: { secretKey: C.wgKeys().secretKey, peers: [{ publicKey: '', allowedIPs: ['10.0.0.2/32'] }] } };
      case 'tun':
        return { settings: { name: 'xray0', mtu: 1500, gateway: ['172.19.0.1/30'], autoSystemRoutingTable: ['0.0.0.0/0', '::/0'], autoOutboundsInterface: 'auto' }, sniffing: SNIFF() };
      case 'masque':
        return { settings: { users: [{ email: 'user1', pass: C.password(12) }], address: ['10.0.0.1/30'] }, streamSettings: { method: 'masque', security: 'tls', tlsSettings: { certificates: CERT() } } };
      default:
        return { settings: {} };
    }
  };
  T.newInbound = function (proto, cfg) {
    const used = (cfg.inbounds || []).map((x) => x.tag);
    const ports = { socks: 10808, http: 10809, tunnel: 5353 };
    const ib = { tag: U.uniqTag(proto + '-in', used), listen: proto === 'socks' || proto === 'http' ? '127.0.0.1' : '0.0.0.0', port: ports[proto] || U.randPort(), protocol: proto };
    if (proto === 'tun') {
      delete ib.listen;
      delete ib.port;
    }
    return Object.assign(ib, T.inSettings(proto));
  };

  T.outSettings = function (proto) {
    switch (proto) {
      case 'vless':
        return { settings: { address: '', port: 443, id: '', encryption: 'none' } };
      case 'vmess':
        return { settings: { address: '', port: 443, id: '', security: 'auto' } };
      case 'trojan':
        return { settings: { address: '', port: 443, password: '' }, streamSettings: { method: 'raw', security: 'tls', tlsSettings: { fingerprint: 'chrome' } } };
      case 'shadowsocks':
        return { settings: { address: '', port: 8388, method: '2022-blake3-aes-128-gcm', password: '' } };
      case 'hysteria':
        return { settings: { version: 2, address: '', port: 443 }, streamSettings: { method: 'hysteria', security: 'tls', hysteriaSettings: { version: 2, auth: '' }, tlsSettings: { alpn: ['h3'] } } };
      case 'socks':
      case 'http':
        return { settings: { address: '127.0.0.1', port: proto === 'socks' ? 1080 : 8080 } };
      case 'wireguard':
        return { settings: { secretKey: C.wgKeys().secretKey, address: ['10.0.0.2/32'], peers: [{ endpoint: '', publicKey: '', allowedIPs: ['0.0.0.0/0', '::/0'] }] } };
      case 'loopback':
        return { settings: { inboundTag: '' } };
      case 'masque':
        return { settings: { address: '', port: 443 }, streamSettings: { method: 'masque', security: 'tls' } };
      default:
        return {};
    }
  };
  const OUT_TAG = { freedom: 'direct', blackhole: 'block', dns: 'dns-out', loopback: 'loopback' };
  T.newOutbound = function (proto, cfg) {
    const used = (cfg.outbounds || []).map((x) => x.tag);
    return Object.assign({ tag: U.uniqTag(OUT_TAG[proto] || proto, used), protocol: proto }, T.outSettings(proto));
  };

  T.outPresets = [
    ['直连 direct', (cfg) => Object.assign(direct(), { tag: U.uniqTag('direct', (cfg.outbounds || []).map((x) => x.tag)) })],
    ['阻断 block', (cfg) => Object.assign(block(), { tag: U.uniqTag('block', (cfg.outbounds || []).map((x) => x.tag)) })],
    ['仅 IPv4 直连', (cfg) => ({ tag: U.uniqTag('direct-v4', (cfg.outbounds || []).map((x) => x.tag)), protocol: 'freedom', streamSettings: { sockopt: { domainStrategy: 'UseIPv4' } } })],
    ['DNS 出站', (cfg) => ({ tag: U.uniqTag('dns-out', (cfg.outbounds || []).map((x) => x.tag)), protocol: 'dns' })],
    [
      'Cloudflare WARP',
      (cfg) => ({
        tag: U.uniqTag('warp', (cfg.outbounds || []).map((x) => x.tag)),
        protocol: 'wireguard',
        settings: {
          secretKey: XG.t('填入 WARP 注册得到的私钥'),
          address: ['172.16.0.2/32', '2606:4700:110:8a36:df92:102a:9602:fa18/128'],
          peers: [{ endpoint: 'engage.cloudflareclient.com:2408', publicKey: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=', allowedIPs: ['0.0.0.0/0', '::/0'] }],
          reserved: [0, 0, 0],
          mtu: 1280,
        },
      }),
    ],
  ];

  T.rulePresets = [
    ['私有地址直连', () => ({ ip: ['geoip:private'], outboundTag: 'direct' })],
    ['私有地址阻断', () => ({ ip: ['geoip:private'], outboundTag: 'block' })],
    ['广告拦截', () => ({ domain: ['geosite:category-ads-all'], outboundTag: 'block' })],
    ['国内域名直连', () => ({ domain: ['geosite:cn'], outboundTag: 'direct' })],
    ['国内 IP 直连', () => ({ ip: ['geoip:cn'], outboundTag: 'direct' })],
    ['BT 阻断', () => ({ protocol: ['bittorrent'], outboundTag: 'block' })],
    ['阻断 QUIC', () => ({ network: 'udp', port: 443, outboundTag: 'block' })],
    ['OpenAI 走 WARP', () => ({ domain: ['geosite:openai'], outboundTag: 'warp' })],
    ['API 入站', () => ({ inboundTag: ['api'], outboundTag: 'api' })],
    ['兜底代理', () => ({ network: 'tcp,udp', outboundTag: 'proxy' })],
  ];

  // 由出站列表构建客户端完整配置
  T.clientFromOutbounds = function (outs) {
    outs = outs.map((o, i) => Object.assign(o, { tag: i === 0 ? 'proxy' : 'proxy-' + (i + 1) }));
    return T.clientBase(outs);
  };
})(window.XG);
