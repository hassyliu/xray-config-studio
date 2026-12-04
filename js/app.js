/* 应用主体：状态、导航、各配置段编辑器、预览 */
(function (XG) {
  'use strict';
  const { U, C, S, D, L, T, V } = XG;
  const t = XG.t;
  const h = U.h;
  const $ = (s) => document.querySelector(s);
  const KEY = 'xray-config-studio.v1';

  /* ---------------- 状态 ---------------- */
  const st = {
    cfg: null,
    meta: { dialect: 'new', host: '' },
    ui: { sec: 'start', inSel: 0, outSel: 0, inTab: 'basic', outTab: 'basic', pv: 'full', hidePv: false },
  };
  function load() {
    try {
      const j = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (j && j.cfg) {
        st.cfg = j.cfg;
        Object.assign(st.meta, j.meta || {});
        Object.assign(st.ui, j.ui || {});
      }
    } catch (e) {
      /* 忽略损坏的存储 */
    }
    if (!st.cfg) st.cfg = T.list[0].build();
  }
  const save = U.debounce(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch (e) {
      /* 存储已满等情况 */
    }
  }, 250);

  function changed() {
    save();
    schedulePreview();
    refreshChrome();
  }

  function setCfg(cfg, msg) {
    st.cfg = cfg;
    st.ui.inSel = 0;
    st.ui.outSel = 0;
    changed();
    renderNav();
    renderEditor(true);
    if (msg) U.toast(msg);
  }

  /* ---------------- 上下文 ---------------- */
  function mkCtx(dir) {
    const ctx = {
      dir,
      dialect: st.meta.dialect,
      cfg: st.cfg,
      live: [],
      onChange: () => {
        ctx.live.forEach((f) => {
          try {
            f();
          } catch (e) {
            /* 计算字段出错时忽略 */
          }
        });
        changed();
      },
      rerender: () => renderEditor(),
      resetProtocol: (r, v) => (dir === 'in' ? resetInbound(r, v) : resetOutbound(r, v)),
    };
    return ctx;
  }
  const SPECIAL_METHODS = ['hysteria', 'masque', 'xdrive'];
  function resetInbound(r, proto) {
    const d = T.inSettings(proto);
    r.settings = d.settings;
    const oldM = U.get(r, 'streamSettings.method');
    if (d.streamSettings) r.streamSettings = d.streamSettings;
    else if (SPECIAL_METHODS.includes(oldM) || ['tun', 'tunnel', 'socks', 'http', 'shadowsocks', 'wireguard'].includes(proto)) delete r.streamSettings;
    if (d.sniffing && !r.sniffing) r.sniffing = d.sniffing;
    if (proto === 'tun') {
      delete r.port;
      delete r.listen;
    } else if (r.port === undefined) r.port = U.randPort();
  }
  function resetOutbound(r, proto) {
    const old = r.settings || {};
    const d = T.outSettings(proto);
    r.settings = d.settings;
    if (r.settings && old.address && 'address' in r.settings && typeof r.settings.address === 'string') {
      r.settings.address = old.address;
      if (old.port) r.settings.port = old.port;
    }
    if (!r.settings) delete r.settings;
    const oldM = U.get(r, 'streamSettings.method');
    if (d.streamSettings) r.streamSettings = d.streamSettings;
    else if (SPECIAL_METHODS.includes(oldM) || ['freedom', 'blackhole', 'dns', 'loopback', 'wireguard'].includes(proto)) delete r.streamSettings;
  }

  /* ---------------- 导航 ---------------- */
  const SECTIONS = [
    ['start', t('开始 / 模板'), '◆'],
    ['inbounds', t('入站 Inbounds'), '↘'],
    ['outbounds', t('出站 Outbounds'), '↗'],
    ['routing', t('路由 Routing'), '⇄'],
    ['dns', 'DNS', '◎'],
    ['log', t('日志 Log'), '≡'],
    ['policy', t('策略 Policy'), '⚑'],
    ['api', t('API / 统计'), '⌁'],
    ['observatory', t('观测 Observatory'), '◉'],
    ['fakedns', 'FakeDNS', '◌'],
    ['advanced', t('高级 / 原始 JSON'), '{ }'],
    ['tools', t('工具 / 密钥'), '⚙'],
  ];
  function navInfo(id) {
    const c = st.cfg;
    switch (id) {
      case 'inbounds':
        return (c.inbounds || []).length;
      case 'outbounds':
        return (c.outbounds || []).length;
      case 'routing':
        return ((c.routing && c.routing.rules) || []).length;
      case 'dns':
      case 'log':
      case 'policy':
      case 'observatory':
      case 'fakedns':
        return c[id] || (id === 'observatory' && c.burstObservatory) ? '●' : '';
      case 'api':
        return c.api || c.stats || c.metrics ? '●' : '';
      default:
        return '';
    }
  }
  function renderNav() {
    const nav = $('#nav');
    nav.innerHTML = '';
    SECTIONS.forEach(([id, name]) => {
      const info = navInfo(id);
      nav.appendChild(
        h(
          'button',
          { class: 'navitem' + (st.ui.sec === id ? ' active' : ''), 'data-sec': id, onclick: () => go(id) },
          h('span', { class: 'nname' }, t(name)),
          info !== '' ? h('span', { class: 'ncount' + (info === '●' ? ' dot' : '') }, info === '●' ? t('已启用') : info) : null
        )
      );
    });
    nav.appendChild(
      h(
        'div',
        { class: 'navfoot' },
        h('a', { href: 'https://xtls.github.io/config/', target: '_blank', rel: 'noopener' }, t('Xray 文档')),
        h('a', { href: 'https://github.com/XTLS/Xray-core', target: '_blank', rel: 'noopener' }, 'Xray-core')
      )
    );
  }
  function go(id, sel) {
    st.ui.sec = id;
    if (sel !== undefined) {
      if (id === 'inbounds') st.ui.inSel = sel;
      if (id === 'outbounds') st.ui.outSel = sel;
    }
    save();
    renderNav();
    renderEditor(true);
    schedulePreview();
  }
  function refreshChrome() {
    document.querySelectorAll('.navitem').forEach((b) => {
      const info = navInfo(b.dataset.sec);
      let el = b.querySelector('.ncount');
      if (info === '') {
        if (el) el.remove();
        return;
      }
      if (!el) b.appendChild((el = h('span', { class: 'ncount' })));
      el.className = 'ncount' + (info === '●' ? ' dot' : '');
      el.textContent = info === '●' ? t('已启用') : info;
    });
    const list = $('#itemlist');
    if (list) renderItemList(list.dataset.kind, list);
  }

  /* ---------------- 编辑器框架 ---------------- */
  function renderEditor(resetScroll) {
    const ed = $('#editor');
    const sc = ed.scrollTop;
    ed.innerHTML = '';
    const fn = RENDER[st.ui.sec] || RENDER.start;
    fn(ed);
    ed.scrollTop = resetScroll ? 0 : sc;
  }
  const secHead = (title, desc, ...right) =>
    h('div', { class: 'sec-head' }, h('div', null, h('h1', null, title), desc ? h('p', null, desc) : null), right.length ? h('div', { class: 'sec-actions' }, right) : null);

  function confirmBtn(text, onOk, cls) {
    let armed = false, timer;
    const b = h('button', {
      class: 'btn ' + (cls || 'ghost'),
      type: 'button',
      onclick: () => {
        if (!armed) {
          armed = true;
          b.textContent = t('再次点击确认');
          b.classList.add('armed');
          timer = setTimeout(() => {
            armed = false;
            b.textContent = text;
            b.classList.remove('armed');
          }, 2500);
          return;
        }
        clearTimeout(timer);
        onOk();
      },
    }, text);
    return b;
  }

  function toggleSection(key, label, def, after) {
    const on = st.cfg[key] !== undefined;
    const id = 'tg-' + key;
    return h(
      'label',
      { class: 'switch big', for: id },
      h('input', {
        type: 'checkbox',
        id,
        checked: on,
        onchange: (e) => {
          if (e.target.checked) st.cfg[key] = typeof def === 'function' ? def() : U.clone(def);
          else delete st.cfg[key];
          if (after) after();
          changed();
          renderEditor();
        },
      }),
      h('span', { class: 'knob' }),
      h('span', { class: 'swlabel' }, label)
    );
  }
  const card = (title, ...kids) => h('section', { class: 'card' }, title ? h('h2', null, title) : null, kids);
  const formCard = (title, root, fields, dir, extra) => {
    const c = card(title, extra || null);
    XG.form.render(c, root, fields, mkCtx(dir || 'top'));
    return c;
  };

  const RENDER = {};

  /* ---------------- 开始 / 模板 / 导入 ---------------- */
  RENDER.start = function (ed) {
    ed.appendChild(secHead(t('开始'), t('从模板快速生成，或导入现有配置 / 分享链接。所有修改实时保存在浏览器本地。')));
    const groups = [
      ['server', t('服务端模板')],
      ['client', t('客户端模板')],
    ];
    groups.forEach(([kind, title]) => {
      const grid = h('div', { class: 'tpl-grid' });
      T.list
        .filter((tp) => tp.kind === kind)
        .forEach((tp) =>
          grid.appendChild(
            h(
              'div',
              { class: 'tpl' },
              h('div', { class: 'tpl-name' }, t(tp.name)),
              h('div', { class: 'tpl-desc' }, t(tp.desc)),
              confirmBtn(t('使用此模板'), () => {
                setCfg(tp.build(), t('已应用模板：') + t(tp.name));
                go(kind === 'server' ? 'inbounds' : 'outbounds');
              }, 'small')
            )
          )
        );
      ed.appendChild(card(title, grid));
    });

    // 导入 JSON
    const ta = h('textarea', { class: 'mono', rows: 8, placeholder: t('粘贴完整 config.json、单个入站/出站对象，或 3x-ui 导出的入站 JSON（支持注释）'), spellcheck: 'false' });
    const file = h('input', {
      type: 'file',
      accept: '.json,.jsonc,.txt,application/json',
      class: 'hidden',
      onchange: (e) => {
        const f = e.target.files[0];
        if (!f) return;
        f.text().then((txt) => {
          ta.value = txt;
          U.toast(t('已读取 ') + f.name);
        });
      },
    });
    ed.appendChild(
      card(
        t('导入 JSON'),
        ta,
        file,
        h(
          'div',
          { class: 'row-actions' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => file.click() }, t('选择文件…')),
          h('button', { class: 'btn primary', type: 'button', onclick: () => importJSON(ta.value) }, t('导入'))
        )
      )
    );

    // 导入分享链接
    const lt = h('textarea', { class: 'mono', rows: 4, placeholder: t('vless:// vmess:// trojan:// ss:// hysteria2:// socks:// http://\n每行一个'), spellcheck: 'false' });
    const res = h('div', { class: 'link-res' });
    const parse = () => {
      const lines = lt.value.split(/\s+/).map((x) => x.trim()).filter(Boolean);
      const ok = [], bad = [];
      lines.forEach((l) => {
        try {
          ok.push(L.toOutbound(L.parseLink(l)));
        } catch (e) {
          bad.push(l.slice(0, 40) + '… ' + e.message);
        }
      });
      res.innerHTML = '';
      bad.forEach((b) => res.appendChild(h('div', { class: 'issue error' }, b)));
      if (!ok.length && !bad.length) U.toast(t('请先粘贴链接'), 'err');
      return ok;
    };
    ed.appendChild(
      card(
        t('导入分享链接'),
        lt,
        res,
        h(
          'div',
          { class: 'row-actions' },
          h(
            'button',
            {
              class: 'btn ghost',
              type: 'button',
              onclick: () => {
                const obs = parse();
                if (!obs.length) return;
                const arr = (st.cfg.outbounds = st.cfg.outbounds || []);
                obs.forEach((o) => {
                  o.tag = U.uniqTag(o.tag, arr.map((x) => x.tag));
                  arr.unshift(o);
                });
                changed();
                U.toast(t('已添加 {0} 个出站', obs.length));
                go('outbounds', 0);
              },
            },
            t('添加为出站')
          ),
          h(
            'button',
            {
              class: 'btn primary',
              type: 'button',
              onclick: () => {
                const obs = parse();
                if (!obs.length) return;
                setCfg(T.clientFromOutbounds(obs), t('已生成客户端配置'));
                go('outbounds', 0);
              },
            },
            t('生成客户端完整配置（替换当前）')
          )
        )
      )
    );

    ed.appendChild(
      card(
        t('输出风格说明'),
        h(
          'div',
          { class: 'prose', html: t('__dialectProse') }
        )
      )
    );
  };

  function importJSON(text) {
    let j;
    try {
      j = U.parseJSON(text);
    } catch (e) {
      return U.toast(t('JSON 解析失败：') + e.message, 'err');
    }
    const isIn = (x) => x && ('port' in x || 'listen' in x || 'sniffing' in x);
    if (Array.isArray(j)) {
      j.forEach((x) => addItem(isIn(x) ? 'inbounds' : 'outbounds', isIn(x) ? D.normInbound(x) : D.normOutbound(x)));
      changed();
      renderNav();
      return U.toast(t('已导入 {0} 项', j.length));
    }
    if (!U.isObj(j)) return U.toast(t('无法识别的 JSON'), 'err');
    if (['inbounds', 'outbounds', 'routing', 'dns', 'log'].some((k) => k in j)) {
      setCfg(D.normConfig(j), t('已导入完整配置'));
      return go('inbounds');
    }
    if (j.protocol) {
      const kind = isIn(j) ? 'inbounds' : 'outbounds';
      const item = kind === 'inbounds' ? D.normInbound(j) : D.normOutbound(j);
      const idx = addItem(kind, item);
      changed();
      U.toast(t('已导入 1 个') + (kind === 'inbounds' ? t('入站') : t('出站')));
      return go(kind, idx);
    }
    U.toast(t('无法识别的 JSON：需要完整配置或入站/出站对象'), 'err');
  }
  function addItem(kind, item) {
    const arr = (st.cfg[kind] = st.cfg[kind] || []);
    if (item.tag) item.tag = U.uniqTag(item.tag, arr.map((x) => x.tag));
    arr.push(item);
    return arr.length - 1;
  }

  /* ---------------- 入站 / 出站 ---------------- */
  function itemSummary(kind, it) {
    const ss = it.streamSettings || {};
    const badges = [];
    if (ss.method && ss.method !== 'raw') badges.push(ss.method);
    else if (ss.method === 'raw' || (it.streamSettings && !ss.method)) badges.push('raw');
    if (ss.security && ss.security !== 'none') badges.push(ss.security);
    const flow = kind === 'inbounds' ? U.get(it, 'settings.users.0.flow') : U.get(it, 'settings.flow');
    if (flow) badges.push('vision');
    const where = kind === 'inbounds' ? (it.port !== undefined ? ':' + it.port : '') : U.get(it, 'settings.address') ? `${U.get(it, 'settings.address')}:${U.get(it, 'settings.port') || ''}` : '';
    return { badges, where };
  }

  function renderItemList(kind, box) {
    const arr = st.cfg[kind] || [];
    const sel = kind === 'inbounds' ? st.ui.inSel : st.ui.outSel;
    box.innerHTML = '';
    arr.forEach((it, i) => {
      const { badges, where } = itemSummary(kind, it);
      box.appendChild(
        h(
          'button',
          {
            class: 'icard' + (i === sel ? ' active' : ''),
            type: 'button',
            onclick: () => {
              if (kind === 'inbounds') st.ui.inSel = i;
              else st.ui.outSel = i;
              save();
              renderEditor();
              schedulePreview();
            },
          },
          h('div', { class: 'icard-top' }, h('span', { class: 'proto p-' + it.protocol }, it.protocol || '?'), kind === 'outbounds' && i === 0 ? h('span', { class: 'deflt', title: t('第一个出站为默认出站') }, t('默认')) : null),
          h('div', { class: 'icard-tag' }, it.tag || t('（无标签）')),
          h('div', { class: 'icard-meta' }, where ? h('span', { class: 'where' }, where) : null, badges.map((b) => h('span', { class: 'bdg' }, b)))
        )
      );
    });
  }

  function itemTabs(kind, it) {
    const p = it.protocol;
    if (kind === 'inbounds') {
      const tabs = [['basic', t('基本')]];
      if (!['tun'].includes(p)) {
        if (!['tunnel', 'wireguard'].includes(p)) tabs.push(['stream', t('传输')], ['security', t('安全 TLS/REALITY')]);
        tabs.push(['sockopt', 'Sockopt']);
      }
      tabs.push(['sniffing', t('嗅探')]);
      if (['vless', 'vmess', 'trojan', 'shadowsocks', 'hysteria', 'socks', 'http'].includes(p)) tabs.push(['share', t('分享 / 客户端')]);
      tabs.push(['json', 'JSON']);
      return tabs;
    }
    const tabs = [['basic', t('基本')]];
    if (!['blackhole', 'dns', 'loopback', 'freedom', 'wireguard'].includes(p)) tabs.push(['stream', t('传输')], ['security', t('安全 TLS/REALITY')]);
    if (!['blackhole', 'loopback'].includes(p)) tabs.push(['sockopt', 'Sockopt']);
    tabs.push(['advanced', t('高级 / Mux')]);
    if (['vless', 'vmess', 'trojan', 'shadowsocks', 'hysteria', 'socks', 'http'].includes(p)) tabs.push(['share', t('分享链接')]);
    tabs.push(['json', 'JSON']);
    return tabs;
  }

  function renderItems(ed, kind) {
    const isIn = kind === 'inbounds';
    const arr = (st.cfg[kind] = st.cfg[kind] || []);
    const selKey = isIn ? 'inSel' : 'outSel';
    if (st.ui[selKey] >= arr.length) st.ui[selKey] = Math.max(0, arr.length - 1);
    const sel = st.ui[selKey];

    const protoSel = h('select', { class: 'inline' }, (isIn ? S.inProtocols : S.outProtocols).map(([v, lb]) => h('option', { value: v }, t(lb))));
    const addBtn = h(
      'button',
      {
        class: 'btn primary',
        type: 'button',
        onclick: () => {
          const it = isIn ? T.newInbound(protoSel.value, st.cfg) : T.newOutbound(protoSel.value, st.cfg);
          arr.push(it);
          st.ui[selKey] = arr.length - 1;
          st.ui[isIn ? 'inTab' : 'outTab'] = 'basic';
          changed();
          renderEditor();
        },
      },
      t('+ 添加')
    );
    const right = [h('div', { class: 'addgroup' }, protoSel, addBtn)];
    if (!isIn) {
      const pre = h('select', { class: 'inline' }, h('option', { value: '' }, t('快捷添加…')), T.outPresets.map(([lb], i) => h('option', { value: i }, t(lb))));
      pre.onchange = () => {
        if (pre.value === '') return;
        arr.push(T.outPresets[Number(pre.value)][1](st.cfg));
        st.ui.outSel = arr.length - 1;
        changed();
        renderEditor();
      };
      right.unshift(pre);
    }
    ed.appendChild(
      secHead(
        isIn ? t('入站 Inbounds') : t('出站 Outbounds'),
        isIn ? t('接收连接的端口与协议。服务端通常是 VLESS / VMess / Trojan 等，客户端通常是本地 SOCKS / HTTP / TUN。') : t('流量发出的方式。第一个出站是默认出站；可用路由规则把流量分配到不同出站。'),
        ...right
      )
    );

    const list = h('div', { class: 'itemlist', id: 'itemlist', 'data-kind': kind });
    renderItemList(kind, list);
    ed.appendChild(list);

    if (!arr.length) {
      ed.appendChild(h('div', { class: 'empty big' }, isIn ? t('还没有入站。选择协议后点击「+ 添加」，或在「开始」页使用模板。') : t('还没有出站。')));
      return;
    }
    const it = arr[sel];
    const tabKey = isIn ? 'inTab' : 'outTab';
    const tabs = itemTabs(kind, it);
    if (!tabs.some((x) => x[0] === st.ui[tabKey])) st.ui[tabKey] = 'basic';
    const cur = st.ui[tabKey];

    const actions = h(
      'div',
      { class: 'item-actions' },
      h('button', { class: 'btn ghost small', type: 'button', disabled: sel === 0, onclick: () => moveItem(kind, sel, -1) }, t('上移')),
      h('button', { class: 'btn ghost small', type: 'button', disabled: sel === arr.length - 1, onclick: () => moveItem(kind, sel, 1) }, t('下移')),
      h(
        'button',
        {
          class: 'btn ghost small',
          type: 'button',
          onclick: () => {
            const c = U.clone(it);
            c.tag = U.uniqTag((it.tag || it.protocol) + '-copy', arr.map((x) => x.tag));
            if (isIn && typeof c.port === 'number') c.port = U.randPort();
            arr.splice(sel + 1, 0, c);
            st.ui[selKey] = sel + 1;
            changed();
            renderEditor();
          },
        },
        t('复制此项')
      ),
      confirmBtn(t('删除'), () => {
        arr.splice(sel, 1);
        st.ui[selKey] = Math.max(0, sel - 1);
        changed();
        renderEditor();
      }, 'danger small')
    );
    const tabBar = h(
      'div',
      { class: 'tabs' },
      tabs.map(([id, lb]) =>
        h(
          'button',
          {
            class: 'tab' + (id === cur ? ' active' : ''),
            type: 'button',
            onclick: () => {
              st.ui[tabKey] = id;
              save();
              renderEditor();
            },
          },
          lb
        )
      )
    );
    ed.appendChild(h('div', { class: 'item-bar' }, tabBar, actions));

    const body = h('div', { class: 'card item-body' });
    const ctx = mkCtx(isIn ? 'in' : 'out');
    const p = it.protocol;
    switch (cur) {
      case 'basic': {
        const base = isIn ? S.inboundBase : S.outBase;
        const set = (isIn ? S.inSettings : S.outSettings)[p];
        XG.form.render(body, it, base.concat(set || [{ type: 'group', label: t('协议设置') }, { k: 'settings', label: 'settings', type: 'json' }]), ctx);
        if (!isIn && sel === 0) body.prepend(h('div', { class: 'fnote' }, t('这是第一个出站，即默认出站：没有命中任何路由规则的流量都会走它。')));
        break;
      }
      case 'stream':
        XG.form.render(body, it, S.stream, ctx);
        break;
      case 'security':
        XG.form.render(body, it, S.security, ctx);
        break;
      case 'sockopt':
        XG.form.render(body, it, S.sockopt, ctx);
        break;
      case 'sniffing':
        XG.form.render(body, it, S.sniffing, ctx);
        break;
      case 'advanced':
        XG.form.render(body, it, S.outAdvanced, ctx);
        break;
      case 'share':
        renderShare(body, kind, it);
        break;
      case 'json':
        renderItemJSON(body, kind, sel);
        break;
    }
    ed.appendChild(body);
  }
  RENDER.inbounds = (ed) => renderItems(ed, 'inbounds');
  RENDER.outbounds = (ed) => renderItems(ed, 'outbounds');

  function moveItem(kind, i, d) {
    const arr = st.cfg[kind];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    st.ui[kind === 'inbounds' ? 'inSel' : 'outSel'] = j;
    changed();
    renderEditor();
  }

  function renderItemJSON(body, kind, sel) {
    const arr = st.cfg[kind];
    const ta = h('textarea', { class: 'mono json-edit', rows: 24, spellcheck: 'false', value: JSON.stringify(arr[sel], null, 2) });
    body.appendChild(h('div', { class: 'fnote' }, t('此处为内部格式（最新文档风格）。可直接粘贴经典格式 / 3x-ui 格式，应用时会自动转换。')));
    body.appendChild(ta);
    body.appendChild(
      h(
        'div',
        { class: 'row-actions' },
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: () => {
              try {
                const v = U.parseJSON(ta.value);
                arr[sel] = kind === 'inbounds' ? D.normInbound(v) : D.normOutbound(v);
                changed();
                renderEditor();
                U.toast(t('已应用'));
              } catch (e) {
                U.toast(t('JSON 错误：') + e.message, 'err');
              }
            },
          },
          t('应用修改')
        ),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => U.copy(JSON.stringify(kind === 'inbounds' ? D.exportInbound(arr[sel], st.meta.dialect) : D.exportOutbound(arr[sel], st.meta.dialect), null, 2), t('当前项（导出格式）')) }, t('复制（导出格式）'))
      )
    );
  }

  function renderShare(body, kind, it) {
    const exportClient = (prof) => JSON.stringify(D.exportConfig(T.clientFromOutbounds([L.toOutbound(prof)]), st.meta.dialect), null, 2);
    let profs = [];
    if (kind === 'inbounds') {
      if (!st.meta.host) body.appendChild(h('div', { class: 'fnote warn' }, t('请先在顶部填写「服务器地址」（域名或公网 IP），链接中暂用 YOUR_SERVER 占位。')));
      profs = L.inboundProfiles(it, st.meta.host);
      if ((U.get(it, 'streamSettings.security') || 'none') === 'reality' && U.get(it, 'streamSettings.realitySettings.mldsa65Seed'))
        body.appendChild(h('div', { class: 'fnote' }, t('已启用 ML-DSA-65：链接中未包含 pqv，请用 xray mldsa65 -i <seed> 计算后手动补充。')));
    } else {
      const p = L.outboundProfile(it);
      if (p) profs = [p];
    }
    if (!profs.length) {
      body.appendChild(h('div', { class: 'empty' }, t('没有可分享的用户。')));
      return;
    }
    profs.forEach((p) => {
      let link = '';
      try {
        link = L.toLink(p);
      } catch (e) {
        link = t('生成失败：') + e.message;
      }
      const qrBox = h('div', { class: 'qr hidden' });
      body.appendChild(
        h(
          'div',
          { class: 'share' },
          h('div', { class: 'share-name' }, h('b', null, p.name), h('span', { class: 'bdg' }, p.proto)),
          h('textarea', { class: 'mono', rows: 3, readonly: true, value: link, onclick: (e) => e.target.select() }),
          h(
            'div',
            { class: 'row-actions' },
            h('button', { class: 'btn primary small', type: 'button', onclick: () => U.copy(link, t('链接')) }, t('复制链接')),
            h(
              'button',
              {
                class: 'btn ghost small',
                type: 'button',
                onclick: () => {
                  if (qrBox.classList.contains('hidden')) {
                    try {
                      qrBox.innerHTML = XG.QR.toSVG(link, { ecl: 'M', border: 3 });
                    } catch (e) {
                      qrBox.textContent = e.message;
                    }
                  }
                  qrBox.classList.toggle('hidden');
                },
              },
              t('二维码')
            ),
            kind === 'inbounds' ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => U.copy(exportClient(p), t('客户端配置')) }, t('复制客户端配置')) : null,
            kind === 'inbounds' ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => U.download(`client-${p.name}.json`, exportClient(p)) }, t('下载客户端配置')) : null
          ),
          qrBox
        )
      );
    });
  }

  /* ---------------- 路由 ---------------- */
  function ruleTitle(r) {
    const conds = [];
    ['domain', 'ip', 'inboundTag', 'protocol', 'user', 'process', 'sourceIP'].forEach((k) => r[k] && r[k].length && conds.push(r[k].slice(0, 2).join(',') + (r[k].length > 2 ? '…' : '')));
    if (r.port !== undefined) conds.push('port ' + r.port);
    if (r.network) conds.push(r.network);
    const to = r.outboundTag ? '→ ' + r.outboundTag : r.balancerTag ? '⇉ ' + r.balancerTag : '→ ?';
    return (r.ruleTag ? `[${r.ruleTag}] ` : '') + (conds.join(', ') || t('全部')) + '  ' + to;
  }
  RENDER.routing = function (ed) {
    const r = (st.cfg.routing = st.cfg.routing || {});
    ed.appendChild(secHead(t('路由 Routing'), t('规则自上而下匹配，命中即停止；未命中的流量走第一个出站。')));
    ed.appendChild(formCard(null, r, S.routing, 'top'));
    const firstOut = () => (st.cfg.outbounds && st.cfg.outbounds[0] && st.cfg.outbounds[0].tag) || 'direct';
    ed.appendChild(
      formCard(null, r, [
        {
          k: 'rules',
          label: t('路由规则 rules'),
          type: 'objlist',
          fields: S.ruleFields,
          title: ruleTitle,
          item: () => ({ outboundTag: firstOut() }),
          presets: T.rulePresets.map(([lb, fn]) => [t(lb), fn]),
        },
      ])
    );
    ed.appendChild(
      formCard(null, r, [
        {
          k: 'balancers',
          label: t('负载均衡 balancers'),
          type: 'objlist',
          fields: S.balancerFields,
          title: (b) => (b.tag || '') + ', ' + (U.get(b, 'strategy.type') || 'random') + ', ' + (b.selector || []).join(','),
          item: () => ({ tag: 'balancer', selector: ['proxy'], strategy: { type: 'random' } }),
        },
      ])
    );
  };

  /* ---------------- DNS ---------------- */
  RENDER.dns = function (ed) {
    ed.appendChild(
      secHead(
        'DNS',
        t('内置 DNS 服务器：用于路由时的域名解析（IPIfNonMatch / IPOnDemand）、freedom UseIP 以及 DNS 出站。'),
        toggleSection('dns', t('启用'), () => ({ servers: [{ address: 'https://1.1.1.1/dns-query' }, { address: 'localhost' }] }))
      )
    );
    if (!st.cfg.dns) return ed.appendChild(h('div', { class: 'empty big' }, t('未启用 DNS 模块，将使用系统 DNS。')));
    ed.appendChild(formCard(null, st.cfg.dns, S.dns, 'top'));
  };

  /* ---------------- 日志 ---------------- */
  RENDER.log = function (ed) {
    ed.appendChild(secHead(t('日志 Log'), null, toggleSection('log', t('启用'), { loglevel: 'warning' })));
    if (!st.cfg.log) return ed.appendChild(h('div', { class: 'empty big' }, t('未配置日志：使用默认设置（warning 级别，输出到标准输出）。')));
    ed.appendChild(formCard(null, st.cfg.log, S.log, 'top'));
  };

  /* ---------------- 策略 ---------------- */
  RENDER.policy = function (ed) {
    ed.appendChild(
      secHead(t('策略 Policy'), t('连接超时、缓冲区与流量统计开关。'), toggleSection('policy', t('启用'), { levels: { 0: { handshake: 4, connIdle: 300, uplinkOnly: 2, downlinkOnly: 5 } } }))
    );
    const p = st.cfg.policy;
    if (!p) return ed.appendChild(h('div', { class: 'empty big' }, t('未配置策略，使用默认值。')));
    p.levels = p.levels || {};
    Object.keys(p.levels)
      .sort((a, b) => a - b)
      .forEach((lv) => {
        const c = formCard(t('用户等级 ') + lv, p.levels[lv], S.policyLevels, 'top');
        if (lv !== '0')
          c.querySelector('h2').appendChild(
            h('button', { class: 'mini danger', type: 'button', onclick: () => {
              delete p.levels[lv];
              changed();
              renderEditor();
            } }, t('删除'))
          );
        ed.appendChild(c);
      });
    const lvIn = h('input', { type: 'number', min: 0, placeholder: t('等级号'), class: 'inline', style: { width: '110px' } });
    ed.appendChild(
      h(
        'div',
        { class: 'row-actions' },
        lvIn,
        h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          const n = String(Math.max(0, Number(lvIn.value) || 0));
          if (p.levels[n]) return U.toast(t('等级已存在'), 'err');
          p.levels[n] = {};
          changed();
          renderEditor();
        } }, t('+ 添加等级'))
      )
    );
    ed.appendChild(formCard(null, p, S.policySystem, 'top'));
  };

  /* ---------------- API / 统计 / 指标 ---------------- */
  RENDER.api = function (ed) {
    ed.appendChild(
      secHead(
        t('API / 统计 / 指标'),
        t('通过 gRPC API 管理用户、查询流量；stats 对象启用后才会统计流量。'),
        h('button', { class: 'btn primary', type: 'button', onclick: enableStats }, t('一键开启流量统计'))
      )
    );
    const a = card('API', toggleSection('api', t('启用 API'), { tag: 'api', listen: '127.0.0.1:10085', services: ['HandlerService', 'StatsService', 'LoggerService'] }));
    if (st.cfg.api) XG.form.render(a, st.cfg.api, S.api, mkCtx('top'));
    ed.appendChild(a);
    const sCard = card(t('统计 Stats'), toggleSection('stats', t('启用 stats 对象'), {}), h('div', { class: 'fhelp' }, t('用户级统计需要用户有 email，并在「策略」中开启 statsUserUplink / statsUserDownlink。')));
    ed.appendChild(sCard);
    const m = card(t('指标 Metrics'), toggleSection('metrics', t('启用 metrics（pprof / expvar）'), { tag: 'Metrics', listen: '127.0.0.1:11111' }));
    if (st.cfg.metrics) XG.form.render(m, st.cfg.metrics, S.metrics, mkCtx('top'));
    ed.appendChild(m);
  };
  function enableStats() {
    const c = st.cfg;
    c.stats = c.stats || {};
    c.api = c.api || { tag: 'api', listen: '127.0.0.1:10085', services: ['HandlerService', 'StatsService', 'LoggerService'] };
    if (!(c.api.services || []).includes('StatsService')) c.api.services = (c.api.services || []).concat('StatsService');
    c.policy = c.policy || {};
    c.policy.levels = c.policy.levels || {};
    c.policy.levels['0'] = Object.assign(c.policy.levels['0'] || {}, { statsUserUplink: true, statsUserDownlink: true });
    c.policy.system = Object.assign(c.policy.system || {}, { statsInboundUplink: true, statsInboundDownlink: true, statsOutboundUplink: true, statsOutboundDownlink: true });
    changed();
    renderNav();
    renderEditor();
    U.toast(t('已开启 stats + API + 统计策略'));
  }

  /* ---------------- 观测 ---------------- */
  RENDER.observatory = function (ed) {
    ed.appendChild(secHead(t('观测 Observatory'), t('为负载均衡 leastPing / leastLoad 提供出站延迟探测。')));
    const a = card(t('observatory（后台连接观测）'), toggleSection('observatory', t('启用'), { subjectSelector: ['proxy'], probeUrl: 'https://www.google.com/generate_204', probeInterval: '1m' }));
    if (st.cfg.observatory) XG.form.render(a, st.cfg.observatory, S.observatory, mkCtx('top'));
    ed.appendChild(a);
    const b = card(
      t('burstObservatory（突发连接观测）'),
      toggleSection('burstObservatory', t('启用'), { subjectSelector: ['proxy'], pingConfig: { destination: 'https://connectivitycheck.gstatic.com/generate_204', interval: '1m', sampling: 3, timeout: '5s' } })
    );
    if (st.cfg.burstObservatory) XG.form.render(b, st.cfg.burstObservatory, S.burstObservatory, mkCtx('top'));
    ed.appendChild(b);
  };

  /* ---------------- FakeDNS ---------------- */
  RENDER.fakedns = function (ed) {
    ed.appendChild(
      secHead('FakeDNS', t('为域名分配虚假 IP 以便透明代理时还原域名；DNS servers 中需加入 "fakedns"，入站嗅探 destOverride 需包含 fakedns。'), toggleSection('fakedns', t('启用'), [{ ipPool: '198.18.0.0/15', poolSize: 65535 }]))
    );
    if (!st.cfg.fakedns) return ed.appendChild(h('div', { class: 'empty big' }, t('未启用 FakeDNS。')));
    const wrap = { _list: st.cfg.fakedns };
    const ctx = mkCtx('top');
    const base = ctx.onChange;
    ctx.onChange = () => {
      st.cfg.fakedns = wrap._list || [];
      base();
    };
    const c = card(null);
    XG.form.render(c, wrap, S.fakedns, ctx);
    ed.appendChild(c);
  };

  /* ---------------- 高级 ---------------- */
  RENDER.advanced = function (ed) {
    ed.appendChild(secHead(t('高级 / 原始 JSON'), t('直接编辑完整配置（内部格式），或设置版本限制。')));
    const v = card(t('版本限制 version'), toggleSection('version', t('启用（需 Xray 25.8.3+）'), { min: '25.8.3' }));
    if (st.cfg.version) XG.form.render(v, st.cfg.version, S.version, mkCtx('top'));
    ed.appendChild(v);

    const ta = h('textarea', { class: 'mono json-edit', rows: 30, spellcheck: 'false', value: JSON.stringify(st.cfg, null, 2) });
    ed.appendChild(
      card(
        t('完整配置（内部格式）'),
        h('div', { class: 'fhelp' }, t('可粘贴任意风格的完整配置，应用时自动规范化。未在表单中提供的字段（如 env、geodata、reverse）也可在此编辑，会原样输出。')),
        ta,
        h(
          'div',
          { class: 'row-actions' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => {
            try {
              setCfg(D.normConfig(U.parseJSON(ta.value)), t('已应用'));
            } catch (e) {
              U.toast(t('JSON 错误：') + e.message, 'err');
            }
          } }, t('应用')),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => U.download('xray-studio-internal.json', JSON.stringify(st.cfg, null, 2)) }, t('下载内部格式')),
          confirmBtn(t('清空为空白配置'), () => setCfg(T.blank(), t('已重置')), 'danger')
        )
      )
    );
  };

  /* ---------------- 工具 ---------------- */
  RENDER.tools = function (ed) {
    ed.appendChild(secHead(t('工具 / 密钥生成'), t('所有密钥均在浏览器本地生成（WebCrypto 随机数），不会上传。')));
    const grid = h('div', { class: 'tool-grid' });
    const out = (label, value) =>
      h('div', { class: 'tout' }, h('span', null, label), h('code', null, value), h('button', { class: 'mini', type: 'button', onclick: () => U.copy(value, label) }, t('复制')));
    const tool = (title, desc, gen) => {
      const res = h('div', { class: 'tres' });
      const run = () => {
        res.innerHTML = '';
        gen(res, out);
      };
      run();
      return h('div', { class: 'tool card' }, h('h2', null, title, h('button', { class: 'mini accent', type: 'button', onclick: run }, t('重新生成'))), desc ? h('p', { class: 'fhelp' }, desc) : null, res);
    };
    grid.appendChild(tool('UUID', t('VLESS / VMess 用户 ID'), (r, o) => r.append(o('UUID', C.uuid()))));
    grid.appendChild(
      tool(t('REALITY 密钥对（xray x25519）'), t('服务端填 privateKey，客户端填 password（publicKey）'), (r, o) => {
        const k = C.xrayKeys();
        r.append(o('PrivateKey', k.privateKey), o('Password (PublicKey)', k.password));
      })
    );
    grid.appendChild(tool('REALITY shortIds', t('十六进制，偶数长度，最长 16 位'), (r, o) => C.shortIds().forEach((s, i) => r.append(o('shortId ' + (i + 1), s)))));
    grid.appendChild(
      tool(t('VLESS Encryption（X25519）'), t('服务端 decryption 与客户端 encryption 成对使用'), (r, o) => {
        const k = C.vlessEnc('native');
        r.append(o(t('decryption（服务端）'), k.decryption), o(t('encryption（客户端）'), k.encryption));
      })
    );
    grid.appendChild(
      tool(t('WireGuard 密钥对'), t('标准 base64'), (r, o) => {
        const k = C.wgKeys();
        r.append(o('PrivateKey', k.secretKey), o('PublicKey', k.publicKey));
      })
    );
    grid.appendChild(
      tool(t('Shadowsocks 2022 密钥'), t('aes-128-gcm 用 16 字节；aes-256-gcm / chacha20 用 32 字节'), (r, o) => {
        r.append(o(t('16 字节'), C.ssKey('2022-blake3-aes-128-gcm')), o(t('32 字节'), C.ssKey('2022-blake3-aes-256-gcm')));
      })
    );
    grid.appendChild(tool(t('ML-DSA-65 种子'), t('REALITY mldsa65Seed；客户端验证公钥需 xray mldsa65 -i <seed>'), (r, o) => r.append(o('Seed', C.mldsaSeed()))));
    grid.appendChild(
      tool(t('随机密码 / 路径'), null, (r, o) => {
        r.append(o(t('密码 16B'), C.password(16)), o(t('密码 32B'), C.password(32)), o(t('路径'), C.randPath()));
      })
    );
    ed.appendChild(grid);

    // 公钥推导
    const pin = h('input', { class: 'mono', placeholder: t('粘贴私钥（REALITY base64url 或 WireGuard base64）'), spellcheck: 'false' });
    const pres = h('div', { class: 'tres' });
    pin.oninput = () => {
      pres.innerHTML = '';
      const v = pin.value.trim();
      if (!v) return;
      const a = C.xrayPub(v), b = C.wgPub(v);
      if (!a) return pres.appendChild(h('div', { class: 'issue error' }, t('无效的 32 字节密钥')));
      pres.append(
        h('div', { class: 'tout' }, h('span', null, t('Xray 格式公钥')), h('code', null, a), h('button', { class: 'mini', type: 'button', onclick: () => U.copy(a, t('公钥')) }, t('复制'))),
        h('div', { class: 'tout' }, h('span', null, t('WireGuard 格式公钥')), h('code', null, b), h('button', { class: 'mini', type: 'button', onclick: () => U.copy(b, t('公钥')) }, t('复制')))
      );
    };
    ed.appendChild(card(t('由私钥推导公钥'), pin, pres));

    // 链接解析
    const lin = h('textarea', { class: 'mono', rows: 3, placeholder: t('粘贴分享链接，查看解析结果与对应出站 JSON'), spellcheck: 'false' });
    const lres = h('pre', { class: 'code small' });
    lin.oninput = () => {
      const v = lin.value.trim();
      if (!v) return (lres.textContent = '');
      try {
        lres.innerHTML = U.hlJSON(JSON.stringify(D.exportOutbound(L.toOutbound(L.parseLink(v)), st.meta.dialect), null, 2));
      } catch (e) {
        lres.textContent = t('解析失败：') + e.message;
      }
    };
    ed.appendChild(card(t('分享链接 → 出站 JSON'), lin, lres));
  };

  /* ---------------- 预览 ---------------- */
  function currentView() {
    const c = st.cfg;
    const dl = st.meta.dialect;
    if (st.ui.pv === 'item') {
      switch (st.ui.sec) {
        case 'inbounds':
          return c.inbounds && c.inbounds[st.ui.inSel] ? D.exportInbound(c.inbounds[st.ui.inSel], dl) : {};
        case 'outbounds':
          return c.outbounds && c.outbounds[st.ui.outSel] ? D.exportOutbound(c.outbounds[st.ui.outSel], dl) : {};
        case 'routing':
        case 'dns':
        case 'log':
        case 'policy':
        case 'fakedns':
        case 'version': {
          const full = D.exportConfig(c, dl);
          return { [st.ui.sec]: full[st.ui.sec] };
        }
        case 'api': {
          const full = D.exportConfig(c, dl);
          return { api: full.api, stats: full.stats, metrics: full.metrics };
        }
        case 'observatory': {
          const full = D.exportConfig(c, dl);
          return { observatory: full.observatory, burstObservatory: full.burstObservatory };
        }
        default:
          break;
      }
    }
    return D.exportConfig(c, dl);
  }
  function fullText() {
    return JSON.stringify(D.exportConfig(st.cfg, st.meta.dialect), null, 2);
  }
  function setMeta(parts) {
    const m = $('#pv-meta');
    m.innerHTML = '';
    parts.forEach((x) => m.appendChild(h('span', null, x)));
  }
  // 预览按行渲染：带行号，并标出与上一次相比发生变化的行
  let prevLines = null, prevKey = '';
  function paintCode(code, txt, key) {
    const raw = txt.split('\n');
    const html = U.hlJSON(txt).split('\n');
    let a = -1, b = -2;
    if (prevLines && prevKey === key) {
      let s0 = 0;
      while (s0 < raw.length && s0 < prevLines.length && raw[s0] === prevLines[s0]) s0++;
      if (s0 < raw.length || raw.length !== prevLines.length) {
        let e = 0;
        while (e < raw.length - s0 && e < prevLines.length - s0 && raw[raw.length - 1 - e] === prevLines[prevLines.length - 1 - e]) e++;
        a = s0;
        b = raw.length - 1 - e;
        if (b - a > 120) b = a - 1; // 大范围变化（如整体替换）不标记
      }
    }
    prevLines = raw;
    prevKey = key;
    code.innerHTML = html.map((l, i) => '<span class="ln' + (i >= a && i <= b ? ' chg' : '') + '">' + l + '</span>').join('');
    const first = code.querySelector('.ln.chg');
    const box = code.parentElement;
    if (first && box && !document.body.classList.contains('nopv')) {
      const r = first.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (r.top < br.top || r.bottom > br.bottom) box.scrollTop += r.top - br.top - br.height / 3;
    }
  }
  function renderPreview() {
    const issues = V.check(st.cfg, st.meta);
    const errs = issues.filter((x) => x.lv === 'error').length;
    const badge = $('#issue-count');
    badge.textContent = issues.length;
    badge.className = 'badge' + (errs ? ' err' : issues.length ? ' warn' : ' ok');
    document.querySelectorAll('#pv-mode button').forEach((b) => b.classList.toggle('active', b.dataset.v === st.ui.pv));
    const code = $('#pv-code');
    const box = $('#pv-issues');
    if (st.ui.pv === 'issues') {
      code.classList.add('hidden');
      box.classList.remove('hidden');
      box.innerHTML = '';
      if (!issues.length) box.appendChild(h('div', { class: 'issue ok' }, t('未发现问题')));
      issues.forEach((x) =>
        box.appendChild(
          h(
            'button',
            { class: 'issue ' + x.lv, type: 'button', onclick: () => x.nav && go(x.nav[0], x.nav[1]) },
            h('span', { class: 'lv' }, x.lv === 'error' ? t('错误') : x.lv === 'warn' ? t('警告') : t('提示')),
            h('b', null, x.where),
            h('span', null, x.msg)
          )
        )
      );
      setMeta([t('{0} 个错误', errs), t('{0} 个警告', issues.length - errs)]);
      return;
    }
    code.classList.remove('hidden');
    box.classList.add('hidden');
    const obj = currentView();
    const txt = JSON.stringify(obj, null, 2);
    paintCode(code, txt, [st.ui.pv, st.ui.sec, st.ui.inSel, st.ui.outSel, st.meta.dialect].join('|'));
    code.dataset.raw = txt;
    setMeta([t('{0} 行', txt.split('\n').length), (new Blob([txt]).size / 1024).toFixed(1) + ' KB', st.meta.dialect === 'new' ? t('最新文档') : t('经典兼容')]);
  }
  const schedulePreview = U.debounce(renderPreview, 120);

  /* ---------------- 顶栏 ---------------- */
  function initTop() {
    XG.applyStatic();
    const lseg = $('#lang');
    const lupd = () => lseg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === XG.lang()));
    lseg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.dataset.v === XG.lang()) return;
      XG.setLang(b.dataset.v);
      lupd();
      renderNav();
      renderEditor();
      renderPreview();
    });
    lupd();
    const seg = $('#dialect');
    const upd = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === st.meta.dialect));
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      st.meta.dialect = b.dataset.v;
      upd();
      changed();
      renderEditor();
      renderPreview();
      U.toast(b.dataset.v === 'new' ? t('输出：最新文档风格') : t('输出：经典兼容风格（3x-ui / 旧版）'));
    });
    upd();
    const host = $('#host');
    host.value = st.meta.host || '';
    host.addEventListener('input', () => {
      st.meta.host = host.value.trim();
      save();
    });
    host.addEventListener('change', () => {
      if (['inbounds'].includes(st.ui.sec)) renderEditor();
    });
    $('#btn-copy').onclick = () => U.copy(fullText(), 'config.json');
    $('#btn-download').onclick = () => {
      const errs = V.check(st.cfg, st.meta).filter((x) => x.lv === 'error').length;
      U.download('config.json', fullText());
      if (errs) U.toast(t('已下载（注意：存在 {0} 个错误，见「检查」）', errs), 'err');
    };
    const applyPv = () => {
      document.body.classList.toggle('nopv', !!st.ui.hidePv);
      $('#btn-toggle-preview').setAttribute('aria-pressed', String(!st.ui.hidePv));
    };
    $('#btn-toggle-preview').onclick = () => {
      st.ui.hidePv = !st.ui.hidePv;
      applyPv();
      save();
    };
    applyPv();
    $('#pv-mode').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      st.ui.pv = b.dataset.v;
      save();
      renderPreview();
    });
    $('#pv-code').addEventListener('dblclick', () => U.copy($('#pv-code').dataset.raw || '', t('预览内容')));
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        $('#btn-download').click();
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  load();
  initTop();
  renderNav();
  renderEditor(true);
  renderPreview();
  XG.app = { st, go, renderEditor, renderPreview };
})(window.XG);
