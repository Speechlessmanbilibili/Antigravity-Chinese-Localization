'use strict';

/**
 * 个人 Fork 中文排版增强模块回归测试
 *
 * 验证内容：
 * 1. 组装后的注入脚本仍保留原有引擎头部与尾部标记，不影响主翻译 IIFE 导出；
 * 2. 在完整 DOM 环境中幂等注入样式表，设置文档语言为 zh-CN；
 * 3. 对界面与对话输入框开启 text-spacing-trim: trim-start、text-autospace: normal 与 font-kerning: normal；
 * 4. 仅排除代码、终端与数学公式语义区域，未将输入框误排除；
 * 5. 在无 createElement 的极简测试沙箱中静默降级不抛错。
 */

const assert = require('assert');
const vm = require('vm');
const { getInjectionCode, loadTranslatorSandbox } = require('./helpers/translator-loader');

console.log('=== 开始个人 Fork 中文排版增强回归测试 ===\n');

let passed = 0;
let total = 0;

function check(desc, actual, expected) {
  total++;
  try {
    assert.deepStrictEqual(actual, expected);
    console.log(`PASS [${total}]: ${desc}`);
    passed++;
  } catch (err) {
    console.error(`FAIL [${total}]: ${desc}`);
    console.error('   期望:', expected);
    console.error('   实际:', actual);
  }
}

const injectionCode = getInjectionCode();

// 1. 标记与组装边界检查
check(
  '头部保持标准引擎起始标记',
  injectionCode.startsWith('// Antigravity 2.0 Chinese Localization Engine'),
  true
);
check(
  '尾部保持标准引擎结束标记',
  injectionCode.endsWith('// Antigravity 2.0 Chinese Localization Engine End'),
  true
);
check(
  '包含个人中文排版样式标识',
  injectionCode.includes('agy-personal-typography'),
  true
);

// 2. 极简沙箱兼容性与主翻译导出不受影响
const { translateString } = loadTranslatorSandbox();
check('极简沙箱中主翻译函数正常可用', translateString('Settings'), '设置');

// 3. 完整模拟 DOM 环境下验证 lang、样式内容与幂等性
const appendedStyles = [];
const domListeners = {};
let observedLangCallback = null;

const fakeHead = {
  appendChild(el) {
    appendedStyles.push(el);
    return el;
  },
};

const fakeDocumentElement = {
  lang: 'en',
  appendChild(el) {
    appendedStyles.push(el);
    return el;
  },
};

const fakeDocument = {
  readyState: 'loading',
  head: fakeHead,
  body: null,
  documentElement: fakeDocumentElement,
  createElement(tag) {
    return { tagName: tag.toUpperCase(), id: '', textContent: '' };
  },
  getElementById(id) {
    return appendedStyles.find((el) => el.id === id) || null;
  },
  addEventListener(event, fn) {
    domListeners[event] = domListeners[event] || [];
    domListeners[event].push(fn);
  },
  querySelectorAll() {
    return [];
  },
};

const richSandbox = {
  globalThis: {},
  console,
  setTimeout: () => 0,
  clearTimeout: () => {},
  queueMicrotask: (fn) => fn(),
  requestAnimationFrame: (fn) => fn(),
  Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_FRAGMENT_NODE: 11 },
  Element: { prototype: {} },
  HTMLElement: function HTMLElement() {},
  ShadowRoot: function ShadowRoot() {},
  MutationObserver: class {
    constructor(cb) {
      this._cb = cb;
    }
    observe(target, opts) {
      if (target === fakeDocumentElement && opts && opts.attributeFilter && opts.attributeFilter.includes('lang')) {
        observedLangCallback = this._cb;
      }
    }
    disconnect() {}
  },
  document: fakeDocument,
  window: {
    addEventListener: () => {},
    getComputedStyle: () => ({ position: 'static', display: 'block', visibility: 'visible' }),
  },
  history: { pushState: () => {}, replaceState: () => {} },
};
richSandbox.globalThis = richSandbox;

vm.createContext(richSandbox);
vm.runInContext(injectionCode, richSandbox);

check('文档根节点 lang 已切换为 zh-CN', fakeDocumentElement.lang, 'zh-CN');
check('首次执行仅挂载 1 个样式节点', appendedStyles.length, 1);
check('样式节点 ID 正确', appendedStyles[0].id, 'agy-personal-typography');

// 模拟 DOMContentLoaded 与重复触发，校验幂等不重复插入
if (domListeners.DOMContentLoaded) {
  for (const fn of domListeners.DOMContentLoaded) fn();
}
check('DOMContentLoaded 后仍仅存在 1 个样式节点', appendedStyles.length, 1);

// 模拟上游框架将 lang 重置为 en 后自动拉回 zh-CN
fakeDocumentElement.lang = 'en';
if (typeof observedLangCallback === 'function') {
  observedLangCallback();
}
check('根节点 lang 被重置后自动恢复为 zh-CN', fakeDocumentElement.lang, 'zh-CN');

// 4. 校验 CSS 规则与代码语义排除边界
const css = appendedStyles[0].textContent;
check('启用 text-spacing-trim: trim-start', css.includes('text-spacing-trim: trim-start;'), true);
check('启用 text-autospace: normal', css.includes('text-autospace: normal;'), true);
check('启用 font-kerning: normal', css.includes('font-kerning: normal;'), true);

const splitIdx = css.indexOf('code,');
const enablePart = css.slice(0, splitIdx);
const excludePart = css.slice(splitIdx);

check(
  '启用区块包含聊天输入框、表单控件、对话框与伪元素',
  enablePart.includes('textarea') &&
  enablePart.includes('[contenteditable="true"]') &&
  enablePart.includes('select') &&
  enablePart.includes('option') &&
  enablePart.includes('dialog') &&
  enablePart.includes('::placeholder') &&
  enablePart.includes('::before') &&
  enablePart.includes('::after'),
  true
);
check('排除区块包含 code / pre / kbd 及其伪元素与 monaco / xterm / katex',
  excludePart.includes('code,') &&
  excludePart.includes('code::before') &&
  excludePart.includes('pre,') &&
  excludePart.includes('pre::before') &&
  excludePart.includes('kbd::before') &&
  excludePart.includes('.monaco-editor') &&
  excludePart.includes('.xterm') &&
  excludePart.includes('.katex'),
  true
);
check('排除区块未包含 textarea 或 contenteditable',
  !excludePart.includes('textarea') && !excludePart.includes('contenteditable') && !excludePart.includes('input'),
  true
);
check('排除区块显式关闭标点挤压与自动间距',
  excludePart.includes('text-spacing-trim: space-all;') && excludePart.includes('text-autospace: no-autospace;'),
  true
);

console.log(`\n=== 个人中文排版增强测试结果: ${passed}/${total} 通过 ===`);
if (passed !== total) {
  console.error('❌ 个人中文排版增强测试存在失败用例');
  process.exit(1);
}
console.log('✅ 个人中文排版增强测试全部通过');
