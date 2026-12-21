'use strict';

const fs = require('fs');
const path = require('path');
const { dictionary, coreWords } = require('./dictionary');

const DOM_TRANSLATOR_SOURCE_PATH = path.join(__dirname, 'dom-translator.js');
// 个人 Fork 中文排版增强模块路径（位于头部标记之后、主翻译 IIFE 之前组装，确保兼容测试沙箱导出）
const PERSONAL_TYPOGRAPHY_SOURCE_PATH = path.join(__dirname, 'personal-typography.js');
// 个人 Fork 用户消息气泡 LaTeX 数学公式渲染模块与纯 JS KaTeX 资产路径（仅打包期注入主窗口 preload.js）
const PERSONAL_USER_LATEX_SOURCE_PATH = path.join(__dirname, 'personal-user-latex.js');
const KATEX_RUNTIME_PATH = path.join(__dirname, 'vendor', 'katex', 'katex.min.js');
const KATEX_CSS_PATH = path.join(__dirname, 'vendor', 'katex', 'katex.min.css');
const USER_LATEX_START_MARKER = '// Antigravity Personal User Message LaTeX Renderer Start';
const USER_LATEX_END_MARKER = '// Antigravity Personal User Message LaTeX Renderer End';

/**
 * Assemble the self-contained browser preload IIFE payload from pure JS source
 * (`src/dom-translator.js`) and JSON-serialized dictionaries (`src/dictionary.js`).
 * Uses functional replacement callbacks to prevent `$` pattern corruption.
 */
function buildDomTranslatorInjection(customDictionary = dictionary, customCoreWords = coreWords) {
  const templateSource = fs.readFileSync(DOM_TRANSLATOR_SOURCE_PATH, 'utf8').replace(/\r\n?/g, '\n');
  const dictJson = JSON.stringify(customDictionary, null, 4);
  const coreJson = JSON.stringify(customCoreWords, null, 4);

  if (!templateSource.includes('/* __AGY_DICTIONARY__ */ {}')) {
    throw new Error('dom-translator.js missing /* __AGY_DICTIONARY__ */ {} placeholder');
  }
  if (!templateSource.includes('/* __AGY_CORE_WORDS__ */ {}')) {
    throw new Error('dom-translator.js missing /* __AGY_CORE_WORDS__ */ {} placeholder');
  }

  let assembled = templateSource
    .replace('/* __AGY_DICTIONARY__ */ {}', () => dictJson)
    .replace('/* __AGY_CORE_WORDS__ */ {}', () => coreJson)
    .trim();

  // 将个人中文排版增强模块前置拼入头部标记之后，使主窗口、向导与子框架一并生效
  if (fs.existsSync(PERSONAL_TYPOGRAPHY_SOURCE_PATH)) {
    const typographySource = fs.readFileSync(PERSONAL_TYPOGRAPHY_SOURCE_PATH, 'utf8').replace(/\r\n?/g, '\n').trim();
    const firstNewlineIdx = assembled.indexOf('\n');
    if (firstNewlineIdx !== -1 && typographySource) {
      assembled = assembled.slice(0, firstNewlineIdx + 1) + typographySource + '\n' + assembled.slice(firstNewlineIdx + 1);
    }
  }

  return assembled;
}

/**
 * 组装自包含的用户消息气泡 LaTeX 渲染脚本（内联纯 JS 版 KaTeX 与对齐官方字体源的样式表），
 * 全程采用函数回调替换防止 `$&`、`$$` 等模式字符损坏运行时代码，并强制归一化为纯 LF。
 */
function buildPersonalUserLatexInjection() {
  const templateSource = fs.readFileSync(PERSONAL_USER_LATEX_SOURCE_PATH, 'utf8').replace(/\r\n?/g, '\n');
  const katexRuntime = fs.readFileSync(KATEX_RUNTIME_PATH, 'utf8').replace(/\r\n?/g, '\n').trim();
  const katexCss = fs.readFileSync(KATEX_CSS_PATH, 'utf8').replace(/\r\n?/g, '\n').trim();

  if (!templateSource.includes('/* __AGY_KATEX_RUNTIME__ */')) {
    throw new Error('personal-user-latex.js missing /* __AGY_KATEX_RUNTIME__ */ placeholder');
  }
  if (!templateSource.includes("/* __AGY_KATEX_CSS__ */ ''")) {
    throw new Error("personal-user-latex.js missing /* __AGY_KATEX_CSS__ */ '' placeholder");
  }

  return templateSource
    .replace("/* __AGY_KATEX_CSS__ */ ''", () => JSON.stringify(katexCss))
    .replace('/* __AGY_KATEX_RUNTIME__ */', () => katexRuntime)
    .trim();
}

const DOM_TRANSLATOR_INJECTION = buildDomTranslatorInjection();

module.exports = {
  buildDomTranslatorInjection,
  buildPersonalUserLatexInjection,
  DOM_TRANSLATOR_INJECTION,
  USER_LATEX_START_MARKER,
  USER_LATEX_END_MARKER,
  dictionary,
  coreWords
};
