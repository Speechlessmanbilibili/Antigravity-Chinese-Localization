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

const { translateString, translateNode, tryCombinedSentenceTranslation } = loadTranslatorSandbox();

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
check('Turned off by your admin 统一为管理员已关闭', translateString('Turned off by your admin'), '管理员已关闭');
check(
  '账号违规禁用服务提示统一为禁用',
  translateString(
    'This service has been disabled in this account for violation of Terms of Service. Please submit an appeal to continue using this product.'
  ),
  '此账号因违反服务条款已被禁用该服务。请提交申诉以继续使用本产品。'
);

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
check('Updated 2w ago -> 更新于 2 周前', translateString('Updated 2w ago'), '更新于 2 周前');
check('Updated 1y ago -> 更新于 1 年前', translateString('Updated 1y ago'), '更新于 1 年前');
check('Created 2w ago -> 创建于 2 周前', translateString('Created 2w ago'), '创建于 2 周前');
check('Edited 3w ago -> 编辑于 3 周前', translateString('Edited 3w ago'), '编辑于 3 周前');
check('Updated 2025 -> 更新于 2025', translateString('Updated 2025'), '更新于 2025');
check('Created 2025 -> 创建于 2025', translateString('Created 2025'), '创建于 2025');
check('Updated 2025 plugins 不误走时间戳分支', translateString('Updated 2025 plugins'), '已更新 2025 个插件');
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
check('Thinking for 12s… 尾部省略号规范为 ……', translateString('Thinking for 12s…'), '正在思考 12 秒……');
check('Thinking… 译为正在思考……', translateString('Thinking…'), '正在思考……');
check('Sending… 译为正在发送……', translateString('Sending…'), '正在发送……');
check('Connecting... 译为正在连接……', translateString('Connecting...'), '正在连接……');
check('Uninstalling... 译为正在卸载……', translateString('Uninstalling...'), '正在卸载……');

