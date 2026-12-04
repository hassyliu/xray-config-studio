/* 通用表单渲染器：根据 schema 字段把对象渲染为可编辑表单，修改直接写回对象 */
(function (XG) {
  'use strict';
  const U = XG.U;
  const t = XG.t;
  const h = U.h;
  const collapsed = new WeakSet();

  const WIDE = ['list', 'json', 'kv', 'objlist', 'checks', 'note', 'group', 'computed'];

  function optList(f, ctx) {
    const o = typeof f.opts === 'function' ? f.opts(ctx) : f.opts || [];
    return o.map((x) => (Array.isArray(x) ? [String(x[0]), t(x[1])] : [String(x), String(x)]));
  }

  function visible(f, root, ctx) {
    if (f.d && f.d !== ctx.dialect) return false;
    if (f.show && !f.show(root, ctx)) return false;
    return true;
  }

  function commit(f, root, ctx, v) {
    U.set(root, f.k, v);
    if (f.onSet) f.onSet(root, v, ctx);
    ctx.onChange();
  }

  function parsePort(s) {
    s = String(s).trim();
    if (s === '') return undefined;
    if (/^-?\d+$/.test(s)) return Number(s);
    return s;
  }

  function render(container, root, fields, ctx) {
    const grid = h('div', { class: 'fgrid' });
    for (const f of fields) {
      const el = fieldEl(f, root, ctx);
      if (el) grid.appendChild(el);
    }
    container.appendChild(grid);
    return grid;
  }

  function label(f) {
    const key = f.k && !f.k.startsWith('_') ? f.k.split('.').pop() : '';
    return h('label', { class: 'flabel', title: f.k || '' }, h('span', null, t(f.label)), key && t(f.label).indexOf(key) < 0 ? h('code', null, key) : null);
  }

  function wrap(f, ctl, root, ctx) {
    const wide = f.wide || WIDE.includes(f.type);
    const gens = (f.gen || []).map(([lb, fn]) =>
      h(
        'button',
        {
          class: 'mini',
          type: 'button',
          onclick: () => {
            const v = fn(root, ctx);
            if (v === undefined) return;
            commit(f, root, ctx, v);
            ctx.rerender();
          },
        },
        t(lb)
      )
    );
    return h(
      'div',
      { class: 'field' + (wide ? ' wide' : '') + ' t-' + f.type },
      h('div', { class: 'fhead' }, label(f), gens.length ? h('div', { class: 'gens' }, gens) : null),
      ctl,
      f.help ? h('div', { class: 'fhelp' }, t(f.help)) : null
    );
  }

  function fieldEl(f, root, ctx) {
    if (!visible(f, root, ctx)) return null;
    if (f.type === 'group') return h('div', { class: 'fgroup' }, h('span', null, t(f.label)), f.help ? h('small', null, t(f.help)) : null);
    if (f.type === 'note') return h('div', { class: 'fnote ' + (f.level || ''), html: t(typeof f.html === 'function' ? f.html(root, ctx) : f.html) });
    if (f.type === 'objlist') return objlist(f, root, ctx);
    if (f.type === 'computed') return computed(f, root, ctx);

    const cur = U.get(root, f.k);
    let ctl;
    const rer = () => f.rerender && ctx.rerender();

    switch (f.type) {
      case 'text':
      case 'port':
      case 'number':
      case 'combo': {
        const listId = f.type === 'combo' ? 'dl-' + Math.random().toString(36).slice(2) : null;
        ctl = h('input', {
          type: f.type === 'number' ? 'number' : 'text',
          value: cur === undefined ? '' : typeof cur === 'object' ? JSON.stringify(cur) : String(cur),
          placeholder: t(f.ph) || (f.def !== undefined ? t('默认 ') + f.def : ''),
          spellcheck: 'false',
          class: f.mono ? 'mono' : null,
          list: listId,
          oninput: (e) => {
            const s = e.target.value;
            let v;
            if (f.type === 'number') v = s === '' ? undefined : Number(s);
            else if (f.type === 'port') v = parsePort(s);
            else v = s === '' ? undefined : s;
            if (typeof v === 'number' && isNaN(v)) return;
            commit(f, root, ctx, v);
          },
          onchange: () => {
            rer();
            if (f.rerenderOnBlur) ctx.rerender();
          },
        });
        if (listId) {
          const dl = h('datalist', { id: listId }, optList(f, ctx).map(([v, lb]) => h('option', { value: v }, lb !== v ? lb : null)));
          ctl = h('div', { class: 'combo' }, ctl, dl);
        }
        break;
      }
      case 'select':
      case 'tri': {
        const opts = f.type === 'tri' ? [['true', 'true'], ['false', 'false']] : optList(f, ctx);
        const s = h('select');
        if (!f.req && !opts.some((o) => o[0] === '')) s.appendChild(h('option', { value: '' }, f.def !== undefined ? t('默认（{0}）', f.def) : t('— 未设置 —')));
        opts.forEach(([v, lb]) => s.appendChild(h('option', { value: v }, lb)));
        const curS = cur === undefined ? '' : String(cur);
        if (curS !== '' && !opts.some((o) => o[0] === curS)) s.appendChild(h('option', { value: curS }, curS + t('（自定义）')));
        s.value = curS;
        s.addEventListener('change', () => {
          let v = s.value;
          if (v === '') v = undefined;
          else if (f.type === 'tri') v = v === 'true';
          else if (f.num) v = Number(v);
          commit(f, root, ctx, v);
          rer();
        });
        ctl = s;
        break;
      }
      case 'bool': {
        const id = 'cb-' + Math.random().toString(36).slice(2);
        const cb = h('input', {
          type: 'checkbox',
          id,
          checked: !!cur,
          onchange: (e) => {
            commit(f, root, ctx, e.target.checked ? true : f.keepFalse ? false : undefined);
            rer();
          },
        });
        const el = h('div', { class: 'field t-bool', title: t(f.help) || f.k }, h('label', { class: 'switch', for: id }, cb, h('span', { class: 'knob' }), h('span', { class: 'swlabel' }, t(f.label))));
        return el;
      }
      case 'list':
      case 'numlist': {
        const arr = Array.isArray(cur) ? cur : cur === undefined ? [] : [cur];
        const isNum = f.type === 'numlist';
        const ta = h(isNum ? 'input' : 'textarea', {
          rows: isNum ? null : Math.max(2, Math.min(10, arr.length + 1)),
          value: isNum ? arr.join(', ') : arr.join('\n'),
          placeholder: t(f.ph) || (isNum ? '' : t('每行一项')),
          spellcheck: 'false',
          class: 'mono',
          oninput: (e) => {
            const parts = e.target.value.split(isNum ? /[\s,]+/ : /\n/).map((x) => x.trim()).filter((x) => x !== '');
            const v = isNum ? parts.map(Number).filter((n) => !isNaN(n)) : parts;
            commit(f, root, ctx, v.length ? v : undefined);
          },
        });
        const sugg = typeof f.sugg === 'function' ? f.sugg(ctx) : f.sugg;
        ctl = h(
          'div',
          null,
          ta,
          sugg && sugg.length
            ? h(
                'div',
                { class: 'chips' },
                sugg.map((s) =>
                  h(
                    'button',
                    {
                      class: 'chip',
                      type: 'button',
                      onclick: () => {
                        const a = (U.get(root, f.k) || []).slice();
                        if (a.includes(s)) return;
                        a.push(s);
                        commit(f, root, ctx, a);
                        ta.value = a.join('\n');
                        ta.rows = Math.max(2, Math.min(10, a.length + 1));
                      },
                    },
                    '+ ' + s
                  )
                )
              )
            : null
        );
        break;
      }
      case 'checks': {
        const opts = optList(f, ctx);
        const arr = Array.isArray(cur) ? cur : [];
        const extra = arr.filter((x) => !opts.some((o) => o[0] === x));
        ctl = h(
          'div',
          { class: 'checks' },
          opts.concat(extra.map((x) => [x, x])).map(([v, lb]) =>
            h(
              'label',
              { class: 'check' },
              h('input', {
                type: 'checkbox',
                checked: arr.includes(v),
                onchange: (e) => {
                  const now = (U.get(root, f.k) || []).filter((x) => x !== v);
                  if (e.target.checked) now.push(v);
                  const order = opts.map((o) => o[0]);
                  now.sort((a, b) => {
                    const ia = order.indexOf(a), ib = order.indexOf(b);
                    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
                  });
                  commit(f, root, ctx, now.length ? now : undefined);
                },
              }),
              h('span', null, lb)
            )
          )
        );
        break;
      }
      case 'json': {
        const txt = cur === undefined ? '' : JSON.stringify(cur, null, 2);
        const ta = h('textarea', {
          class: 'mono',
          rows: Math.max(3, Math.min(16, txt.split('\n').length + 1)),
          value: txt,
          placeholder: t(f.ph) || 'JSON',
          spellcheck: 'false',
          oninput: (e) => {
            const s = e.target.value.trim();
            if (s === '') {
              ta.classList.remove('bad');
              return commit(f, root, ctx, undefined);
            }
            try {
              const v = U.parseJSON(s);
              ta.classList.remove('bad');
              commit(f, root, ctx, v);
            } catch (err) {
              ta.classList.add('bad');
            }
          },
        });
        ctl = ta;
        break;
      }
      case 'kv': {
        const sep = f.sep || ':';
        const obj = U.isObj(cur) ? cur : {};
        const lines = Object.entries(obj).map(([k, v]) => `${k}${sep === '=' ? ' = ' : ': '}${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`);
        const re = sep === '=' ? /^(.+?)\s*=\s*(.*)$/ : /^(.+?)\s*:\s*(.*)$/;
        ctl = h('textarea', {
          class: 'mono',
          rows: Math.max(2, Math.min(10, lines.length + 1)),
          value: lines.join('\n'),
          placeholder: t(f.ph) || t('每行 "键{0} 值"', sep),
          spellcheck: 'false',
          oninput: (e) => {
            const out = {};
            e.target.value.split('\n').forEach((line) => {
              const m = line.trim().match(re);
              if (!m) return;
              const k = m[1].trim();
              let v = m[2].trim();
              if (f.arr === 'always') v = v.split(',').map((x) => x.trim()).filter(Boolean);
              else if (f.arr === 'auto' && v.includes(',')) v = v.split(',').map((x) => x.trim()).filter(Boolean);
              out[k] = v;
            });
            commit(f, root, ctx, Object.keys(out).length ? out : undefined);
          },
        });
        break;
      }
      default:
        ctl = h('div', null, t('未知字段类型 ') + f.type);
    }
    return wrap(f, ctl, root, ctx);
  }

  function computed(f, root, ctx) {
    const code = h('code', { class: 'computed-val' });
    const upd = () => (code.textContent = f.compute(root, ctx));
    upd();
    if (ctx.live) ctx.live.push(upd);
    return h(
      'div',
      { class: 'field wide t-computed' },
      h('div', { class: 'fhead' }, h('label', { class: 'flabel' }, h('span', null, t(f.label))), h('div', { class: 'gens' }, h('button', { class: 'mini', type: 'button', onclick: () => U.copy(code.textContent, t(f.label)) }, t('复制')))),
      code
    );
  }

  function objlist(f, root, ctx) {
    let arr = U.get(root, f.k);
    if (!Array.isArray(arr)) arr = [];
    if (f.strKey) arr.forEach((x, i) => typeof x === 'string' && (arr[i] = { [f.strKey]: x }));

    const setArr = (a) => {
      U.set(root, f.k, a.length ? a : undefined);
      ctx.onChange();
      ctx.rerender();
    };
    const add = () => {
      const a = (U.get(root, f.k) || []).slice();
      a.push(f.item ? f.item(root, ctx) : {});
      setArr(a);
    };
    const presetBtns = (f.presets || []).map(([lb, fn]) =>
      h(
        'button',
        {
          class: 'mini',
          type: 'button',
          onclick: () => {
            const a = (U.get(root, f.k) || []).slice();
            a.push(fn(ctx));
            setArr(a);
          },
        },
        lb
      )
    );

    const box = h(
      'div',
      { class: 'field wide objlist' },
      h(
        'div',
        { class: 'ohead' },
        h('div', { class: 'flabel' }, h('span', null, t(f.label)), h('em', { class: 'count' }, arr.length)),
        h('div', { class: 'gens' }, presetBtns, h('button', { class: 'mini accent', type: 'button', onclick: add }, t('+ 添加')))
      ),
      f.help ? h('div', { class: 'fhelp' }, t(f.help)) : null
    );

    arr.forEach((item, i) => {
      const sub = Object.assign({}, ctx, { parent: root });
      const titleText = h('b');
      const upTitle = () => (titleText.textContent = f.title ? f.title(item, i, ctx) || '' : '');
      upTitle();
      if (ctx.live) ctx.live.push(upTitle);
      const body = h('div', { class: 'obody' });
      const isCol = collapsed.has(item);
      const card = h(
        'div',
        { class: 'oitem' + (isCol ? ' collapsed' : '') },
        h(
          'div',
          {
            class: 'otop',
            onclick: (e) => {
              if (e.target.closest('button')) return;
              if (collapsed.has(item)) collapsed.delete(item);
              else collapsed.add(item);
              card.classList.toggle('collapsed');
            },
          },
          h('span', { class: 'caret' }, '▾'),
          h('span', { class: 'oidx' }, '#' + (i + 1)),
          titleText,
          h(
            'div',
            { class: 'oacts' },
            h('button', { class: 'ico', type: 'button', title: t('上移'), 'aria-label': t('上移'), disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
            h('button', { class: 'ico', type: 'button', title: t('下移'), 'aria-label': t('下移'), disabled: i === arr.length - 1, onclick: () => move(i, 1) }, '↓'),
            h('button', { class: 'ico', type: 'button', title: t('复制'), 'aria-label': t('复制'), onclick: () => dup(i) }, '⧉'),
            h('button', { class: 'ico danger', type: 'button', title: t('删除'), 'aria-label': t('删除'), onclick: () => del(i) }, '✕')
          )
        ),
        body
      );
      render(body, item, f.fields, sub);
      box.appendChild(card);
    });
    if (!arr.length) box.appendChild(h('div', { class: 'empty' }, t('暂无条目')));

    function move(i, d) {
      const a = (U.get(root, f.k) || []).slice();
      const j = i + d;
      if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]];
      setArr(a);
    }
    function dup(i) {
      const a = (U.get(root, f.k) || []).slice();
      a.splice(i + 1, 0, U.clone(a[i]));
      setArr(a);
    }
    function del(i) {
      const a = (U.get(root, f.k) || []).slice();
      a.splice(i, 1);
      setArr(a);
    }
    return box;
  }

  XG.form = { render, fieldEl, parsePort };
})(window.XG);
