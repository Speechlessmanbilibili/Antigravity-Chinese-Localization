'use strict';

/**
 * 个人 Fork（personal/zh-polish）中文规范、官网术语对齐与相对时间 / 动作标签回归守卫测试
 *
 * 覆盖范围：
 * 1. 术语与官网一致：Script Jail -> 脚本安全沙盒、订阅 plan -> 方案、Account -> 账号、Overages -> 超额使用、
 *    Shortcut -> 快捷键、Credentials -> 凭据、Sign out -> 退出登录；
 * 2. 中文排版规范：全库统一使用“你”、统一标准中文省略号“……”、统一大陆弯引号“”与中文句内全角括号（）；
 * 3. 新增动态翻译：相对时间（20h ago、5m ago、<1m ago、just now、1h 20m ago、Updated 20h ago 等）、
 *    中文任务名动作前缀（Running/Ran <中文>）、单文件操作步骤（Editing/Reading/Writing <file>）与复合耗时（2m 47s）；
 * 4. 全库静态防回退守卫：后续同步上游新版时自动揪出新引入的“您”“账户”“沙箱”“「」”、半角括号或非“……”省略号。
 */

const assert = require('assert');
const { dictionary } = require('../src/dictionary');
const { loadTranslatorSandbox } = require('./helpers/translator-loader');

console.log('=== 开始 personal/zh-polish 个人中文规范与动态翻译守卫测试 ===\n');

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

// 1. 核心术语与 Google 官方中文一致化
check('Script Jail 统一为脚本安全沙盒', translateString('Script Jail'), '脚本安全沙盒');
check('Your Plan: Google AI Pro 统一为当前方案', translateString('Your Plan: Google AI Pro'), '当前方案：Google AI Pro');
check('Your Plan: Google AI Ultra 统一为当前方案', translateString('Your Plan: Google AI Ultra'), '当前方案：Google AI Ultra');
check('Manage subscription 统一为管理订阅方案', translateString('Manage subscription'), '管理订阅方案');
check('Not available on your plan 统一为当前方案暂不支持', translateString('Not available on your plan'), '当前方案暂不支持');
check('View plans 统一为查看方案', translateString('View plans'), '查看方案');
check('Account 统一为账号', translateString('Account'), '账号');
check('Enable AI Credit Overages 与官网对齐为超额使用', translateString('Enable AI Credit Overages'), '允许 AI 点数超额使用');
check('Enable Overages 与官网对齐为超额使用', translateString('Enable Overages'), '启用超额使用');
check('Add Shortcut 统一为快捷键', translateString('Add Shortcut'), '添加快捷键');
check('VS Code Keyboard Shortcuts 统一为快捷键', translateString('VS Code Keyboard Shortcuts'), 'VS Code 键盘快捷键');
check('Failed to save credential. 统一为凭据', translateString('Failed to save credential.'), '保存凭据失败。');
check('Sign out of this server? 统一为退出登录', translateString('Sign out of this server?'), '要退出此服务器的登录吗？');

// 2. 中文排版规范（你、……、弯引号、全角括号）
check('全库省略号统一为 ……（原 ...）', translateString('Search customizations...'), '搜索自定义项……');
check('全库省略号统一为 ……（原 …）', translateString('Loading more results…'), '正在加载更多结果……');
check('动态省略号统一为 ……', translateString('Reconnecting to devbox…'), '正在重新连接到 devbox……');
check('人称统一为“你”（词典）', translateString('Are you sure you want to quit?'), '你确定要退出吗？');
check('人称统一为“你”（动态额度）', translateString('You have hit your weekly limit.'), '你已达到每周限额。');
check('人称与方案统一（动态最高方案）', translateString("You're subscribed to the best Google AI Ultra plan."), '你已订阅最高等级的 Google AI Ultra 方案。');
check('直角引号统一为大陆弯引号', translateString('Your This Computer setting'), '沿用你在“本机”的设置');
check('中文句内半角括号统一为全角括号', translateString('Pull Requests'), '拉取请求（PR）');
check('中文句内快捷键括号统一为全角括号', translateString('Close (Esc)'), '关闭（Esc）');

