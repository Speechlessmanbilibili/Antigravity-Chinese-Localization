'use strict';

/**
 * Ticket-75：Antigravity v2.40.1 适配与 Web UI 漏译/半译补齐回归测试（已同步个人中文规范）
 *
 * 覆盖内容：
 * 1. v2.40.1 版本元数据与双语文档一致（localize.js / package.json / extracted / index.html / README / CHANGELOG）；
 * 2. 静态词条与思考深度 Extra 统一为“极高”口径回归；
 * 3. 修复半译规则（No messages in last N steps, load older, showing M of K）；
 * 4. 补齐的高价值 Web UI 动态规则（含 $ 字符替换安全与幂等性校验）。
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { extractChangelogSection } = require('../release-assets/generate-release-assets');
const { loadTranslatorSandbox, compareSemver } = require('./helpers/translator-loader');

const ROOT = path.resolve(__dirname, '..');
const { translateString } = loadTranslatorSandbox();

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

console.log('=== 开始 Ticket-75 Antigravity v2.40.1 适配与补译专项回归测试 ===\n');

// 1. 版本元数据与双语文档一致性
const localizeSrc = fs.readFileSync(path.join(ROOT, 'localize.js'), 'utf8');
const curVer = (localizeSrc.match(/const CURRENT_VERSION = '([^']+)';/) || [])[1];
const relVer = (localizeSrc.match(/const RELEASE_VERSION = '([^']+)';/) || [])[1];
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const extPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'extracted', 'package.json'), 'utf8'));
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const indexVer = (indexHtml.match(/控制中心 v(\d+\.\d+\.\d+)/) || [])[1];
const readmeZh = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const readmeEn = fs.readFileSync(path.join(ROOT, 'README.en.md'), 'utf8');
const changelogZh = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const changelogEn = fs.readFileSync(path.join(ROOT, 'CHANGELOG.en.md'), 'utf8');

check('localize.js CURRENT_VERSION >= 2.40.1', compareSemver(curVer, '2.40.1') >= 0, true);
check('localize.js RELEASE_VERSION >= 2.40.1', compareSemver(relVer, '2.40.1') >= 0, true);
check('package.json version >= 2.40.1', compareSemver(rootPkg.version, '2.40.1') >= 0, true);
check('extracted/package.json version >= 2.40.1', compareSemver(extPkg.version, '2.40.1') >= 0, true);
check('index.html 控制中心版本号 >= 2.40.1', Boolean(indexVer) && compareSemver(indexVer, '2.40.1') >= 0, true);
const readmeZhVer = (readmeZh.match(/Google Antigravity v(\d+\.\d+\.\d+)\+/) || [])[1];
const readmeEnVer = (readmeEn.match(/Google Antigravity v(\d+\.\d+\.\d+)\+/) || [])[1];
check(
  'README.md 与 README.en.md 同步 v2.40.1+',
  Boolean(readmeZhVer && readmeEnVer) && compareSemver(readmeZhVer, '2.40.1') >= 0 && compareSemver(readmeEnVer, '2.40.1') >= 0,
  true
);
const zhSection = extractChangelogSection(changelogZh, '2.40.1');
const enSection = extractChangelogSection(changelogEn, '2.40.1');
check(
  'extractChangelogSection 精确提取 2.40.1 发布说明且不吞并 Unreleased',
  zhSection.matchedExact &&
    enSection.matchedExact &&
    !zhSection.body.includes('Unreleased (master)') &&
    !zhSection.body.includes('unreleased-master') &&
    !enSection.body.includes('Unreleased (master)') &&
    !enSection.body.includes('unreleased-master'),
  true
);

// 2. 静态词条与 Extra 档位口径守护
check('静态词条: Enlarged media', translateString('Enlarged media'), '放大后的媒体');
check('静态词条: Secondary action', translateString('Secondary action'), '次要操作');

// 3. 修复半译与动态规则
const dynamicCases = [
  [
    'No messages in last 10 steps, load older, showing 2 of 5',
    '最近 10 步中没有消息，可加载更早消息（当前显示 2 / 5 条）',
  ],
  [
    'No messages in last 1 step, load older, showing 1 of 5',
    '最近 1 步中没有消息，可加载更早消息（当前显示 1 / 5 条）',
  ],
  ['No messages in last 1 step · Load more', '最近 1 步中无消息 · 加载更多'],
  ['Enlarged media: diagram.png', '放大后的媒体：diagram.png'],
  ['Enlarged media: price-$100-$&.png', '放大后的媒体：price-$100-$&.png'],
  ['Finish signing in to GitHub in your browser.', '请在浏览器中完成 GitHub 的登录。'],
  ['Sign in to GitHub', '登录 GitHub'],
  [
    'Compare responses from 2 models side-by-side to find the best result.',
    '并排对比 2 个模型的回复，以选出最佳结果。',
  ],
  ['Failed to enable plugin DemoPlugin', '启用插件 DemoPlugin 失败'],
  ['Failed to open workspace: permission denied', '打开工作区失败：permission denied'],
  ['See 3 more items', '再查看 3 项'],
  ['See 5 more files', '再查看 5 个文件'],
  ['See 2 more customthings', '再查看 2 项 customthings'],
  ['Showing first 50 references', '仅显示前 50 条引用'],
  ['Stop 3 selected', '停止已选的 3 项'],
  ['Stopping 1 task', '正在停止 1 个任务'],
  ['Stopping 4 tasks', '正在停止 4 个任务'],
  ['The browser blocked the download of report-$&.zip', '浏览器阻止了 report-$&.zip 的下载'],
  ['This deletes 1 call recording (1.2 MB)', '此操作将删除 1 条通话录音（1.2 MB）'],
  ['This deletes 3 call recordings (12.4 MB)', '此操作将删除 3 条通话录音（12.4 MB）'],
  ['Unnamed Agent 1', '未命名智能体 1'],
  ['Unnamed skill 2', '未命名技能 2'],
  ['Waiting for 1 timer', '正在等待 1 个定时器'],
  ['Waiting for 3 timers', '正在等待 3 个定时器'],
  ["Couldn't import cookies for 1 site", '无法为 1 个站点导入 Cookie'],
  ["Couldn't import cookies for 2 sites", '无法为 2 个站点导入 Cookie'],
  ['Couldn’t import cookies for example.com', '无法为 example.com 导入 Cookie'],
  ['Model: Gemini 3.1 Pro · Extra', '模型：Gemini 3.1 Pro · 极高'],
  ['Change Plan model, currently Gemini 3.1 Pro · Extra', '更改 Plan 模型，当前为 Gemini 3.1 Pro · 极高'],
];

for (const [input, expected] of dynamicCases) {
  const actual = translateString(input);
  check(`动态规则: ${input}`, actual, expected);
  check(`幂等校验: ${input}`, translateString(actual), expected);
}

// 4. 负向边界校验：Sign in to 含句末标点不半译
check(
  '负向边界: Sign in to 含句末标点整句不触发半译',
  translateString('Sign in to GitHub. Please continue.'),
  'Sign in to GitHub. Please continue.'
);

console.log(`\nTicket-75 结果: ${passed}/${total} 通过`);
if (passed !== total) {
  process.exit(1);
}