// 4b. 定时器、倒计时、底部状态条组合态与同类实时状态翻译
check('Waiting for 30s timer, 9s left', translateString('Waiting for 30s timer, 9s left'), '正在等待 30 秒定时器，剩余 9 秒');
check('Waiting for 1h 30m timer, 1h 12m left', translateString('Waiting for 1h 30m timer, 1h 12m left'), '正在等待 1 小时 30 分钟定时器，剩余 1 小时 12 分钟');
check('Waiting for 2d timer, 1d 3h 15m left', translateString('Waiting for 2d timer, 1d 3h 15m left'), '正在等待 2 天定时器，剩余 1 天 3 小时 15 分钟');
check('Waiting for timer, 9s left', translateString('Waiting for timer, 9s left'), '正在等待定时器，剩余 9 秒');
check('Waiting for 30s timer', translateString('Waiting for 30s timer'), '正在等待 30 秒定时器');
check('Waiting for timer', translateString('Waiting for timer'), '正在等待定时器');
check('Waiting for 2 timers', translateString('Waiting for 2 timers'), '正在等待 2 个定时器');
check('Waiting for 30s timer, 2 tasks running', translateString('Waiting for 30s timer, 2 tasks running'), '正在等待 30 秒定时器，2 个任务正在运行');
check(
  'Waiting for 2 timers, 3 subagents/tasks running, 1 blocked',
  translateString('Waiting for 2 timers, 3 subagents/tasks running, 1 blocked'),
  '正在等待 2 个定时器，3 个子智能体与任务正在运行，1 项等待处理'
);
check('1 subagent running, 1 blocked', translateString('1 subagent running, 1 blocked'), '1 个子智能体正在运行，1 项等待处理');
check('3 accumulated items', translateString('3 accumulated items'), '3 个累计项目');
check('单条定时任务标签 30s timer', translateString('30s timer'), '30 秒定时器');
check('单条定时任务标签 cron (*/5 * * * *)', translateString('cron (*/5 * * * *)'), '定时任务（*/5 * * * *）');
check('Finished waiting 30s.', translateString('Finished waiting 30s.'), '已等待 30 秒。');
check('Running for 12m 30s', translateString('Running for 12m 30s'), '已运行 12 分 30 秒');
check('Starting 3 subagents', translateString('Starting 3 subagents'), '正在启动 3 个子智能体');
check('Started 3 subagents', translateString('Started 3 subagents'), '已启动 3 个子智能体');
check('2 tools disabled', translateString('2 tools disabled'), '已禁用 2 个工具');
check('Listing src', translateString('Listing src'), '正在列出目录 src');
check('Searching foo', translateString('Searching foo'), '正在搜索 foo');
check('Worked', translateString('Worked'), '已工作');
check('Subagent needs approval', translateString('Subagent needs approval'), '子智能体需要批准');
check('Question waiting', translateString('Question waiting'), '问题等待回答');
check('Working — restore split view', translateString('Working — restore split view'), '正在工作 — 恢复分屏视图');
check('2 tasks running — restore split view', translateString('2 tasks running — restore split view'), '2 个任务正在运行 — 恢复分屏视图');
check('Run failed: network error', translateString('Run failed: network error'), '运行失败：network error');
check('Automation error: timeout', translateString('Automation error: timeout'), '自动化错误：timeout');
check('Could not apply the selected permissions: denied', translateString('Could not apply the selected permissions: denied'), '无法应用所选权限：已拒绝');
check('App view for tool', translateString('App view for tool'), '应用视图：工具');
check('Scheduled automation is running now.', translateString('Scheduled automation is running now.'), '定时自动化正在运行中。');
check('Type a message or attach an image to send', translateString('Type a message or attach an image to send'), '输入消息或添加图片后即可发送');
check('自动化智能体三段式卡片', translateString('Flash · This computer · Same conversation'), 'Flash · 本机 · 同一对话');
check('自动化智能体两段式卡片', translateString('Flash · This computer'), 'Flash · 本机');
check('自动化读取来源只读（GitHub）', translateString('GitHub, read-only'), 'GitHub（只读）');
check('自动化读取来源只读（Local files）', translateString('Local files, read-only'), '本地文件（只读）');
check('自动化单日星期定时', translateString('Mondays at 9 AM'), '每周一 09:00');
check('自动化多日星期定时', translateString('Mon, Wed, Fri at 9 AM'), '每周一、周三、周五 09:00');
check('自动化整点区间定时', translateString('Every hour, 9 AM to 5 PM'), '每天 09:00 至 17:00，每小时一次');
check('自动化工作日整点区间定时', translateString('Every hour, 9 AM to 5 PM, on weekdays'), '周一至周五 09:00 至 17:00，每小时一次');
check('自动化下次运行星期本地化', translateString('Next run on Monday around 9:00 AM GMT+8'), '下次运行：周一 09:00 左右（GMT+8）');
check('自动化下次运行日期本地化', translateString('Next run on December 10 around 9:00 AM GMT+8'), '下次运行：12月10日 09:00 左右（GMT+8）');
check('自动化运行记录短星期时间', translateString('Mon 7:30 PM'), '周一 19:30');
check('自动化运行记录等待输入摘要', translateString('Waiting for your input: check PR'), '等待你的输入：check PR');
check('自动化运行记录运行中摘要', translateString('Running: check PR'), '正在运行：check PR');
check('自动化运行记录失败摘要', translateString('Failed: timeout'), '失败：timeout');

// 4c. 多节点合句（Hold <kbd> to add to Agent / Zipping <name>… / Select all in <title> / Loading <app>）
const mkText = (v) => ({ nodeType: 3, nodeValue: v });
const mkEl = (tag, kids, attrs = {}) => {
  const el = {
    nodeType: 1,
    tagName: tag,
    childNodes: kids,
    firstChild: kids[0] || null,
    parentElement: null,
    classList: { contains: () => false },
    className: '',
    get textContent() {
      return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
    },
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = String(v); },
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    closest: (sel) => (sel.includes(attrs['data-testid'] || '__none__') ? el : null),
  };
  kids.forEach((c) => { c.parentElement = el; });
  return el;
};
const holdSpan = mkEl('SPAN', [mkText('Hold '), mkEl('SPAN', [mkText('Shift')]), mkText(' to add to Agent')]);
check('Hold <kbd> to add to Agent 命中', tryCombinedSentenceTranslation(holdSpan), true);
check('Hold <kbd> to add to Agent 译文', holdSpan.childNodes[0].nodeValue + '|' + holdSpan.childNodes[2].nodeValue, '按住 | 以添加到智能体');

