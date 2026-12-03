'use strict';

/**
 * 个人分支打包期排版变换模块：
 * 1. 仅在打包生成 app.asar.ready 时移除静态词典、动态模板输出与内联 HTML 中“汉字与字母或数字之间”的单个半角空格，
 *    将中西文间距交给 Chromium 的 CSS text-autospace: normal 自动排版；
 * 2. 严格保留符号边界（如 /browser、.gitignore、@drive:、100% 的、600,000+ 真实、·、—、+、`）、
 *    纯西文与单位空格（如 64 KB、20 MB）及中中分隔空格（如 正在运行 采集……）；
 * 3. 为 8 个不经由 preload.js 的独立内联 HTML 页面注入 lang="zh-CN" 与全域中文排版增强样式；
 * 4. 严格不改动 Electron 原生菜单、托盘与系统对话框脚本，避免原生控件因不支持 text-autospace 而挤成一团。
 */

const { buildDomTranslatorInjection, dictionary, coreWords } = require('./build-injection');

const START_MARKER = '// Antigravity 2.0 Chinese Localization Engine Enhanced';
const END_MARKER = '// Antigravity 2.0 Chinese Localization Engine End';
const PACK_COMPACT_FLAG_OFF = 'const __AGY_PACK_AUTOSPACE_COMPACT__ = false;';
const PACK_COMPACT_FLAG_ON = 'const __AGY_PACK_AUTOSPACE_COMPACT__ = true;';

// 需要同步注入 lang="zh-CN"、text-autospace 样式与去除手动中西文空格的独立内联 HTML 模块（相对于 extracted/）
const INLINE_HTML_TARGETS = new Set([
  'dist/provisionSplash.js',
  'dist/loadingOverlay.js',
  'dist/ideInstall/wizardHtml.js',
  'dist/remote/disconnectedPage.js',
  'dist/remote/signInCallback.js',
  'dist/remote/sshPrompts.js',
  'dist/cablev2.js',
  'dist/mcpAppViews.js',
]);

// 无引号单行排版样式，可安全插入单引号、双引号或模板字符串包裹的内联 HTML </style> 之前
const INLINE_HTML_TYPOGRAPHY_CSS =
  ':root,body,button,input,textarea,select,option,dialog,[contenteditable=true],::placeholder,::before,::after{' +
  'text-spacing-trim:trim-start;text-autospace:normal;font-kerning:normal}' +
  'code,code *,code::before,code::after,pre,pre *,pre::before,pre::after,kbd,kbd *,kbd::before,kbd::after,samp,samp *,var,var *{' +
  'text-spacing-trim:space-all;text-autospace:no-autospace;font-feature-settings:normal}';

// 仅移除汉字与拉丁字母或数字之间的单个半角空格，保留符号、单位与中中分隔空格
function stripCjkAsciiSpacing(text) {
  if (typeof text !== 'string' || !text.includes(' ')) {
    return text;
  }
  return text
    .replace(/([\u4e00-\u9fff]) ([A-Za-z0-9])/g, '$1$2')
    .replace(/([A-Za-z0-9]) ([\u4e00-\u9fff])/g, '$1$2');
}

// 对词典对象的所有中文译文值做确定性去空格，不改动原始对象与英文键名
function compactDictionaryObject(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = typeof v === 'string' ? stripCjkAsciiSpacing(v) : v;
  }
  return out;
}

// 生成打包态注入脚本：静态词典已完成去空格且开启打包期动态去空格开关，零静态查表运行时开销
function buildPackedDomTranslatorInjection(customDictionary = dictionary, customCoreWords = coreWords) {
  const compactedDict = compactDictionaryObject(customDictionary);
  const compactedCore = compactDictionaryObject(customCoreWords);
  const assembled = buildDomTranslatorInjection(compactedDict, compactedCore);
  if (!assembled.includes(PACK_COMPACT_FLAG_OFF)) {
    throw new Error('dom-translator.js 缺少打包期自动间距开关常量 __AGY_PACK_AUTOSPACE_COMPACT__');
  }
  return assembled.replace(PACK_COMPACT_FLAG_OFF, PACK_COMPACT_FLAG_ON);
}

// 替换 preload.js / wizardPreload.js 中的内嵌汉化引擎块为打包态版本
function transformPreloadFileForPack(source, packedInjection = buildPackedDomTranslatorInjection()) {
  const startIdx = source.indexOf(START_MARKER);
  const endIdx = startIdx === -1 ? -1 : source.indexOf(END_MARKER, startIdx);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('preload 文件缺少标准汉化引擎起止标记，无法执行打包期替换');
  }
  return source.slice(0, startIdx) + packedInjection + source.slice(endIdx + END_MARKER.length);
}

// 为独立内联 HTML 页面注入简中语言标记、text-autospace 样式并移除汉字与字母或数字间的手动空格
function transformInlineHtmlModule(relPath, source) {
  let out = source;
  // 1. 统一文档根节点语言为 zh-CN
  out = out.replace(/<html\s+lang="en"/gi, '<html lang="zh-CN"');
  out = out.replace(/<html>/gi, '<html lang="zh-CN">');

  // 2. 幂等注入全域中文排版增强样式（位于首个 </style> 之前）
  if (!out.includes('text-autospace:normal')) {
    const closeStyleIdx = out.indexOf('</style>');
    if (closeStyleIdx === -1) {
      throw new Error(`${relPath} 未找到 </style> 标签，无法注入内联排版样式`);
    }
    out = out.slice(0, closeStyleIdx) + INLINE_HTML_TYPOGRAPHY_CSS + out.slice(closeStyleIdx);
  }

  // 3. 移除内联中文文案中汉字与字母或数字之间的单个半角空格（不破坏任何纯 ASCII JS 语法或 HTML 属性）
  out = stripCjkAsciiSpacing(out);
  return out;
}

// 统一文件级打包变换入口：仅处理 preload 与 8 个内联 HTML，原生菜单/托盘/对话框脚本原样保留
function transformExtractedFileForPack(relPath, source, packedInjection) {
  const normalizedRel = String(relPath || '').replace(/\\/g, '/');
  if (normalizedRel === 'dist/preload.js' || normalizedRel === 'dist/ideInstall/wizardPreload.js') {
    return transformPreloadFileForPack(source, packedInjection);
  }
  if (INLINE_HTML_TARGETS.has(normalizedRel)) {
    return transformInlineHtmlModule(normalizedRel, source);
  }
  return source;
}

module.exports = {
  INLINE_HTML_TARGETS,
  INLINE_HTML_TYPOGRAPHY_CSS,
  PACK_COMPACT_FLAG_OFF,
  PACK_COMPACT_FLAG_ON,
  stripCjkAsciiSpacing,
  compactDictionaryObject,
  buildPackedDomTranslatorInjection,
  transformPreloadFileForPack,
  transformInlineHtmlModule,
  transformExtractedFileForPack,
};
