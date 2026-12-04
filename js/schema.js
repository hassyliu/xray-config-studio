/* 字段 schema：描述每个配置段可编辑的字段，由 form.js 渲染
 * 字段属性：
 *   k 路径  label 名称  type 类型  opts 选项  ph 占位  help 说明  def 默认值提示
 *   show(root,ctx) 条件显示  d:'new'|'classic' 仅在该输出风格下显示  rerender 变更后重绘
 *   gen [[按钮文字, fn(root,ctx)]] 生成器  wide 占满整行  num 选择值转数字
 * 内部数据统一使用“最新文档”风格；导出时由 dialect.js 转换为经典风格
 */
(function (XG) {
  'use strict';
  const U = XG.U, C = XG.C;
  const S = (XG.S = {});

  const F = (k, label, type, o) => Object.assign({ k, label, type: type || 'text' }, o || {});
  const G = (label, o) => Object.assign({ type: 'group', label }, o || {});
  const N = (html, o) => Object.assign({ type: 'note', html }, o || {});
  const isIn = (r, c) => c.dir === 'in';
  const isOut = (r, c) => c.dir === 'out';
  const SS = 'streamSettings.';
  const meth = (r) => U.get(r, SS + 'method') || 'raw';
  const sec = (r) => U.get(r, SS + 'security') || 'none';
  const and = (...fs) => (r, c) => fs.every((f) => f(r, c));
  const isM = (...ms) => (r) => ms.includes(meth(r));
  const isSec = (s) => (r) => sec(r) === s;
  const proto = (r) => r.protocol;
  S.meth = meth;
  S.sec = sec;

  /* ---------------- 常量 ---------------- */
  S.inProtocols = [
    ['vless', 'VLESS'],
    ['vmess', 'VMess'],
    ['trojan', 'Trojan'],
    ['shadowsocks', 'Shadowsocks'],
    ['hysteria', 'Hysteria2'],
    ['socks', 'SOCKS'],
    ['http', 'HTTP'],
    ['tunnel', 'Tunnel（原 dokodemo-door）'],
    ['wireguard', 'WireGuard'],
    ['tun', 'TUN'],
    ['masque', 'MASQUE'],
  ];
  S.outProtocols = [
    ['vless', 'VLESS'],
    ['vmess', 'VMess'],
    ['trojan', 'Trojan'],
    ['shadowsocks', 'Shadowsocks'],
    ['hysteria', 'Hysteria2'],
    ['socks', 'SOCKS'],
    ['http', 'HTTP'],
    ['wireguard', 'WireGuard'],
    ['freedom', 'Freedom（直连）'],
    ['blackhole', 'Blackhole（阻断）'],
    ['dns', 'DNS'],
    ['loopback', 'Loopback'],
    ['masque', 'MASQUE'],
  ];
  S.methods = [
    ['raw', 'RAW（原 TCP）'],
    ['xhttp', 'XHTTP'],
    ['mkcp', 'mKCP'],
    ['grpc', 'gRPC'],
    ['websocket', 'WebSocket'],
    ['httpupgrade', 'HTTPUpgrade'],
    ['hysteria', 'Hysteria'],
    ['xdrive', 'XDrive'],
    ['masque', 'MASQUE'],
  ];
  S.ssMethods = [
    '2022-blake3-aes-128-gcm',
    '2022-blake3-aes-256-gcm',
    '2022-blake3-chacha20-poly1305',
    'aes-128-gcm',
    'aes-256-gcm',
    'chacha20-poly1305',
    'xchacha20-poly1305',
    'none',
  ];
  S.fingerprints = ['chrome', 'firefox', 'safari', 'ios', 'android', 'edge', '360', 'qq', 'random', 'randomized', 'unsafe'];
  S.domainStrategies = ['AsIs', 'UseIP', 'UseIPv4', 'UseIPv6', 'UseIPv4v6', 'UseIPv6v4', 'ForceIP', 'ForceIPv4', 'ForceIPv6', 'ForceIPv4v6', 'ForceIPv6v4'];
  S.realityTargets = [
    'www.microsoft.com:443',
    'www.apple.com:443',
    'www.amazon.com:443',
    'addons.mozilla.org:443',
    'www.nvidia.com:443',
    'www.tesla.com:443',
    'dl.google.com:443',
    'www.cloudflare.com:443',
  ];
  S.geosite = [
    'geosite:cn',
    'geosite:geolocation-!cn',
    'geosite:category-ads-all',
    'geosite:private',
    'geosite:google',
    'geosite:youtube',
    'geosite:telegram',
    'geosite:openai',
    'geosite:netflix',
    'geosite:apple',
    'geosite:microsoft',
  ];
  S.geoip = ['geoip:private', 'geoip:cn', 'geoip:telegram', 'geoip:google', 'geoip:netflix'];

  const outTags = (c) => (c.cfg.outbounds || []).map((o) => o.tag).filter(Boolean);
  const inTags = (c) => (c.cfg.inbounds || []).map((o) => o.tag).filter(Boolean);
  const balTags = (c) => ((c.cfg.routing && c.cfg.routing.balancers) || []).map((b) => b.tag).filter(Boolean);
  const emails = (c) => {
    const r = [];
    (c.cfg.inbounds || []).forEach((ib) => ((ib.settings && ib.settings.users) || []).forEach((u) => u.email && r.push(u.email)));
    return r;
  };
  S.outTags = outTags;
  S.inTags = inTags;

  const levelF = F('level', '用户等级 level', 'number', { ph: '0' });
  const emailF = F('email', '邮箱 / 标识 email', 'text', { ph: 'user@example', help: '用于流量统计与路由 user 匹配' });
  const nextEmail = (arr) => 'user' + ((arr || []).length + 1);

  /* ---------------- 入站：通用 ---------------- */
  S.inboundBase = [
    G('基础'),
    F('tag', '标签 tag', 'text', { ph: 'vless-in', help: '路由规则中 inboundTag 引用此值' }),
    F('protocol', '协议 protocol', 'select', { opts: S.inProtocols, req: 1, rerender: 1, onSet: (r, v, c) => c.resetProtocol && c.resetProtocol(r, v) }),
    F('listen', '监听地址 listen', 'text', { ph: '0.0.0.0', help: '"::" 同时监听 IPv4/IPv6；也可填 Unix Socket 路径' }),
    F('port', '端口 port', 'port', { ph: '443', help: '单端口、"1000-2000"、"80,443" 或 "env:PORT"' }),
  ];

  const fallbacks = F('settings.fallbacks', '回落 fallbacks', 'objlist', {
    help: '仅 RAW + TLS/无加密 时生效；按 SNI / ALPN / Path 匹配后转发到 dest',
    item: () => ({ dest: 80 }),
    title: (f) => [f.name && 'SNI ' + f.name, f.alpn && 'ALPN ' + f.alpn, f.path && 'Path ' + f.path].filter(Boolean).join(', ') + ' → ' + (f.dest ?? ''),
    fields: [
      F('name', 'SNI name', 'text', { ph: '留空匹配任意' }),
      F('alpn', 'ALPN', 'combo', { opts: ['h2', 'http/1.1'] }),
      F('path', '路径 path', 'text', { ph: '/ws' }),
      F('dest', '目标 dest', 'port', { ph: '80 / 127.0.0.1:8080 / /dev/shm/x.sock' }),
      F('xver', 'PROXY 协议 xver', 'select', { opts: [['1', 'v1'], ['2', 'v2']], num: 1, def: '0' }),
    ],
  });

  const vlessFlowIn = [['', '无'], ['xtls-rprx-vision', 'xtls-rprx-vision']];
  const vlessFlowOut = [['', '无'], ['xtls-rprx-vision', 'xtls-rprx-vision'], ['xtls-rprx-vision-udp443', 'xtls-rprx-vision-udp443']];

  S.inSettings = {
    vless: [
      G('VLESS 设置'),
      F('settings.users', '用户 users', 'objlist', {
        item: (r) => {
          const arr = U.get(r, 'settings.users') || [];
          const u = { id: C.uuid(), email: nextEmail(arr) };
          if (arr[0] && arr[0].flow) u.flow = arr[0].flow;
          return u;
        },
        title: (u) => u.email || u.id || '',
        fields: [
          F('id', 'UUID id', 'text', { gen: [['UUID', () => C.uuid()]], wide: 1, mono: 1 }),
          F('flow', '流控 flow', 'select', { opts: vlessFlowIn, help: 'Vision 需 RAW/XHTTP + TLS/REALITY' }),
          emailF,
          levelF,
          F('reverse.tag', '反向代理 reverse.tag', 'text', { ph: '可选', help: '为该用户开启 VLESS 反向代理，填出站 tag' }),
        ],
      }),
      F('settings.decryption', '解密 decryption', 'text', {
        wide: 1,
        mono: 1,
        ph: 'none',
        def: 'none',
        help: 'VLESS Encryption；"none" 为关闭。X25519 变体可在此一键生成，ML-KEM 变体请用 xray vlessenc',
        gen: [
          ['none', () => 'none'],
          ['生成 native', () => C.vlessEnc('native').decryption],
          ['生成 xorpub', () => C.vlessEnc('xorpub').decryption],
          ['生成 random', () => C.vlessEnc('random').decryption],
        ],
      }),
      F('_encClient', '客户端 encryption（自动推导）', 'computed', {
        show: (r) => (U.get(r, 'settings.decryption') || 'none') !== 'none',
        compute: (r) => C.vlessEncClient(U.get(r, 'settings.decryption')) || XG.t('无法推导（ML-KEM 变体请用 xray vlessenc 输出）'),
      }),
      fallbacks,
    ],
    vmess: [
      G('VMess 设置'),
      F('settings.users', '用户 users', 'objlist', {
        item: (r) => ({ id: C.uuid(), email: nextEmail(U.get(r, 'settings.users')) }),
        title: (u) => u.email || u.id || '',
        fields: [F('id', 'UUID id', 'text', { gen: [['UUID', () => C.uuid()]], wide: 1, mono: 1 }), emailF, levelF],
      }),
    ],
    trojan: [
      G('Trojan 设置'),
      F('settings.users', '用户 users', 'objlist', {
        item: (r) => ({ password: C.password(16), email: nextEmail(U.get(r, 'settings.users')) }),
        title: (u) => u.email || '',
        fields: [F('password', '密码 password', 'text', { gen: [['随机', () => C.password(16)]], wide: 1, mono: 1 }), emailF, levelF],
      }),
      fallbacks,
    ],
    shadowsocks: [
      G('Shadowsocks 设置'),
      F('settings.method', '加密方式 method', 'select', { opts: S.ssMethods, rerender: 1 }),
      F('settings.password', '密码 / 服务端密钥 password', 'text', {
        wide: 1,
        mono: 1,
        gen: [['生成', (r) => C.ssKey(U.get(r, 'settings.method'))]],
        help: 'SS2022 需 base64 密钥：aes-128 为 16 字节，其余 32 字节',
      }),
      F('settings.network', '网络 network', 'select', { opts: ['tcp', 'udp', 'tcp,udp'], def: 'tcp' }),
      F('settings.level', '用户等级 level', 'number'),
      F('settings.email', '邮箱 email', 'text'),
      F('settings.users', '多用户 users', 'objlist', {
        help: 'SS2022 多用户：每个用户独立密钥，客户端密码为 "服务端密钥:用户密钥"',
        item: (r) => ({ password: C.ssKey(U.get(r, 'settings.method')), email: nextEmail(U.get(r, 'settings.users')) }),
        title: (u) => u.email || '',
        fields: [
          F('password', '密码 password', 'text', { wide: 1, mono: 1, gen: [['生成', (u, c) => C.ssKey(U.get(c.parent, 'settings.method'))]] }),
          F('method', '加密方式（仅非 2022）', 'select', { opts: S.ssMethods.filter((m) => !/^2022/.test(m)), show: (u, c) => !/^2022/.test(U.get(c.parent, 'settings.method') || '') }),
          emailF,
          levelF,
        ],
      }),
    ],
    hysteria: [
      G('Hysteria2 设置', { help: '需配合 hysteria 传输 + TLS' }),
      F('settings.version', '版本 version', 'number', { def: '2', ph: '2' }),
      F('settings.users', '用户 users', 'objlist', {
        item: (r) => ({ auth: C.password(16), email: nextEmail(U.get(r, 'settings.users')) }),
        title: (u) => u.email || '',
        fields: [F('auth', '认证 auth', 'text', { gen: [['随机', () => C.password(16)]], wide: 1, mono: 1 }), emailF, levelF],
      }),
    ],
    socks: [
      G('SOCKS 设置'),
      F('settings.auth', '认证 auth', 'select', { opts: [['noauth', 'noauth（无认证）'], ['password', 'password']], rerender: 1, def: 'noauth' }),
      F('settings.users', '账号 users', 'objlist', {
        show: (r) => U.get(r, 'settings.auth') === 'password',
        item: () => ({ user: 'user', pass: C.password(12) }),
        title: (u) => u.user || '',
        fields: [F('user', '用户名 user'), F('pass', '密码 pass', 'text', { gen: [['随机', () => C.password(12)]] })],
      }),
      F('settings.udp', '启用 UDP', 'bool'),
      F('settings.ip', 'UDP 回复地址 ip', 'text', { ph: '127.0.0.1', show: (r) => U.get(r, 'settings.udp') }),
      F('settings.userLevel', '用户等级 userLevel', 'number'),
    ],
    http: [
      G('HTTP 设置'),
      F('settings.users', '账号 users', 'objlist', {
        item: () => ({ user: 'user', pass: C.password(12) }),
        title: (u) => u.user || '',
        fields: [F('user', '用户名 user'), F('pass', '密码 pass', 'text', { gen: [['随机', () => C.password(12)]] })],
      }),
      F('settings.allowTransparent', '允许透明代理 allowTransparent', 'bool'),
      F('settings.userLevel', '用户等级 userLevel', 'number'),
    ],
    tunnel: [
      G('Tunnel 设置', { help: '端口转发 / 透明代理（tproxy 需在 sockopt 设置）' }),
      F('settings.rewriteAddress', '目标地址 rewriteAddress', 'text', { ph: '1.1.1.1' }),
      F('settings.rewritePort', '目标端口 rewritePort', 'number', { ph: '53' }),
      F('settings.allowedNetwork', '网络 allowedNetwork', 'select', { opts: ['tcp', 'udp', 'tcp,udp'], def: 'tcp' }),
      F('settings.followRedirect', '透明代理 followRedirect', 'bool'),
      F('settings.portMap', '端口映射 portMap', 'kv', { ph: '5555: 1.1.1.1:7777\n5556: :8888', help: '每行 "本地端口: 目标"', d: 'new' }),
      F('settings.userLevel', '用户等级 userLevel', 'number'),
    ],
    wireguard: [
      G('WireGuard 设置'),
      F('settings.secretKey', '私钥 secretKey', 'text', { wide: 1, mono: 1, gen: [['生成', () => C.wgKeys().secretKey]], rerenderOnBlur: 1 }),
      F('_wgpub', '公钥（给客户端使用）', 'computed', { compute: (r) => C.wgPub(U.get(r, 'settings.secretKey') || '') || '—' }),
      F('settings.mtu', 'MTU', 'number', { ph: '1420' }),
      F('settings.peers', '对端 peers', 'objlist', {
        item: () => ({ publicKey: '', allowedIPs: ['10.0.0.2/32'] }),
        title: (p) => (p.allowedIPs || []).join(', '),
        fields: [
          F('publicKey', '对端公钥 publicKey', 'text', { wide: 1, mono: 1 }),
          F('preSharedKey', '预共享密钥 preSharedKey', 'text', { wide: 1, mono: 1, gen: [['生成', () => C.b64(C.rand(32))]] }),
          F('allowedIPs', '允许 IP allowedIPs', 'list', { ph: '10.0.0.2/32' }),
          F('keepAlive', '保活 keepAlive (秒)', 'number'),
          emailF,
          levelF,
        ],
      }),
    ],
    tun: [
      G('TUN 设置', { help: '需要管理员/root 权限；Android/iOS 使用环境变量 XRAY_TUN_FD' }),
      F('settings.name', '网卡名 name', 'text', { ph: 'xray0 / utun9' }),
      F('settings.mtu', 'MTU', 'number', { ph: '1500' }),
      F('settings.gateway', '网关 gateway', 'list', { ph: '172.19.0.1/30\nfdfe:dcba:9876::1/126' }),
      F('settings.dns', 'DNS（仅 Windows）', 'list', { ph: '172.19.0.2' }),
      F('settings.autoSystemRoutingTable', '自动路由表 autoSystemRoutingTable', 'list', { ph: '0.0.0.0/0\n::/0' }),
      F('settings.autoOutboundsInterface', '出站网卡 autoOutboundsInterface', 'combo', { opts: ['auto'], help: '避免回环，通常填 auto' }),
      F('settings.autoSystemDnsToGateway', 'DNS 指向网关（Linux/FreeBSD）', 'bool'),
      F('settings.autoSystemWfpBlockLeak', 'WFP 防泄漏（Windows）', 'list', { sugg: ['dns', 'windnsclient', 'tcp', 'udp', 'icmp', 'misconfigtun', 'all', 'allexceptlan'] }),
      F('settings.desc', '描述 desc（Windows）', 'text', { ph: 'Wintun' }),
      F('settings.guid', 'GUID（Windows）', 'text'),
      F('settings.userLevel', '用户等级 userLevel', 'number'),
    ],
    masque: [
      G('MASQUE 设置', { help: '需配合 masque 传输 + TLS' }),
      F('settings.users', '用户 users', 'objlist', {
        item: (r) => ({ email: nextEmail(U.get(r, 'settings.users')), pass: C.password(12) }),
        title: (u) => u.email || '',
        fields: [F('email', '邮箱 email（必填，不含 ":"）'), F('pass', '密码 pass', 'text', { gen: [['随机', () => C.password(12)]] }), levelF],
      }),
      F('settings.address', '分配地址段 address', 'list', { ph: '10.0.0.1/30\nfd00::1/126' }),
      F('settings.mtu', 'MTU', 'number', { ph: '1280' }),
    ],
  };

  /* ---------------- 出站：协议设置（扁平格式） ---------------- */
  const addr = [F('settings.address', '服务器地址 address', 'text', { ph: 'example.com' }), F('settings.port', '端口 port', 'number', { ph: '443' })];

  S.outBase = [
    G('基础'),
    F('tag', '标签 tag', 'text', { ph: 'proxy', help: '第一个出站为默认出站' }),
    F('protocol', '协议 protocol', 'select', { opts: S.outProtocols, req: 1, rerender: 1, onSet: (r, v, c) => c.resetProtocol && c.resetProtocol(r, v) }),
  ];

  S.outSettings = {
    vless: [
      G('VLESS 设置'),
      ...addr,
      F('settings.id', 'UUID id', 'text', { wide: 1, mono: 1, gen: [['UUID', () => C.uuid()]] }),
      F('settings.encryption', '加密 encryption', 'text', { wide: 1, mono: 1, ph: 'none', def: 'none', gen: [['none', () => 'none']] }),
      F('settings.flow', '流控 flow', 'select', { opts: vlessFlowOut }),
      F('settings.level', '用户等级 level', 'number'),
      F('settings.email', '邮箱 email', 'text'),
      F('settings.reverse.tag', '反向代理 reverse.tag', 'text', { ph: '可选' }),
      F('settings.multiplex.concurrency', '多路复用并发 multiplex.concurrency', 'number', { d: 'new', help: '0 为关闭' }),
    ],
    vmess: [
      G('VMess 设置'),
      ...addr,
      F('settings.id', 'UUID id', 'text', { wide: 1, mono: 1, gen: [['UUID', () => C.uuid()]] }),
      F('settings.security', '加密 security', 'select', { opts: ['auto', 'aes-128-gcm', 'chacha20-poly1305', 'none', 'zero'], def: 'auto' }),
      F('settings.level', '用户等级 level', 'number'),
      F('settings.experiments', '实验特性 experiments', 'text', { ph: 'AuthenticatedLength|NoTerminationSignal' }),
      F('settings.multiplex.concurrency', '多路复用并发 multiplex.concurrency', 'number', { d: 'new' }),
    ],
    trojan: [G('Trojan 设置'), ...addr, F('settings.password', '密码 password', 'text', { wide: 1, mono: 1 }), F('settings.email', '邮箱 email'), F('settings.level', '用户等级 level', 'number')],
    shadowsocks: [
      G('Shadowsocks 设置'),
      ...addr,
      F('settings.method', '加密方式 method', 'select', { opts: S.ssMethods }),
      F('settings.password', '密码 password', 'text', { wide: 1, mono: 1, help: 'SS2022 多用户格式：服务端密钥:用户密钥' }),
      F('settings.email', '邮箱 email'),
      F('settings.level', '用户等级 level', 'number'),
      F('settings.uot', 'UDP over TCP (uot)', 'bool', { d: 'classic' }),
      F('settings.UoTVersion', 'UoT 版本', 'select', { opts: ['1', '2'], num: 1, d: 'classic' }),
    ],
    socks: [G('SOCKS5 设置'), ...addr, F('settings.user', '用户名 user'), F('settings.pass', '密码 pass'), F('settings.level', '用户等级 level', 'number'), F('settings.email', '邮箱 email')],
    http: [
      G('HTTP 设置'),
      ...addr,
      F('settings.user', '用户名 user'),
      F('settings.pass', '密码 pass'),
      F('settings.level', '用户等级 level', 'number'),
      F('settings.headers', '附加请求头 headers', 'kv', { ph: 'User-Agent: xxx' }),
    ],
    hysteria: [
      G('Hysteria2 设置', { help: '认证密码在「传输」页 hysteriaSettings.auth 中设置' }),
      F('settings.version', '版本 version', 'number', { ph: '2' }),
      ...addr,
    ],
    wireguard: [
      G('WireGuard 设置'),
      F('settings.secretKey', '私钥 secretKey', 'text', { wide: 1, mono: 1, gen: [['生成', () => C.wgKeys().secretKey]] }),
      F('_wgpub', '本端公钥', 'computed', { compute: (r) => C.wgPub(U.get(r, 'settings.secretKey') || '') || '—' }),
      F('settings.address', '本端地址 address', 'list', { ph: '172.16.0.2/32\n2606:4700:110:8a36::2/128' }),
      F('settings.peers', '对端 peers', 'objlist', {
        item: () => ({ endpoint: '', publicKey: '', allowedIPs: ['0.0.0.0/0', '::/0'] }),
        title: (p) => p.endpoint || '',
        fields: [
          F('endpoint', '对端地址 endpoint', 'text', { ph: 'engage.cloudflareclient.com:2408' }),
          F('keepAlive', '保活 keepAlive (秒)', 'number'),
          F('publicKey', '对端公钥 publicKey', 'text', { wide: 1, mono: 1 }),
          F('preSharedKey', '预共享密钥 preSharedKey', 'text', { wide: 1, mono: 1 }),
          F('allowedIPs', '允许 IP allowedIPs', 'list', { ph: '0.0.0.0/0\n::/0' }),
        ],
      }),
      F('settings.mtu', 'MTU', 'number', { ph: '1420' }),
      F('settings.reserved', '保留字节 reserved', 'numlist', { ph: '0, 0, 0', help: 'WARP 客户端 ID 三字节' }),
      F('settings.noKernelTun', '禁用内核 TUN noKernelTun', 'bool'),
      F('settings.remoteDNS', '远端 DNS remoteDNS', 'list', { d: 'new', ph: '1.1.1.1' }),
      F('settings.domainStrategy', '域名策略 domainStrategy', 'select', { d: 'classic', opts: ['ForceIP', 'ForceIPv4', 'ForceIPv6', 'ForceIPv4v6', 'ForceIPv6v4'] }),
      F('settings.workers', '线程数 workers', 'number', { d: 'classic' }),
    ],
    freedom: [
      G('Freedom 设置'),
      F('settings.domainStrategy', '域名策略 domainStrategy', 'select', { d: 'classic', opts: S.domainStrategies, def: 'AsIs' }),
      N('最新文档中 Freedom 的域名策略已移至「Sockopt」页的 sockopt.domainStrategy。', { d: 'new' }),
      F('settings.redirect', '重定向 redirect', 'text', { ph: '127.0.0.1:3366 / :443' }),
      F('settings.userLevel', '用户等级 userLevel', 'number'),
      F('settings.proxyProtocol', 'PROXY 协议 proxyProtocol', 'select', { opts: [['1', 'v1'], ['2', 'v2']], num: 1, def: '0' }),
      G('分片 / 噪声（经典）', { d: 'classic' }),
      F('settings.fragment.packets', '分片 packets', 'combo', { d: 'classic', opts: ['tlshello', '1-3'] }),
      F('settings.fragment.length', '分片长度 length', 'text', { d: 'classic', ph: '100-200' }),
      F('settings.fragment.interval', '分片间隔 interval (ms)', 'text', { d: 'classic', ph: '10-20' }),
      F('settings.noises', 'UDP 噪声 noises', 'json', { d: 'classic', ph: '[{"type":"rand","packet":"10-20","delay":"10-16"}]' }),
      N('最新文档中分片 / 噪声改由 streamSettings.finalmask 提供（见「Sockopt / FinalMask」页）。', { d: 'new' }),
      F('settings.finalRules', '最终规则 finalRules', 'objlist', {
        d: 'new',
        item: () => ({ action: 'block', ip: ['geoip:private'] }),
        title: (x) => (x.action || '') + ' ' + [x.network, x.port, (x.ip || []).join(',')].filter(Boolean).join(' '),
        fields: [
          F('action', '动作 action', 'select', { opts: ['allow', 'block'], req: 1 }),
          F('network', '网络 network', 'select', { opts: ['tcp', 'udp', 'tcp,udp'] }),
          F('port', '端口 port', 'port'),
          F('blockDelay', '阻断延迟 blockDelay', 'text', { ph: '30-90' }),
          F('ip', 'IP', 'list', { sugg: S.geoip }),
        ],
      }),
    ],
    blackhole: [G('Blackhole 设置'), F('settings.response.type', '响应类型 response.type', 'select', { opts: [['none', 'none（直接关闭）'], ['http', 'http（返回 403）']], def: 'none' })],
    dns: [
      G('DNS 出站设置'),
      F('settings.rewriteNetwork', '改写网络 rewriteNetwork', 'select', { opts: ['tcp', 'udp'] }),
      F('settings.rewriteAddress', '改写地址 rewriteAddress', 'text', { ph: '1.1.1.1' }),
      F('settings.rewritePort', '改写端口 rewritePort', 'number', { ph: '53' }),
      F('settings.userLevel', '用户等级 userLevel', 'number'),
      F('settings.nonIPQuery', '非 A/AAAA 查询 nonIPQuery', 'select', { d: 'classic', opts: ['drop', 'skip', 'reject'] }),
      F('settings.blockTypes', '阻断类型 blockTypes', 'numlist', { d: 'classic', ph: '65, 28' }),
      F('settings.rules', '查询规则 rules', 'objlist', {
        d: 'new',
        item: () => ({ action: 'hijack' }),
        title: (x) => (x.action || '') + ' ' + (x.qType ?? '') + ' ' + (x.domain || []).join(','),
        fields: [
          F('action', '动作 action', 'select', { opts: ['direct', 'hijack', 'drop', 'return'], req: 1 }),
          F('qType', '查询类型 qType', 'port', { ph: '1 / 28 / "1-65535"' }),
          F('rCode', '返回码 rCode', 'number', { ph: '0' }),
          F('domain', '域名 domain', 'list'),
        ],
      }),
    ],
    loopback: [G('Loopback 设置'), F('settings.inboundTag', '重新进入的入站 inboundTag', 'combo', { opts: inTags }), F('settings.sniffing', '嗅探 sniffing', 'json', { d: 'new' })],
    masque: [G('MASQUE 设置'), ...addr, F('settings.remoteDNS', '远端 DNS remoteDNS', 'list')],
  };

  S.outAdvanced = [
    G('出站高级'),
    F('sendThrough', '出口地址 sendThrough', 'text', { ph: '0.0.0.0 / origin / srcip' }),
    F('targetStrategy', '目标策略 targetStrategy', 'select', { d: 'new', opts: S.domainStrategies, def: 'AsIs' }),
    F('proxySettings.tag', '前置代理 proxySettings.tag', 'combo', { d: 'classic', opts: outTags, help: '推荐改用 sockopt.dialerProxy' }),
    F('proxySettings.transportLayer', 'transportLayer', 'bool', { d: 'classic' }),
    G('Mux 多路复用（经典）', { d: 'classic' }),
    F('mux.enabled', '启用 Mux', 'bool', { d: 'classic', rerender: 1 }),
    F('mux.concurrency', 'TCP 并发 concurrency', 'number', { d: 'classic', ph: '8', show: (r) => U.get(r, 'mux.enabled') }),
    F('mux.xudpConcurrency', 'XUDP 并发 xudpConcurrency', 'number', { d: 'classic', ph: '16', show: (r) => U.get(r, 'mux.enabled') }),
    F('mux.xudpProxyUDP443', 'UDP 443 处理 xudpProxyUDP443', 'select', { d: 'classic', opts: ['reject', 'allow', 'skip'], show: (r) => U.get(r, 'mux.enabled') }),
  ];

  /* ---------------- 传输 streamSettings ---------------- */
  const X = SS + 'xhttpSettings.';
  const K = SS + 'kcpSettings.';
  const GR = SS + 'grpcSettings.';
  const WS = SS + 'wsSettings.';
  const HU = SS + 'httpupgradeSettings.';
  const HY = SS + 'hysteriaSettings.';
  const RAW = SS + 'rawSettings.';
  S.stream = [
    G('传输方式'),
    F(SS + 'method', '传输 method', 'select', { opts: S.methods, def: 'raw', rerender: 1, help: '经典风格导出为 network（tcp / kcp / ws ...）' }),
    // RAW
    F(RAW + 'acceptProxyProtocol', '接受 PROXY 协议', 'bool', { show: and(isM('raw'), isIn) }),
    F(RAW + 'header.type', 'HTTP 伪装 header.type', 'select', { show: isM('raw'), opts: [['none', 'none'], ['http', 'http']], rerender: 1 }),
    F(RAW + 'header.request', '伪装请求 header.request', 'json', {
      show: (r) => meth(r) === 'raw' && U.get(r, RAW + 'header.type') === 'http',
      ph: '{"path":["/"],"headers":{"Host":["www.example.com"]}}',
    }),
    F(RAW + 'header.response', '伪装响应 header.response', 'json', {
      show: (r, c) => meth(r) === 'raw' && U.get(r, RAW + 'header.type') === 'http' && isIn(r, c),
      ph: '{"version":"1.1","status":"200","reason":"OK"}',
    }),
    // XHTTP
    G('XHTTP', { show: isM('xhttp') }),
    F(X + 'host', '主机 host', 'text', { show: isM('xhttp'), ph: '留空则用 SNI / 地址' }),
    F(X + 'path', '路径 path', 'text', { show: isM('xhttp'), ph: '/', gen: [['随机', () => C.randPath()]] }),
    F(X + 'mode', '模式 mode', 'select', { show: isM('xhttp'), opts: ['auto', 'packet-up', 'stream-up', 'stream-one'], def: 'auto' }),
    F(X + 'xPaddingBytes', '填充 xPaddingBytes', 'text', { show: isM('xhttp'), ph: '100-1000' }),
    F(X + 'noSSEHeader', '不发送 SSE 头 noSSEHeader', 'bool', { show: and(isM('xhttp'), isIn) }),
    F(X + 'noGRPCHeader', '不发送 gRPC 头 noGRPCHeader', 'bool', { show: and(isM('xhttp'), isOut) }),
    F(X + 'scMaxEachPostBytes', 'scMaxEachPostBytes', 'port', { show: isM('xhttp'), ph: '1000000' }),
    F(X + 'scMinPostsIntervalMs', 'scMinPostsIntervalMs', 'port', { show: and(isM('xhttp'), isOut), ph: '30' }),
    F(X + 'scMaxBufferedPosts', 'scMaxBufferedPosts', 'number', { show: and(isM('xhttp'), isIn), ph: '30' }),
    F(X + 'scStreamUpServerSecs', 'scStreamUpServerSecs', 'port', { show: and(isM('xhttp'), isIn), ph: '20-80' }),
    F(X + 'headers', '请求头 headers', 'kv', { show: and(isM('xhttp'), isOut) }),
    G('XMUX（客户端）', { show: and(isM('xhttp'), isOut) }),
    F(X + 'xmux.maxConcurrency', 'maxConcurrency', 'port', { show: and(isM('xhttp'), isOut), ph: '16-32' }),
    F(X + 'xmux.maxConnections', 'maxConnections', 'port', { show: and(isM('xhttp'), isOut), ph: '0' }),
    F(X + 'xmux.cMaxReuseTimes', 'cMaxReuseTimes', 'port', { show: and(isM('xhttp'), isOut), ph: '0' }),
    F(X + 'xmux.hMaxRequestTimes', 'hMaxRequestTimes', 'port', { show: and(isM('xhttp'), isOut), ph: '600-900' }),
    F(X + 'xmux.hMaxReusableSecs', 'hMaxReusableSecs', 'port', { show: and(isM('xhttp'), isOut), ph: '1800-3000' }),
    F(X + 'xmux.hKeepAlivePeriod', 'hKeepAlivePeriod', 'number', { show: and(isM('xhttp'), isOut), ph: '0' }),
    F(X + 'downloadSettings', '下行分离 downloadSettings', 'json', {
      show: and(isM('xhttp'), isOut),
      ph: '{"address":"cdn.example.com","port":443,"network":"xhttp","security":"tls","tlsSettings":{},"xhttpSettings":{"path":"/same"}}',
    }),
    F(X + 'extra', '额外参数 extra', 'json', { show: isM('xhttp'), help: '设置 extra 后，仅 host/path/mode/extra 生效（常用于分享链接）' }),
    // mKCP
    G('mKCP', { show: isM('mkcp') }),
    F(K + 'mtu', 'MTU', 'number', { show: isM('mkcp'), ph: '1350' }),
    F(K + 'tti', 'TTI (ms)', 'number', { show: isM('mkcp'), ph: '50' }),
    F(K + 'uplinkCapacity', '上行 MB/s', 'number', { show: isM('mkcp'), ph: '5' }),
    F(K + 'downlinkCapacity', '下行 MB/s', 'number', { show: isM('mkcp'), ph: '20' }),
    F(K + 'cwndMultiplier', 'cwndMultiplier', 'number', { show: isM('mkcp'), d: 'new', ph: '1' }),
    F(K + 'maxSendingWindow', 'maxSendingWindow', 'number', { show: isM('mkcp'), d: 'new', ph: '2097152' }),
    F(K + 'congestion', '拥塞控制 congestion', 'bool', { show: isM('mkcp'), d: 'classic' }),
    F(K + 'readBufferSize', 'readBufferSize (MB)', 'number', { show: isM('mkcp'), d: 'classic' }),
    F(K + 'writeBufferSize', 'writeBufferSize (MB)', 'number', { show: isM('mkcp'), d: 'classic' }),
    F(K + 'header.type', '伪装 header.type', 'select', { show: isM('mkcp'), d: 'classic', opts: ['none', 'srtp', 'utp', 'wechat-video', 'dtls', 'wireguard', 'dns'] }),
    F(K + 'header.domain', '伪装域名 header.domain', 'text', { show: (r) => meth(r) === 'mkcp' && U.get(r, K + 'header.type') === 'dns', d: 'classic' }),
    F(K + 'seed', '混淆密码 seed', 'text', { show: isM('mkcp'), d: 'classic' }),
    N('最新文档中 mKCP 的 header / seed 已移除，请使用 FinalMask（mkcp-legacy 类型）。', { show: isM('mkcp'), d: 'new' }),
    // gRPC
    G('gRPC', { show: isM('grpc') }),
    F(GR + 'serviceName', '服务名 serviceName', 'text', { show: isM('grpc'), ph: 'grpc', help: '以 "/" 开头可自定义完整路径' }),
    F(GR + 'authority', 'authority', 'text', { show: isM('grpc') }),
    F(GR + 'multiMode', 'multiMode', 'bool', { show: isM('grpc') }),
    F(GR + 'user_agent', 'User-Agent', 'text', { show: and(isM('grpc'), isOut) }),
    F(GR + 'idle_timeout', '健康检查间隔 idle_timeout', 'number', { show: isM('grpc'), ph: '60' }),
    F(GR + 'health_check_timeout', '健康检查超时', 'number', { show: isM('grpc'), ph: '20' }),
    F(GR + 'permit_without_stream', 'permit_without_stream', 'bool', { show: isM('grpc') }),
    F(GR + 'initial_windows_size', 'initial_windows_size', 'number', { show: isM('grpc'), ph: '0' }),
    // WebSocket
    G('WebSocket', { show: isM('websocket') }),
    F(WS + 'path', '路径 path', 'text', { show: isM('websocket'), ph: '/ws?ed=2560', gen: [['随机', () => C.randPath()]] }),
    F(WS + 'host', '主机 host', 'text', { show: isM('websocket') }),
    F(WS + 'acceptProxyProtocol', '接受 PROXY 协议', 'bool', { show: and(isM('websocket'), isIn) }),
    F(WS + 'heartbeatPeriod', '心跳 heartbeatPeriod (秒)', 'number', { show: isM('websocket') }),
    F(WS + 'headers', '请求头 headers', 'kv', { show: and(isM('websocket'), isOut) }),
    // HTTPUpgrade
    G('HTTPUpgrade', { show: isM('httpupgrade') }),
    F(HU + 'path', '路径 path', 'text', { show: isM('httpupgrade'), ph: '/', gen: [['随机', () => C.randPath()]] }),
    F(HU + 'host', '主机 host', 'text', { show: isM('httpupgrade') }),
    F(HU + 'acceptProxyProtocol', '接受 PROXY 协议', 'bool', { show: and(isM('httpupgrade'), isIn) }),
    F(HU + 'headers', '请求头 headers', 'kv', { show: and(isM('httpupgrade'), isOut) }),
    // Hysteria
    G('Hysteria', { show: isM('hysteria') }),
    F(HY + 'version', '版本 version', 'number', { show: isM('hysteria'), ph: '2' }),
    F(HY + 'auth', '认证 auth', 'text', { show: and(isM('hysteria'), isOut), mono: 1, gen: [['随机', () => C.password(16)]] }),
    F(HY + 'udpIdleTimeout', 'UDP 空闲超时 (秒)', 'number', { show: isM('hysteria'), ph: '60' }),
    F(HY + 'masquerade.type', '伪装 masquerade.type', 'select', { show: and(isM('hysteria'), isIn), opts: ['file', 'proxy', 'string'], rerender: 1 }),
    F(HY + 'masquerade.dir', '目录 dir', 'text', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'file' }),
    F(HY + 'masquerade.url', '反代 url', 'text', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'proxy', ph: 'https://www.bing.com' }),
    F(HY + 'masquerade.rewriteHost', 'rewriteHost', 'bool', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'proxy' }),
    F(HY + 'masquerade.insecure', 'insecure', 'bool', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'proxy' }),
    F(HY + 'masquerade.content', '内容 content', 'text', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'string' }),
    F(HY + 'masquerade.statusCode', '状态码 statusCode', 'number', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'string' }),
    F(HY + 'masquerade.headers', '响应头 headers', 'kv', { show: (r, c) => isIn(r, c) && meth(r) === 'hysteria' && U.get(r, HY + 'masquerade.type') === 'string' }),
    // XDrive / MASQUE
    F(SS + 'xdriveSettings', 'xdriveSettings', 'json', { show: isM('xdrive') }),
    F(SS + 'masqueSettings', 'masqueSettings', 'json', { show: isM('masque'), ph: '{"user":"user1","pass":"..."}' }),
  ];

  /* ---------------- 安全层 TLS / REALITY ---------------- */
  const T = SS + 'tlsSettings.';
  const R = SS + 'realitySettings.';
  const tls = isSec('tls');
  const rea = isSec('reality');
  S.security = [
    G('安全层'),
    F(SS + 'security', '安全 security', 'select', { opts: [['none', 'none'], ['tls', 'TLS'], ['reality', 'REALITY']], def: 'none', rerender: 1 }),
    N('REALITY 仅支持 RAW / XHTTP / gRPC 传输。', { show: (r) => sec(r) === 'reality' && !['raw', 'xhttp', 'grpc'].includes(meth(r)), level: 'warn' }),
    // TLS 服务端
    G('TLS', { show: tls }),
    F(T + 'serverName', 'SNI serverName', 'text', { show: tls, ph: 'example.com' }),
    F(T + 'alpn', 'ALPN', 'checks', { show: tls, opts: ['h3', 'h2', 'http/1.1'] }),
    F(T + 'fingerprint', 'uTLS 指纹 fingerprint', 'combo', { show: and(tls, isOut), opts: S.fingerprints, ph: 'chrome' }),
    F(T + 'minVersion', '最低版本 minVersion', 'select', { show: tls, opts: ['1.0', '1.1', '1.2', '1.3'] }),
    F(T + 'maxVersion', '最高版本 maxVersion', 'select', { show: tls, opts: ['1.0', '1.1', '1.2', '1.3'] }),
    F(T + 'rejectUnknownSni', '拒绝未知 SNI', 'bool', { show: and(tls, isIn) }),
    F(T + 'pinnedPeerCertSha256', '证书指纹固定 pinnedPeerCertSha256', 'text', { show: and(tls, isOut), wide: 1, mono: 1, help: '十六进制 SHA-256，多个用逗号分隔（替代 allowInsecure）' }),
    F(T + 'verifyPeerCertByName', '按名称校验证书 verifyPeerCertByName', 'text', { show: and(tls, isOut) }),
    F(T + 'allowInsecure', '允许不安全证书 allowInsecure（已弃用）', 'bool', { show: and(tls, isOut) }),
    F(T + 'disableSystemRoot', '禁用系统根证书', 'bool', { show: tls }),
    F(T + 'useSystemCA', '使用系统 CA', 'bool', { show: tls }),
    F(T + 'enableSessionResumption', '会话恢复', 'bool', { show: tls }),
    F(T + 'curvePreferences', '曲线偏好 curvePreferences', 'checks', { show: tls, opts: ['X25519MLKEM768', 'X25519', 'CurveP256', 'CurveP384', 'CurveP521'] }),
    F(T + 'echConfigList', 'ECH 配置 echConfigList', 'text', { show: and(tls, isOut), wide: 1, mono: 1, ph: 'base64 或 DoH URL' }),
    F(T + 'echServerKeys', 'ECH 服务端密钥 echServerKeys', 'text', { show: and(tls, isIn), wide: 1, mono: 1, help: '由 xray tls ech 生成' }),
    F(T + 'cipherSuites', '加密套件 cipherSuites', 'text', { show: tls, wide: 1, help: '冒号分隔，非必要不设置' }),
    F(T + 'masterKeyLog', '密钥日志 masterKeyLog', 'text', { show: tls, ph: '调试用文件路径' }),
    F(T + 'certificates', '证书 certificates', 'objlist', {
      show: tls,
      item: () => ({ certificateFile: '/etc/ssl/xray/fullchain.pem', keyFile: '/etc/ssl/xray/privkey.pem' }),
      title: (x) => x.certificateFile || (x.certificate ? '内联证书' : ''),
      fields: [
        F('certificateFile', '证书文件 certificateFile', 'text', { wide: 1, ph: '/etc/ssl/xray/fullchain.pem' }),
        F('keyFile', '私钥文件 keyFile', 'text', { wide: 1, ph: '/etc/ssl/xray/privkey.pem' }),
        F('certificate', '内联证书 certificate', 'list', { ph: '-----BEGIN CERTIFICATE-----\n...' }),
        F('key', '内联私钥 key', 'list', { ph: '-----BEGIN PRIVATE KEY-----\n...' }),
        F('usage', '用途 usage', 'select', { opts: ['encipherment', 'verify', 'issue'], def: 'encipherment' }),
        F('ocspStapling', 'OCSP 装订间隔 (秒)', 'number'),
        F('oneTimeLoading', '仅加载一次 oneTimeLoading', 'bool'),
        F('buildChain', '构建证书链 buildChain', 'bool'),
      ],
    }),
    // REALITY 服务端
    G('REALITY（服务端）', { show: and(rea, isIn) }),
    F(R + 'target', '目标网站 target', 'combo', { show: and(rea, isIn), opts: S.realityTargets, ph: 'www.microsoft.com:443', help: '需支持 TLS1.3 + H2，经典风格导出为 dest' }),
    F(R + 'xver', 'PROXY 协议 xver', 'select', { show: and(rea, isIn), opts: [['1', 'v1'], ['2', 'v2']], num: 1, def: '0' }),
    F(R + 'serverNames', '可用 SNI serverNames', 'list', { show: and(rea, isIn), ph: 'www.microsoft.com' }),
    F(R + 'privateKey', '私钥 privateKey', 'text', {
      show: and(rea, isIn),
      wide: 1,
      mono: 1,
      gen: [['生成密钥对', () => C.xrayKeys().privateKey]],
    }),
    F('_realityPub', '公钥 password（填入客户端）', 'computed', { show: and(rea, isIn), compute: (r) => C.xrayPub(U.get(r, R + 'privateKey') || '') || '—' }),
    F(R + 'shortIds', '短 ID shortIds', 'list', { show: and(rea, isIn), ph: '0123456789abcdef', gen: [['生成', () => C.shortIds()]], help: '十六进制、偶数长度、最长 16 位；可含空字符串' }),
    F(R + 'show', '调试输出 show', 'bool', { show: and(rea, isIn) }),
    F(R + 'minClientVer', '最低客户端版本', 'text', { show: and(rea, isIn), ph: '25.1.1' }),
    F(R + 'maxClientVer', '最高客户端版本', 'text', { show: and(rea, isIn) }),
    F(R + 'maxTimeDiff', '最大时间差 (ms)', 'number', { show: and(rea, isIn) }),
    F(R + 'mldsa65Seed', 'ML-DSA-65 种子 mldsa65Seed', 'text', {
      show: and(rea, isIn),
      wide: 1,
      mono: 1,
      gen: [['生成种子', () => C.mldsaSeed()]],
      help: '后量子签名（可选）；客户端 mldsa65Verify 需用 xray mldsa65 -i <seed> 计算',
    }),
    F(R + 'limitFallbackUpload', '回落上行限速 limitFallbackUpload', 'json', { show: and(rea, isIn), ph: '{"afterBytes":0,"bytesPerSec":0,"burstBytesPerSec":0}' }),
    F(R + 'limitFallbackDownload', '回落下行限速 limitFallbackDownload', 'json', { show: and(rea, isIn), ph: '{"afterBytes":0,"bytesPerSec":0,"burstBytesPerSec":0}' }),
    // REALITY 客户端
    G('REALITY（客户端）', { show: and(rea, isOut) }),
    F(R + 'serverName', 'SNI serverName', 'text', { show: and(rea, isOut), ph: 'www.microsoft.com' }),
    F(R + 'fingerprint', '指纹 fingerprint', 'combo', { show: and(rea, isOut), opts: S.fingerprints, ph: 'chrome' }),
    F(R + 'password', '公钥 password', 'text', { show: and(rea, isOut), wide: 1, mono: 1, help: '服务端私钥对应的公钥（经典风格导出为 publicKey）' }),
    F(R + 'shortId', '短 ID shortId', 'text', { show: and(rea, isOut), mono: 1 }),
    F(R + 'spiderX', '爬虫路径 spiderX', 'text', { show: and(rea, isOut), ph: '/' }),
    F(R + 'mldsa65Verify', 'ML-DSA-65 公钥 mldsa65Verify', 'text', { show: and(rea, isOut), wide: 1, mono: 1 }),
  ];

  /* ---------------- Sockopt / FinalMask ---------------- */
  const SO = SS + 'sockopt.';
  S.sockopt = [
    G('Sockopt'),
    F(SO + 'domainStrategy', '域名策略 domainStrategy', 'select', { opts: S.domainStrategies, def: 'AsIs' }),
    F(SO + 'dialerProxy', '前置代理 dialerProxy', 'combo', { opts: outTags, help: '链式代理：经由该出站拨号', show: isOut }),
    F(SO + 'tproxy', '透明代理 tproxy', 'select', { opts: ['off', 'redirect', 'tproxy'] }),
    F(SO + 'mark', 'SO_MARK mark', 'number', { help: '仅 Linux' }),
    F(SO + 'tcpFastOpen', 'TCP Fast Open', 'tri'),
    F(SO + 'tcpcongestion', '拥塞算法 tcpcongestion', 'combo', { opts: ['bbr', 'cubic', 'reno'] }),
    F(SO + 'acceptProxyProtocol', '接受 PROXY 协议', 'bool', { show: isIn }),
    F(SO + 'trustedXForwardedFor', '信任的 X-Forwarded-For 头', 'list', { show: isIn, ph: 'CF-Connecting-IP' }),
    F(SO + 'interface', '绑定网卡 interface', 'text', { ph: 'eth0' }),
    F(SO + 'V6Only', '仅 IPv6 V6Only', 'bool', { show: isIn }),
    F(SO + 'tcpMptcp', 'MPTCP', 'bool'),
    F(SO + 'tcpKeepAliveIdle', 'KeepAlive 空闲 (秒)', 'number'),
    F(SO + 'tcpKeepAliveInterval', 'KeepAlive 间隔 (秒)', 'number'),
    F(SO + 'tcpUserTimeout', 'TCP_USER_TIMEOUT (ms)', 'number'),
    F(SO + 'tcpMaxSeg', 'TCP_MAXSEG', 'number'),
    F(SO + 'tcpWindowClamp', 'TCP_WINDOW_CLAMP', 'number'),
    F(SO + 'addressPortStrategy', 'SRV/TXT 解析 addressPortStrategy', 'select', {
      show: isOut,
      opts: ['none', 'SrvPortOnly', 'SrvAddressOnly', 'SrvPortAndAddress', 'TxtPortOnly', 'TxtAddressOnly', 'TxtPortAndAddress'],
    }),
    F(SO + 'happyEyeballs', 'Happy Eyeballs', 'json', { show: isOut, ph: '{"tryDelayMs":250,"prioritizeIPv6":false,"interleave":1,"maxConcurrentTry":4}' }),
    F(SO + 'customSockopt', '自定义 customSockopt', 'json', { ph: '[{"system":"linux","network":"tcp","level":"6","opt":"13","value":"bbr","type":"str"}]' }),
    G('FinalMask（最新文档）', { d: 'new', help: '流量伪装/分片/噪声，tcp/udp 数组首项为最内层' }),
    F(SS + 'finalmask', 'finalmask', 'json', {
      d: 'new',
      ph: '{"tcp":[{"type":"fragment","settings":{}}],"udp":[{"type":"noise","settings":{}}]}',
      gen: [
        ['TCP 分片示例', () => ({ tcp: [{ type: 'fragment', settings: { packets: 'tlshello', length: '100-200', delay: '10-20' } }] })],
        ['Salamander 示例', () => ({ udp: [{ type: 'salamander', settings: { password: C.password(12) } }] })],
      ],
    }),
  ];

  /* ---------------- 嗅探 ---------------- */
  S.sniffing = [
    G('流量嗅探 sniffing'),
    F('sniffing.enabled', '启用嗅探 enabled', 'bool', { rerender: 1 }),
    F('sniffing.destOverride', '覆盖目标 destOverride', 'checks', { opts: ['http', 'tls', 'quic', 'fakedns'] }),
    F('sniffing.routeOnly', '仅用于路由 routeOnly', 'bool', { help: '嗅探到的域名只用于路由，不改写目标地址（推荐）' }),
    F('sniffing.metadataOnly', '仅元数据 metadataOnly', 'bool'),
    F('sniffing.domainsExcluded', '排除域名 domainsExcluded', 'list', { ph: 'courier.push.apple.com' }),
    F('sniffing.ipsExcluded', '排除 IP ipsExcluded', 'list'),
  ];

  /* ---------------- 路由 ---------------- */
  S.routing = [
    G('路由'),
    F('domainStrategy', '域名策略 domainStrategy', 'select', {
      opts: ['AsIs', 'IPIfNonMatch', 'IPOnDemand'],
      def: 'AsIs',
      help: 'IPIfNonMatch：域名未匹配时解析成 IP 再匹配 IP 规则',
    }),
  ];
  S.ruleFields = [
    F('ruleTag', '规则标签 ruleTag', 'text'),
    F('outboundTag', '出站 outboundTag', 'combo', { opts: outTags }),
    F('balancerTag', '负载均衡 balancerTag', 'combo', { opts: balTags, help: '与 outboundTag 二选一' }),
    F('network', '网络 network', 'select', { opts: ['tcp', 'udp', 'tcp,udp'] }),
    F('domain', '域名 domain', 'list', { sugg: S.geosite, help: '前缀：domain: full: keyword: regexp: geosite: ext:' }),
    F('ip', '目标 IP ip', 'list', { sugg: S.geoip, help: 'CIDR、geoip:、ext:，可用 ! 取反' }),
    F('port', '目标端口 port', 'port', { ph: '53,443,1000-2000' }),
    F('sourcePort', '来源端口 sourcePort', 'port'),
    F('localPort', '本地端口 localPort', 'port'),
    F('vlessRoute', 'VLESS 路由 vlessRoute', 'port', { d: 'new' }),
    F('inboundTag', '入站 inboundTag', 'list', { sugg: inTags }),
    F('protocol', '协议 protocol', 'checks', { opts: ['http', 'tls', 'quic', 'bittorrent'], help: '需开启入站嗅探' }),
    F('sourceIP', '来源 IP sourceIP', 'list'),
    F('localIP', '本地 IP localIP', 'list', { d: 'new' }),
    F('user', '用户 user (email)', 'list', { sugg: emails }),
    F('process', '进程 process', 'list', { d: 'new', help: '仅 Windows / Linux' }),
    F('attrs', 'HTTP 属性 attrs', 'kv', { ph: ':method: GET\n:path: /test' }),
    F('webhook.url', 'Webhook URL', 'text', { d: 'new' }),
    F('webhook.deduplication', 'Webhook 去重 (秒)', 'number', { d: 'new' }),
  ];
  S.balancerFields = [
    F('tag', '标签 tag'),
    F('fallbackTag', '回退出站 fallbackTag', 'combo', { opts: outTags }),
    F('selector', '出站选择器 selector', 'list', { sugg: outTags, help: '按前缀匹配出站 tag' }),
    F('strategy.type', '策略 strategy.type', 'select', { opts: ['random', 'roundRobin', 'leastPing', 'leastLoad'], def: 'random', help: 'leastPing / leastLoad 需配置观测' }),
    F('strategy.settings', '策略参数 strategy.settings', 'json', {
      show: (r) => U.get(r, 'strategy.type') === 'leastLoad',
      ph: '{"expected":2,"maxRTT":"1s","tolerance":0.01,"baselines":["1s"],"costs":[]}',
    }),
  ];

  /* ---------------- DNS ---------------- */
  S.dns = [
    G('DNS'),
    F('queryStrategy', '查询策略 queryStrategy', 'select', { opts: ['UseIP', 'UseIPv4', 'UseIPv6', 'UseSystem'], def: 'UseIP' }),
    F('tag', '标签 tag', 'text', { ph: 'dns-inbound', help: 'DNS 查询流量的入站 tag，可用于路由' }),
    F('clientIp', 'EDNS 客户端 IP clientIp', 'text'),
    F('disableCache', '禁用缓存', 'bool'),
    F('serveStale', '过期缓存可用 serveStale', 'bool'),
    F('serveExpiredTTL', '过期缓存 TTL', 'number'),
    F('disableFallback', '禁用回退查询', 'bool'),
    F('disableFallbackIfMatch', '命中后禁用回退', 'bool'),
    F('enableParallelQuery', '并行查询', 'bool'),
    F('useSystemHosts', '使用系统 hosts', 'bool'),
    F('hosts', '静态解析 hosts', 'kv', {
      sep: '=',
      arr: 'auto',
      ph: 'domain:example.com = 127.0.0.1\ngeosite:category-ads-all = 127.0.0.1\ndns.google = 8.8.8.8, 8.8.4.4',
      help: '每行 "域名 = 地址"，多个地址用逗号分隔',
    }),
    F('servers', 'DNS 服务器 servers', 'objlist', {
      strKey: 'address',
      item: () => ({ address: 'https://1.1.1.1/dns-query' }),
      title: (s) => s.address + (s.domains && s.domains.length ? ', ' + s.domains.slice(0, 2).join(', ') + (s.domains.length > 2 ? '…' : '') : ''),
      fields: [
        F('address', '地址 address', 'combo', {
          wide: 1,
          opts: ['localhost', 'fakedns', '8.8.8.8', '1.1.1.1', '223.5.5.5', '119.29.29.29', 'https://1.1.1.1/dns-query', 'https://dns.google/dns-query', 'https+local://223.5.5.5/dns-query', 'tcp://8.8.8.8', 'quic+local://dns.adguard-dns.com'],
          help: '仅填写地址时导出为字符串',
        }),
        F('port', '端口 port', 'number', { ph: '53' }),
        F('tag', '标签 tag', 'text'),
        F('domains', '优先域名 domains', 'list', { sugg: S.geosite }),
        F('expectedIPs', '期望 IP expectedIPs', 'list', { sugg: S.geoip }),
        F('unexpectedIPs', '排除 IP unexpectedIPs', 'list'),
        F('queryStrategy', '查询策略', 'select', { opts: ['UseIP', 'UseIPv4', 'UseIPv6'] }),
        F('timeoutMs', '超时 timeoutMs', 'number', { ph: '4000' }),
        F('skipFallback', '跳过回退 skipFallback', 'bool'),
        F('finalQuery', '最终查询 finalQuery', 'bool'),
        F('disableCache', '禁用缓存', 'bool'),
        F('clientIP', '客户端 IP clientIP', 'text'),
      ],
    }),
  ];

  /* ---------------- 其他顶层 ---------------- */
  S.log = [
    G('日志'),
    F('loglevel', '日志级别 loglevel', 'select', { opts: ['debug', 'info', 'warning', 'error', 'none'], def: 'warning' }),
    F('access', '访问日志 access', 'text', { ph: '留空输出到 stdout，"none" 关闭' }),
    F('error', '错误日志 error', 'text', { ph: '/var/log/xray/error.log' }),
    F('dnsLog', '记录 DNS 查询 dnsLog', 'bool'),
    F('maskAddress', 'IP 脱敏 maskAddress', 'combo', { opts: ['quarter', 'half', 'full'] }),
  ];
  const levelFields = [
    F('handshake', '握手超时 handshake', 'number', { ph: '4' }),
    F('connIdle', '空闲超时 connIdle', 'number', { ph: '300' }),
    F('uplinkOnly', '上行关闭后 uplinkOnly', 'number', { ph: '2' }),
    F('downlinkOnly', '下行关闭后 downlinkOnly', 'number', { ph: '5' }),
    F('bufferSize', '缓冲区 bufferSize (KB)', 'number'),
    F('statsUserUplink', '统计用户上行', 'bool'),
    F('statsUserDownlink', '统计用户下行', 'bool'),
    F('statsUserOnline', '统计在线 IP', 'bool'),
  ];
  S.policyLevels = levelFields;
  S.policySystem = [
    G('系统统计 system'),
    F('system.statsInboundUplink', '入站上行', 'bool'),
    F('system.statsInboundDownlink', '入站下行', 'bool'),
    F('system.statsOutboundUplink', '出站上行', 'bool'),
    F('system.statsOutboundDownlink', '出站下行', 'bool'),
  ];
  S.api = [
    F('tag', '标签 tag', 'text', { ph: 'api' }),
    F('listen', '监听 listen', 'text', { ph: '127.0.0.1:10085', help: '设置后无需额外 API 入站和路由' }),
    F('services', '服务 services', 'checks', { opts: ['HandlerService', 'LoggerService', 'StatsService', 'RoutingService', 'ReflectionService'] }),
  ];
  S.metrics = [F('tag', '标签 tag', 'text', { ph: 'Metrics' }), F('listen', '监听 listen', 'text', { ph: '127.0.0.1:11111' })];
  S.observatory = [
    F('subjectSelector', '探测对象 subjectSelector', 'list', { sugg: outTags }),
    F('probeUrl', '探测地址 probeUrl', 'text', { ph: 'https://www.google.com/generate_204' }),
    F('probeInterval', '探测间隔 probeInterval', 'text', { ph: '10s' }),
    F('enableConcurrency', '并发探测', 'bool'),
  ];
  S.burstObservatory = [
    F('subjectSelector', '探测对象 subjectSelector', 'list', { sugg: outTags }),
    F('pingConfig.destination', '目标 destination', 'text', { ph: 'https://connectivitycheck.gstatic.com/generate_204' }),
    F('pingConfig.connectivity', '连通性检测 connectivity', 'text'),
    F('pingConfig.interval', '间隔 interval', 'text', { ph: '1m' }),
    F('pingConfig.sampling', '采样数 sampling', 'number', { ph: '10' }),
    F('pingConfig.timeout', '超时 timeout', 'text', { ph: '5s' }),
    F('pingConfig.httpMethod', 'HTTP 方法', 'select', { opts: ['HEAD', 'GET'] }),
  ];
  S.fakedns = [
    F('_list', 'FakeDNS 地址池', 'objlist', {
      item: () => ({ ipPool: '198.18.0.0/15', poolSize: 65535 }),
      title: (x) => x.ipPool || '',
      fields: [F('ipPool', '地址池 ipPool', 'text', { ph: '198.18.0.0/15' }), F('poolSize', '容量 poolSize', 'number', { ph: '65535' })],
    }),
  ];
  S.version = [F('min', '最低版本 min', 'text', { ph: '25.8.3' }), F('max', '最高版本 max', 'text')];
})(window.XG);
