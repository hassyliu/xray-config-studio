/* 通用工具：路径读写、DOM 构建、复制下载、JSON 高亮 */
window.XG = window.XG || {};
(function (XG) {
  'use strict';
  const U = (XG.U = {});

  U.isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  U.clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  U.get = function (o, p) {
    if (!p) return o;
    for (const k of p.split('.')) {
      if (o == null) return undefined;
      o = o[k];
    }
    return o;
  };

  // 设置值；v 为 undefined 时删除并逐级清理空对象
  U.set = function (o, p, v) {
    const ks = p.split('.');
    const stack = [];
    let cur = o;
    for (let i = 0; i < ks.length - 1; i++) {
      const k = ks[i];
      if (!U.isObj(cur[k])) {
        if (v === undefined) return;
        cur[k] = {};
      }
      stack.push([cur, k]);
      cur = cur[k];
    }
    const last = ks[ks.length - 1];
    if (v === undefined) {
      delete cur[last];
      for (let i = stack.length - 1; i >= 0; i--) {
        const [par, k] = stack[i];
        if (U.isObj(par[k]) && Object.keys(par[k]).length === 0) delete par[k];
        else break;
      }
    } else cur[last] = v;
  };

  U.rename = function (o, a, b) {
    if (!(U.isObj(o) && a in o && !(b in o))) return;
    // 保持键顺序：重建对象
    const entries = Object.entries(o);
    entries.forEach(([k]) => delete o[k]);
    entries.forEach(([k, v]) => (o[k === a ? b : k] = v));
  };

  U.reorder = function (obj, keys) {
    if (!U.isObj(obj)) return obj;
    const out = {};
    for (const k of keys) if (k in obj) out[k] = obj[k];
    for (const k of Object.keys(obj)) if (!(k in out)) out[k] = obj[k];
    return out;
  };

  U.h = function (tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  };

  U.debounce = function (fn, ms) {
    let t;
    return function (...a) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, a), ms);
    };
  };

  U.esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let toastTimer;
  U.toast = function (msg, type) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show ' + (type || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = 'toast'), 2200);
  };

  U.copy = function (text, label) {
    const done = () => U.toast((label || XG.t('内容')) + XG.t(' 已复制'));
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, () => fallback());
    } else fallback();
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch (e) {
        U.toast(XG.t('复制失败，请手动复制'), 'err');
      }
      ta.remove();
    }
  };

  U.download = function (name, text) {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  };

  U.hlJSON = function (str) {
    return U.esc(str).replace(
      /(&quot;(?:\\u[a-fA-F0-9]{4}|\\[^u]|(?!&quot;).)*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (m, s, colon, lit, num) => {
        if (s) return colon ? `<span class="j-k">${s}</span>${colon}` : `<span class="j-s">${s}</span>`;
        if (lit) return `<span class="j-l">${lit}</span>`;
        return `<span class="j-n">${num}</span>`;
      }
    );
  };

  // 去除 JSON 注释（Xray 支持带注释的 JSON）与尾随逗号
  U.stripJsonComments = function (s) {
    let out = '';
    let inStr = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      const n = s[i + 1];
      if (inStr) {
        out += c;
        if (c === '\\') {
          out += n;
          i++;
        } else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') {
        inStr = true;
        out += c;
      } else if (c === '/' && n === '/') {
        while (i < s.length && s[i] !== '\n') i++;
        out += '\n';
      } else if (c === '/' && n === '*') {
        i += 2;
        while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++;
        i++;
      } else if (c === '#' && /(^|\n)\s*$/.test(out)) {
        while (i < s.length && s[i] !== '\n') i++;
        out += '\n';
      } else out += c;
    }
    return out.replace(/,(\s*[}\]])/g, '$1');
  };

  U.parseJSON = (s) => JSON.parse(U.stripJsonComments(s));

  U.uniqTag = function (base, used) {
    if (!used.includes(base)) return base;
    for (let i = 2; ; i++) if (!used.includes(base + '-' + i)) return base + '-' + i;
  };

  U.randPort = () => 10000 + Math.floor(Math.random() * 50000);
})(window.XG);