const zipDiv = mkEl('DIV', [mkText('Zipping '), mkText('demo.zip'), mkText('…')]);
check('Zipping <name>… 命中', tryCombinedSentenceTranslation(zipDiv), true);
check('Zipping <name>… 译文', zipDiv.childNodes.map((n) => n.nodeValue).join(''), '正在打包 demo.zip……');

const loadDiv = mkEl('DIV', [mkText('Loading '), mkText('MyApp')], { 'data-testid': 'mcp-app-pane-loading' });
check('Loading <app> 命中', tryCombinedSentenceTranslation(loadDiv), true);
check('Loading <app> 译文', loadDiv.childNodes.map((n) => n.nodeValue).join(''), '正在加载 MyApp');

const selectSpan = mkEl('SPAN', [mkText('Select all in '), mkText('Backend')]);
check('Select all in <title> 命中', tryCombinedSentenceTranslation(selectSpan), true);
check('Select all in <title> 译文', selectSpan.childNodes.map((n) => n.nodeValue).join(''), '全选 Backend');

// 4d. v2.42.0 Gemini API Key Go 后端运行时状态、报错、作用域徽章与邻近链接回归
check('API Key 状态徽章 Go 运行时重启提示全覆盖', [
  translateString('Inactive — Relaunch to apply'),
  translateString('Key still active — Relaunch to stop'),
  translateString('Using previous key — Relaunch to update'),
], [
  '未生效 — 重新启动以应用',
  '密钥仍在使用中 — 重新启动以停用',
  '仍在使用旧密钥 — 重新启动以更新',
]);
check('API Key Go 后端错误与 BYOK 限制提示全覆盖', [
  translateString("Couldn't read your saved Gemini API key from the OS keychain. Check keychain access or reset."),
  translateString('Couldn’t read your saved Gemini API key from the OS keychain. Check keychain access or reset.'),
  translateString('Your Gemini API key is only active for personal plans. Relaunch Antigravity to use your current plan.'),
  translateString('Your Gemini API key is only active for personal plans. Relaunch Antigravity Dev to use your current plan.'),
  translateString('Gemini API key contains invalid characters'),
  translateString('Gemini API key exceeds maximum length of 1024 bytes'),
  translateString('Gemini API key is not available over remote control'),
  translateString('Gemini API key is only supported for personal consumer accounts in Antigravity Hub'),
  translateString('authentication expired; please sign in again'),
  translateString('unable to verify signed-in user'),
  translateString('web search is not supported by underlying BYOK model client'),
  translateString('image generation is not supported by underlying BYOK model client'),
  translateString('failed to initialize Gemini API key secret store'),
  translateString('failed to save Gemini API key'),
  translateString('failed to update Gemini API key'),
  translateString('Saved Gemini API key ending in 9'),
  translateString('Successfully imported project: 测试 App from AI Studio'),
  translateString('Add network secret: MY_KEY'),
], [
  '无法从系统钥匙串读取已保存的 Gemini API 密钥。请检查钥匙串访问权限或重置。',
  '无法从系统钥匙串读取已保存的 Gemini API 密钥。请检查钥匙串访问权限或重置。',
  '你的 Gemini API 密钥仅对个人方案生效。请重新启动 Antigravity 以使用当前方案。',
  '你的 Gemini API 密钥仅对个人方案生效。请重新启动 Antigravity Dev 以使用当前方案。',
  'Gemini API 密钥包含无效字符',
  'Gemini API 密钥超出最大长度限制（1024 字节）',
  '远程控制模式下不支持使用 Gemini API 密钥',
  'Antigravity Hub 中仅个人消费级账号支持 Gemini API 密钥',
  '身份验证已过期，请重新登录',
  '无法验证已登录用户',
  '底层 BYOK 模型客户端不支持网页搜索',
  '底层 BYOK 模型客户端不支持图像生成',
  '初始化 Gemini API 密钥存储失败',
  '保存 Gemini API 密钥失败',
  '更新 Gemini API 密钥失败',
  '已保存尾号为 9 的 Gemini API 密钥',
  '已成功从 AI Studio 导入项目：测试 App',
  '添加网络密钥：MY_KEY',
]);