// 3. 相对时间动态翻译（含防误伤边界）
check('20h ago -> 20 小时前', translateString('20h ago'), '20 小时前');
check('5m ago -> 5 分钟前', translateString('5m ago'), '5 分钟前');
check('30s ago -> 30 秒前', translateString('30s ago'), '30 秒前');
check('3d ago -> 3 天前', translateString('3d ago'), '3 天前');
check('2w ago -> 2 周前', translateString('2w ago'), '2 周前');
check('1mo ago -> 1 个月前', translateString('1mo ago'), '1 个月前');
check('1y ago -> 1 年前', translateString('1y ago'), '1 年前');
check('<1m ago -> 不到 1 分钟前', translateString('<1m ago'), '不到 1 分钟前');
check('just now -> 刚刚', translateString('just now'), '刚刚');
check('a minute ago -> 1 分钟前', translateString('a minute ago'), '1 分钟前');
check('an hour ago -> 1 小时前', translateString('an hour ago'), '1 小时前');
check('2 hours ago -> 2 小时前', translateString('2 hours ago'), '2 小时前');
check('1h 20m ago -> 1 小时 20 分钟前', translateString('1h 20m ago'), '1 小时 20 分钟前');
check('Updated 20h ago -> 更新于 20 小时前', translateString('Updated 20h ago'), '更新于 20 小时前');
check('Updated just now -> 刚刚更新', translateString('Updated just now'), '刚刚更新');
check('Updated yesterday -> 更新于昨天', translateString('Updated yesterday'), '更新于昨天');
check('Updated Dec 3 -> 更新于 12 月 3 日', translateString('Updated Dec 3'), '更新于 12 月 3 日');
check('last seen 2w ago -> 最近活跃于 2 周前', translateString('last seen 2w ago'), '最近活跃于 2 周前');
check('裸短串 5m 不误译', translateString('5m'), '5m');
check('裸短串 20h 不误译', translateString('20h'), '20h');

// 4. 后台中文任务名、单文件工具步骤与复合耗时翻译
check('Running 中文任务名', translateString('Running 采集 Gemini、账号与云文档原生简体中文术语'), '正在运行 采集 Gemini、账号与云文档原生简体中文术语');
check('Ran 中文任务名', translateString('Ran 核查词典译名一致性'), '已运行 核查词典译名一致性');
check('Editing 单文件步骤', translateString('Editing webviewPopupSecurity.js'), '正在编辑 webviewPopupSecurity.js');
check('Edited 单文件步骤', translateString('Edited src/dictionary.js'), '已编辑 src/dictionary.js');
check('Reading 单文件步骤', translateString('Reading SKILL.md'), '正在读取 SKILL.md');
check('Writing 单文件步骤', translateString('Writing round-01.mjs'), '正在写入 round-01.mjs');
check('独立复合耗时 2m 47s', translateString('2m 47s'), '2 分 47 秒');
check('独立复合耗时 1h 2m 3s', translateString('1h 2m 3s'), '1 小时 2 分 3 秒');
check('Worked for 2m 47s -> 工作了 2 分 47 秒', translateString('Worked for 2m 47s'), '工作了 2 分 47 秒');
check('Thought for 12s -> 思考了 12 秒', translateString('Thought for 12s'), '思考了 12 秒');
check('Thinking (5s)… -> 正在思考（5 秒）……', translateString('Thinking (5s)…'), '正在思考（5 秒）……');

// 5. 词典级全库防回退守卫（未来同步上游新版自动检测遗漏）
const entries = Object.entries(dictionary).filter(([, v]) => typeof v === 'string');
check('词典不再残留“沙箱”', entries.filter(([, v]) => v.includes('沙箱')).length, 0);
check('词典不再残留“您”', entries.filter(([, v]) => v.includes('您')).length, 0);
check('词典不再残留“账户”', entries.filter(([, v]) => v.includes('账户')).length, 0);
check('词典不再残留日式直角引号「」', entries.filter(([, v]) => /[「」『』]/.test(v)).length, 0);
check(
  '词典中文译文不再残留三点 ... 或单字符 …（仅允许标准 ……）',
  entries.filter(([, v]) => /[\u4e00-\u9fff]/.test(v) && (v.includes('...') || /(?:^|[^…])…(?:[^…]|$)/.test(v))).length,
  0
);
check(
  '词典中文译文不再残留半角括号 (...)',
  entries.filter(([, v]) => /[\u4e00-\u9fff]/.test(v) && /\([^()]+\)/.test(v)).length,
  0
);
check(
  '词典全角中文标点旁无多余空格',
  entries.filter(([, v]) => / [，。：；？！（）、“”]|[，。：；？！（）、“”] /.test(v)).length,
  0
);

console.log(`\n=== personal-zh-polish 结果: ${passed}/${total} 通过 ===`);
if (passed !== total) {
  console.error('❌ personal-zh-polish 存在失败用例');
  process.exit(1);
}
console.log('✅ personal-zh-polish 全部通过');
