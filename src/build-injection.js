'use strict';

const fs = require('fs');
const path = require('path');
const { dictionary, coreWords } = require('./dictionary');

const DOM_TRANSLATOR_SOURCE_PATH = path.join(__dirname, 'dom-translator.js');
// 个人 Fork 中文排版增强模块路径（位于头部标记之后、主翻译 IIFE 之前组装，确保兼容测试沙箱导出）
const PERSONAL_TYPOGRAPHY_SOURCE_PATH = path.join(__dirname, 'personal-typography.js');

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

const DOM_TRANSLATOR_INJECTION = buildDomTranslatorInjection();

module.exports = {
  buildDomTranslatorInjection,
  DOM_TRANSLATOR_INJECTION,
  dictionary,
  coreWords
};