const apiKeyActiveLeaf = mkText('Active');
const apiKeyActiveBadge = mkEl('SPAN', [
  mkEl('SPAN', [], { 'aria-hidden': 'true' }),
  mkEl('SPAN', [apiKeyActiveLeaf]),
], { 'data-testid': 'api-keys-status-badge' });
const globalActiveLeaf = mkText('Active');
const globalActiveSpan = mkEl('SPAN', [globalActiveLeaf]);
translateNode(apiKeyActiveBadge);
translateNode(globalActiveSpan);
check('api-keys-status-badge 中 Active 限定译为使用中，全局 Active 保持活跃', [
  apiKeyActiveLeaf.nodeValue,
  globalActiveLeaf.nodeValue,
], ['使用中', '活跃']);

const nestedApiLink = mkEl('SPAN', [mkEl('SPAN', [mkEl('A', [mkText('your Google AI Studio key')])])]);
const apiSubtitleDiv = mkEl('DIV', [
  mkText('Add '),
  nestedApiLink,
  mkText(' to use Gemini models at API pricing for chats on this computer.'),
]);
check('API Keys 副标题支持多层单子内联包装解包', tryCombinedSentenceTranslation(apiSubtitleDiv), true);
check('API Keys 副标题多层包装完整译文', apiSubtitleDiv.textContent, '添加你的 Google AI Studio 密钥，即可在本机对话中按 API 价格使用 Gemini 模型。');

const bizDocLink = mkEl('A', [mkText('documentation')]);
const bizDocDiv = mkEl('DIV', [
  mkText('For Antigravity Business consumption options, see '),
  bizDocLink,
  mkText('.'),
]);
check('Models 企业消耗文档链接组合句命中', tryCombinedSentenceTranslation(bizDocDiv), true);
check('Models 企业消耗文档链接完整译文与幂等重入', [
  bizDocDiv.textContent,
  tryCombinedSentenceTranslation(bizDocDiv),
  bizDocDiv.textContent,
], [
  '有关 Antigravity Business 的消耗选项，请参阅文档。',
  true,
  '有关 Antigravity Business 的消耗选项，请参阅文档。',
]);
check('孤立单词 documentation 不被全局词典误译', translateString('documentation'), 'documentation');

// 4e. 安全与边界守卫（AI Studio 导入线性防回溯、纯空白拒译、受保护代码锚点与内层非内联角色拦截）
const aiStudioBlankInput = 'Successfully imported project:   from AI Studio';
check('AI Studio 导入纯空白项目名保持原样不输出悬空冒号', translateString(aiStudioBlankInput), aiStudioBlankInput);
const aiStudioLongInput = 'Successfully imported project:' + ' '.repeat(50000) + 'x';
const aiStudioT0 = Date.now();
const aiStudioLongOut = translateString(aiStudioLongInput);
const aiStudioElapsed = Date.now() - aiStudioT0;
check('AI Studio 导入 5 万空格失配线性耗时且保持原样', [aiStudioLongOut === aiStudioLongInput, aiStudioElapsed < 50], [true, true]);

const bizCodeProtectedDiv = mkEl('DIV', [
  mkText('For Antigravity Business consumption options, see '),
  mkEl('CODE', [mkEl('A', [mkText('documentation')])]),
  mkText('.'),
]);
check('Models 企业消耗文档链接在 <code> 包裹下不得误改受保护锚点', [
  tryCombinedSentenceTranslation(bizCodeProtectedDiv),
  bizCodeProtectedDiv.textContent,
], [false, 'For Antigravity Business consumption options, see documentation.']);

const bizPreTranslatedDiv = mkEl('DIV', [
  mkText('有关 Antigravity Business 的消耗选项，请参阅 '),
  mkEl('A', [mkEl('SPAN', [mkText('documentation')])]),
  mkText('.'),
]);
check('Models 企业消耗文档链接兼容前置单节点尾随空格与 <a><span> 包装', [
  tryCombinedSentenceTranslation(bizPreTranslatedDiv),
  bizPreTranslatedDiv.textContent,
], [true, '有关 Antigravity Business 的消耗选项，请参阅文档。']);

const innerMenuItemWrapDiv = mkEl('DIV', [
  mkText('Add '),
  mkEl('SPAN', [mkEl('SPAN', [mkEl('A', [mkText('your Google AI Studio key')])], { role: 'menuitem' })]),
  mkText(' to use Gemini models at API pricing for chats on this computer.'),
]);
check('多层内联解包拦截内层 role="menuitem" 非内联包装元素', tryCombinedSentenceTranslation(innerMenuItemWrapDiv), false);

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
