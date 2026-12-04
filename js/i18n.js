/* 国际化：源文本为中文，t() 在英文模式下查字典；支持 {0} {1} 占位 */
window.XG = window.XG || {};
(function (XG) {
  'use strict';
  const KEY = 'xray-config-studio.lang';
  const I = (XG.I18N = XG.I18N || { en: {}, zh: {} });
  let lang = 'zh';
  try {
    lang = localStorage.getItem(KEY) || (/^zh/i.test(navigator.language || '') ? 'zh' : 'en');
  } catch (e) {
    /* 无存储时使用默认 */
  }
  const CJK = /[　-〿一-鿿＀-￯]/;

  const fill = (s, args) => (args.length ? String(s).replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? args[i] : m)) : s);

  // 未收录的 "中文 key" 形式标签，在英文模式下回退为其中的英文部分
  function fallback(s) {
    if (!CJK.test(s)) return s;
    const ascii = s
      .replace(/[　-〿一-鿿＀-￯]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return /[a-zA-Z]{2,}/.test(ascii) ? ascii : s;
  }

  XG.t = function (s, ...args) {
    if (s == null) return s;
    if (typeof s !== 'string') return s;
    if (s.startsWith('__')) return fill((lang === 'en' ? I.en[s] : I.zh[s]) || s, args);
    if (lang !== 'en') return fill(s, args);
    const v = I.en[s];
    return fill(v !== undefined ? v : fallback(s), args);
  };
  XG.lang = () => lang;
  XG.setLang = function (l) {
    lang = l === 'en' ? 'en' : 'zh';
    try {
      localStorage.setItem(KEY, lang);
    } catch (e) {
      /* 忽略 */
    }
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    XG.applyStatic();
  };
  // 静态 HTML：data-i18n（文本）、data-i18n-ph（占位）、data-i18n-title（提示）
  XG.applyStatic = function () {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      if (!el.dataset.src) el.dataset.src = el.textContent;
      el.textContent = XG.t(el.dataset.src);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = XG.t(el.dataset.i18nPh)));
    document.querySelectorAll('[data-i18n-title]').forEach((el) => (el.title = XG.t(el.dataset.i18nTitle)));
    document.title = XG.t('Xray 配置生成器');
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  };
})(window.XG);
