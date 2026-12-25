# 附件 03 · 技术资源、OCR、素材与性能

> 对应主报告第 4 章。目标：在不引入构建工具、不破坏 `file://` 可用性的前提下，评估“拍照文字转盲文”的可行路径、轻量互动实现方式、实景素材合规边界、图片优化与页面性能方案。检索时间：2026-12-21。

## 1. 纯前端 OCR 方案调研

### 1.1 需求澄清

本板块的“拍照文字转盲文”是：

```text
手机/相机拍摄印刷文字（标识、药盒、站牌、书页等）
→ 图片在浏览器本地处理
→ OCR 识别出汉字/常用标点
→ 用户校对、编辑
→ 按 GF 0019—2018 转成盲文点位
→ 展示、复制、导出
```

**不是**“拍盲文凸点照片识别成汉字”。后者需要盲文点阵检测、透视矫正、点位分类、声调/简写/分词还原，属于研究级问题（如 Vision-Braille 等工作），不适合作为纯前端 MVP。

### 1.2 方案对比

| 方案 | 技术形态 | 中文识别 | 体积/资源 | 离线/隐私 | `file://` 兼容 | 接入成本 | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Tesseract.js v7** | Tesseract 5.1 编译为 WebAssembly，Web Worker 运行 | `chi_sim` 印刷体可用；自然场景/倾斜/艺术字准确率有限 | JS + wasm + `chi_sim.traineddata`；best_int 约 15 MB，fast 数 MB（以实际文件为准）；模型可缓存 IndexedDB | 完全本地，不上传 | **有风险**：Worker/WASM/模型 fetch 可能被浏览器拦截；需降级 | 低-中：全局脚本即可，无需构建 | **推荐作为渐进增强**；fast 模型优先；手动输入兜底 |
| **PaddleOCR.js / @paddleocr/paddleocr-js** | PaddleOCR 模型 + Paddle.js/Web 推理（WebGL/WebGPU/WASM） | 中文检测+识别较强，适合复杂排版 | 运行时与模型更大；对 GPU/WebGL 有要求 | 本地推理，但资源加载复杂 | 风险更高；低端设备性能不确定 | 高：依赖打包/模型转换/资源路径 | 作为“允许本地服务器且追求准确率”的备选，不进 MVP |
| **云端 OCR API**（百度/腾讯/阿里等） | 图片上传服务端识别 | 准确率高、场景适应强 | 无前端模型体积 | 需上传图片，隐私/合规需评估 | 需网络与密钥 | 中-高：需后端代理、密钥管理、配额 | **不采用**（与纯前端/本地隐私/离线冲突） |
| **OCRAD** | 纯 JS 旧式 OCR | 主要拉丁字符，中文弱/不支持 | 小 | 本地 | 较好 | 低 | 不适用中文 |
| **手动输入/粘贴** | `<textarea>`/输入框 | 100% 可控 | 0 | 本地 | 完全兼容 | 低 | **必备兜底**，也是校对入口 |

### 1.3 Tesseract.js 接入要点（建议）

1. **按需懒加载**：首屏不引入 `tesseract.min.js`，用户点击“开始识别”后再动态插入 `<script>` 或创建 Worker；Hub/图鉴/常识页完全不加载。
2. **本地资源优先**：将 `tesseract.min.js`、`worker.min.js`、`tesseract-core*.wasm.js`、`chi_sim.traineddata(.gz)` 放在 `life/js/vendor/`，通过 `workerPath/corePath/langPath` 指向本地相对路径；不要依赖运行时 CDN（离线/网络不稳定会失败）。
3. **模型选择**：
   - `4.0.0_fast`：体积小、加载快，适合移动端/首次体验；
   - `4.0.0_best_int`：体积约 15 MB，准确率更好，但首屏/移动网络代价高；
   - 建议默认 fast；如后续提供“高精度模式”，由用户主动切换并提示体积。
4. **Worker 复用与释放**：一次会话创建一个 worker，多图连续识别复用；离开页面/取消/完成后 `terminate()`；避免每次识别重建导致内存泄漏。
5. **进度与取消**：Tesseract.js 提供 logger 进度；映射到 UI 进度条；提供“取消”按钮，取消时 terminate 并回到可重试状态；设置超时（如 30–60 秒）与错误提示。
6. **参数建议**：`lang: 'chi_sim'`；`tessedit_pageseg_mode` 可尝试 `6`（单一文本块）或 `3`（自动分页）——标识/药盒通常单块文字，PSM 6 可能更稳；需用样例图实测，不写死结论。
7. **图片预处理**：
   - 限制长边 ≤1600 px（过大降采样，过小适当放大到 1000–1600 px）；
   - 转灰度、适度提高对比度、去噪；
   - 引导用户裁剪到文字区域、保持水平、避免反光/阴影；
   - 对旋转图片提供“旋转 90°”按钮，或在识别前尝试 0°/90°/180°/270° 中置信度最高者（成本较高，P1）。
8. **结果处理**：`data.text` 去多余空行；保留用户可编辑文本；展示 `confidence`（若可用）作为参考，不把置信度当绝对正确；对低置信度/不支持字符给出警告。
9. **隐私**：不上传、不存图片；`localStorage` 最多存最近文本（可选，默认不存）；页面明确说明“仅在当前浏览器处理”。

### 1.4 `file://` 兼容性与降级设计

MDN 明确：CORS 请求只能使用 HTTP/HTTPS；`file://` 页面加载本地资源可能被浏览器视为 origin `null` 而拦截。Tesseract.js 依赖 Web Worker、WASM 与模型文件，因此**不能假设双击 `index.html` 就能跑 OCR**。

建议三档降级：

| 环境 | 行为 |
| --- | --- |
| HTTP/HTTPS（本地静态服务器或部署） | 完整 OCR：懒加载 → 识别 → 校对 → 生成 |
| `file://` 但浏览器允许 Worker/本地 fetch | 尝试 OCR；若初始化失败，捕获错误并提示“当前打开方式不支持自动识别，请手动输入或使用本地服务器” |
| `file://` 受限 / 离线 / 低端设备 / 用户拒绝 | 禁用或隐藏“开始识别”，默认展示手动输入/粘贴；提供“示例文本”一键体验转盲文 |

**开发验证清单**：

- Chrome/Edge/Firefox 在 `file://` 下直接双击 `ocr.html`：不报未捕获异常；手动输入链路完整；OCR 按钮要么可用要么给出清晰降级提示。
- 本地 HTTP（如 `python -m http.server`）：OCR 全链路可用；模型加载有进度；取消/超时/错误可恢复。
- 移动端：限制图片尺寸；识别时页面不冻结（Worker）；内存占用可接受；返回/离开页面释放 worker。

### 1.5 识别准确率与文案预期

- 印刷体、清晰、水平、光照均匀的标识/书页：Tesseract.js `chi_sim` 通常可用，但仍可能出现形近字、标点、数字/字母混淆、漏字。
- 自然场景（倾斜、反光、遮挡、艺术字、低对比）：准确率明显下降。
- 因此：
  - 不宣传“拍照即可完美转盲文”；
  - 必须经过“可编辑校对”步骤；
  - 结果区标注“OCR 结果仅供参考，请校对后生成”；
  - 对手动输入与 OCR 结果一视同仁，都走同一转写与警告逻辑。

## 2. 盲文转写适配层设计（不修改 `scheme.js`）

### 2.1 现有引擎能力/缺口（实测）

| 能力 | `scheme.js` / `braille-util.js` 现状 | 生活板块处理 |
| --- | --- | --- |
| 声母/韵母/声调/省写 | 已实现（`syllableCells` / `isToneOmitted`） | 直接调用；展示角色与省写原因 |
| `他/它` 特殊拼写 | 已实现（`syllableCells(token, char)`） | 直接调用；传汉字 |
| 常用标点 7 个 | 已实现（`PUNCT_CHARS`） | P0 只用这 7 个；其他返回 warning |
| 成对/更多标点 | `PUNCT` 表有结构，`BrailleUtil` 未逐字符处理 | 不静默处理；提示“暂不支持” |
| 第 11 章简写 | **未实现**（`的/么/你/她` 及 `他/它` 简写） | P0 避开或提示“未启用简写”；P1/P2 公共引擎扩展 |
| 分词/空方 | **未实现**（`textToCells` 拼接不插空方） | 适配层接收预分词词数组，词间插空方 |
| 数字/字母 | 有 `DIGIT_SIGN/DIGITS/ENGLISH` 表，`BrailleUtil.convert` 未接入 | P0 避开或提示“待扩展”；P1 适配层补 |
| Unicode 盲文 | `pointsToUnicode` | 用于复制/导出；空方约定 `U+2800` 或空格 |

### 2.2 适配层接口建议（`life-braille.js`）

```js
// 输入：预分词数据
{
  text: '小心台阶',
  words: [
    { han: '小心', py: ['xiao3', 'xin1'] },
    { han: '台阶', py: ['tai2', 'jie1'] }
  ]
}

// 输出：分组 + 扁平点位 + 警告
{
  groups: [
    {
      han: '小心',
      syllables: [
        { han: '小', py: 'xiao3', roleCells: [{ role: 'initial', pts: [1,2,5] }, ...], omitted: null },
        { han: '心', py: 'xin1', ... }
      ],
      cells: [[1,2,5],[3,4,5],[3], [1,2,5],[1,2,6],[1]]
    },
    { blank: true, cells: [[]] }, // 空方
    { han: '台阶', ... }
  ],
  flatCells: [...],
  warnings: [],
  notes: ['按 GF 0019 第 12 章，词间空一方']
}
```

**实现约束**：

- 每个音节必须调用 `Scheme.syllableCells(token, char)`，不得在适配层重写声韵调规则；
- 空方用 `[]` 表示，渲染时用 `.life-space` 占位，不要调用 `UI.cellHTML([])` 产生一个“空方框”误导为符号；
- `warnings` 至少包含：未收录汉字、未支持标点、数字/字母、疑似简写字、超过字数上限；
- 对 OCR 自由文本：`words` 可以是每个汉字单独成组（不自动分词），并在结果区显示“未自动分词，词间未加空方”；如命中“生活标识短语词典”（P1），按词典分词；
- 复制 Unicode：组间空方用 `\u2800`（或按约定用空格）；下载 TXT 时同时附“生成说明/警告”。

### 2.3 建议的断言用例（开发前先写）

| 输入（分词） | 期望 |
| --- | --- |
| 电梯（`dian4 ti1`） | 5 方：`145|146 · 2345|24|1`；“电”去声省写 |
| 小心 / 台阶 | 两词间空方；“台”阳平省写 |
| 无障碍 / 卫生间 | 两词间空方；“碍”“卫”零声母去声省写 |
| 安全 / 出口 | 两词间空方；“全”阳平省写（q 组），“出”阴平不省，“口”上声不省 |
| 向上 | 2 方：`125|1346 · 156|236`（x 组去声省写、sh 组去声省写） |
| 会议室 | “会”去声不省（h 组只省阳平），“议”零声母去声省写，“室”去声省写（sh 组） |
| 100（数字） | 需数字符 `[3456]` + `[1]` + `[245]` + `[245]`；当前 `BrailleUtil` 不支持，应返回 warning |
| 你的 | 涉及第 11 章简写；当前应返回 warning“未启用简写”，不得输出基础拼写并声称规范 |

> 以上期望值以 2026-12-21 的 `scheme.js` 实算为准；开发时用 Node 脚本把这些断言固化，任何引擎/适配层改动都要跑通。

## 3. 轻量互动小游戏实现方式

### 3.1 推荐技术

- **原生 JS + 数据驱动**：题库/场景数组 → 渲染函数 → 事件委托；不引入 React/Vue，避免构建与体积。
- **CSS 状态类**：`.is-correct` / `.is-wrong` / `.is-selected` / `.is-revealed`；过渡动画 ≤200 ms；尊重 `prefers-reduced-motion`。
- **短时动画**：点位逐方出现可用 `requestAnimationFrame` 或 CSS `animation-delay`；播放完即停，不常驻循环。
- **本地状态**：`localStorage` 存进度/错题/收藏；JSON 版本号；try/catch；隐私最小化。
- **无后端**：不登录、不排行、不上传；如未来要分享成绩，用复制文本/URL hash，不上传服务器。

### 3.2 互动模式建议

| 模式 | 实现 | 适用 |
| --- | --- | --- |
| 判断题（对/错） | 两个按钮 + 解析展开 | 正误辨析入门 |
| 选择题（3 选 1） | 选项卡片 + 即时解析 | 点位/规则判断 |
| “找不同”对照 | 左右两幅点位图，点击差异区域/选择错误点 | 镜像、漏空方、错声调 |
| 输入名字/生活词 | 输入框 + `Scheme` 转写 + 提示 | 总览/图鉴轻互动 |
| 自检清单 | checkbox + 进度 + 复制报告 | 物业/学校/公共机构 |
| 收集进度 | 已读/答对/徽章图标 | 轻量激励，不做排行榜 |

### 3.3 无障碍互动要求

- 选项使用 `<button>` 或 `<input type="radio">` + `<label>`；不要用 `div onclick`；
- 反馈用 `aria-live="polite"`，并同时用图标 + 文字（✓/✕ + “正确/错误”），不只靠红绿；
- 弹层焦点陷阱 + Esc 关闭 + 关闭后焦点回到触发元素；
- 键盘可完成全部流程；Tab 顺序合理；
- 动效可关闭；对比度满足 WCAG AA（正文 ≥4.5:1，大字 ≥3:1）；
- 图片/插画有 `alt`；纯装饰图标 `aria-hidden="true"`；盲文方容器 `aria-hidden="true"` 时，旁边必须有文字说明。

## 4. 实景素材合规使用边界

### 4.1 风险类型

| 风险 | 说明 | 规避 |
| --- | --- | --- |
| 著作权 | 实景照片/标识设计/艺术作品可能受版权保护；“在公共场所”不等于可自由商用 | 自制拍摄/自绘；CC0/CC BY 明确授权；保留授权记录 |
| 商标/品牌 | 药盒、电梯品牌、地铁 Logo 等 | 插画避免品牌标识；照片如不可避免需评估/模糊处理 |
| 肖像/隐私 | 路人、住户门牌、票据、证件 | 避免可识别人脸；门牌/票据用虚构信息；必要时打码 |
| 标准图例 | 直接复制国标中的图形符号/图例可能涉及版权/使用条件 | 自绘简化示意图；标注“示意”；需要标准图例时引用来源 |
| AI 生成风险 | 生成“实景照”可能带真实品牌/人物特征，冒充现场 | 不用 AI 生成冒充实景；插画明确标注“教学示意” |

### 4.2 推荐素材策略

1. **P0：全部自绘 SVG 场景插画**
   - 统一线稿 + 纸墨配色；电梯面板、扶手、站牌、门牌、药盒、人民币、触摸地图；
   - 每张图标注“教学示意”；不出现真实品牌/人物/真实门牌号；
   - SVG 可访问：`role="img"` + `<title>`/`<desc>` 或外层 `<figure>` + `<figcaption>`；复杂插画配文字说明。
2. **P1：可选授权照片**
   - 只使用自制拍摄或 CC0/CC BY/CC BY-SA 等明确许可；
   - 建立 `life/assets/img/CREDITS.md`：

```text
| 文件 | 作者 | 来源 URL | 许可证 | 获取日期 | 修改说明 | 署名要求 |
| --- | --- | --- | --- | --- | --- | --- |
| elevator-01.webp | 张三 | https://... | CC BY 4.0 | 2026-12-21 | 裁剪/压缩 | 需署名 |
```

   - CC BY 需在页面可见位置署名 + 许可证链接；CC0 也建议保留来源记录；
   - 不热链外部图片；下载后压缩为 WebP/AVIF，保留原图在 `life/assets/img/originals/`（如体积允许）。
3. **禁止**：搜索引擎抓图、社交媒体截图、未授权教科书/标准扫描页、带可识别人脸/个人信息的照片。

### 4.3 插画内容建议（避免“看起来像真实照片”）

- 采用剖面/标注式插画：画出“标识在墙面/电梯面板上的位置、盲文在印刷文字下方、手指触摸方向”；
- 用统一色块区分“印刷文字/盲文点位/空方/安装面”；
- 对人民币、药品包装加“示意”水印/角标；
- 不画具体品牌、真实医院/地铁站名；使用“XX 医院”“1F”等虚构信息。

## 5. 图片优化与页面性能方案

### 5.1 性能预算（建议）

| 指标 | 目标 |
| --- | --- |
| 首屏资源（HTML+CSS+核心 JS，不含 OCR） | ≤ 250 KB（未压缩也可接受，但应尽量小）；无外部字体/CDN |
| 首屏 LCP（本地/普通网络） | ≤ 2.5 s |
| CLS | ≤ 0.1（图片/插画写宽高或 `aspect-ratio`） |
| 场景插画 | SVG 单张 ≤ 40 KB；首屏只加载首屏可见图，其余懒加载 |
| 照片（如有） | WebP/AVIF + 回退；按展示尺寸生成 1x/2x；单张 ≤ 200 KB |
| OCR 资源 | 不进首屏；点击后加载；fast 模型优先；缓存；可取消 |
| 交互帧率 | 桌面 60 fps；移动端无明显卡顿；无持续 rAF |
| 移动端 | 无横向滚动；触控目标 ≥44 px；字体 ≥14 px 正文 |

### 5.2 图片格式与加载

- **优先 SVG**：场景插画、图标、点位示意；可内联（首屏关键图）或外链（懒加载）；内联 SVG 注意不要重复 ID。
- **照片**：`<picture>` 提供 AVIF/WebP，`<img>` 回退 JPEG/PNG；`loading="lazy"`（首屏主图除外）、`decoding="async"`；写 `width`/`height` 或 CSS `aspect-ratio`；首屏 LCP 图可用 `fetchpriority="high"`。
- **响应式**：`srcset` + `sizes`；移动端不要加载桌面大图。
- **缓存**：静态资源文件名带版本/哈希（如 `life.css?v=1`）；不依赖 Service Worker（`file://` 不支持）。
- **字体**：使用系统字体栈（全局 CSS 已定义 `--sans/--serif/--mono`），不加载 Web Font，避免 FOIT/FOUT 与额外请求。

### 5.3 渲染与交互性能

- 图鉴卡片/题库用字符串模板一次性渲染；筛选时只更新列表容器，不重建整页；
- 事件委托到容器，减少监听器；
- 详情弹层内容按需渲染（打开时才插入点位 DOM），关闭后可保留缓存或销毁；
- 盲文方用 `UI.cellsHTML` 生成静态 DOM，不用 Canvas/WebGL；大量卡片时可用 `content-visibility: auto`（渐进增强）；
- 不使用常驻 `setInterval`/`requestAnimationFrame`；动画结束移除类/停止；
- `localStorage` 写入合并/防抖（如连续勾选自检清单），避免频繁同步 IO；
- OCR 识别在 Worker 中，不阻塞主线程；图片压缩用 `createImageBitmap`/Canvas，处理完释放引用。

### 5.4 无障碍性能注意

- `prefers-reduced-motion: reduce` 时关闭非必要动画/过渡；
- 焦点样式不要用 `outline: none`；保留全局 `:focus-visible`；
- 弹层打开时防止背景滚动（`overflow: hidden`），关闭恢复；
- 读屏播报不要过于频繁（`aria-live="polite"`，合并结果）；
- 颜色对比：纸墨配色已较好，但 `--muted` 小字需检查对比度；错误/正确状态不能只靠颜色。

## 6. 测试与验证计划

### 6.1 功能测试

- 图鉴：10 个场景全部可打开；筛选/搜索正确；已读/收藏刷新保留；hash 深链可恢复；Esc/焦点返回正常。
- 辨析：12 题逐题作答；解析正确；错题保存/重练；刷新恢复；键盘可完成。
- OCR：无网络/`file://` 降级；本地 HTTP 完整链路；取消/超时/错误；大图/非图片/空文件；不支持字符警告；复制/导出。
- 常识：自检清单保存；FAQ 展开；术语锚点；时间线标准状态正确。
- 总览：进度统计与各页一致；导航跳转无 404。

### 6.2 兼容性测试

- Chrome/Edge/Firefox 最新版；移动端 Chrome/Safari（如可测）；
- `file://` 双击打开：核心功能可用；OCR 降级提示；
- 本地 HTTP：OCR 可用；
- 窄屏（360 px）/平板/桌面；无横向滚动；触控目标足够大。

### 6.3 无障碍测试

- 键盘 Tab/Shift+Tab/Enter/Space/Esc 全流程；
- 读屏（NVDA/VoiceOver，如可用）检查标题层级、按钮名称、图片 alt、`aria-live`；
- 对比度检查（浏览器 DevTools/axe）；
- `prefers-reduced-motion` 检查；
- 200% 缩放不破版。

### 6.4 性能测试

- Lighthouse/Performance 面板：首屏资源、LCP、CLS；
- Network 面板：确认首屏未加载 OCR/大图；
- 移动端 CPU 4x/6x 节流：交互无明显卡顿；
- 内存：OCR 多次识别/取消后无持续增长（worker terminate）。

## 7. 技术资料链接

- Tesseract.js：[npm](https://www.npmjs.com/package/tesseract.js)；语言数据：[tessdoc](https://tesseract-ocr.github.io/tessdoc/Data-Files)；版本说明：[tesseractocr.org/libraries](https://tesseractocr.org/libraries/)
- PaddleOCR.js：[npm](https://www.npmjs.com/package/@paddleocr/paddleocr-js)；Paddle.js OCR 部署说明：[Gitee PaddleOCR README](https://gitee.com/crazydu/PaddleOCR/blob/release/2.6/deploy/paddlejs/README_ch.md)
- MDN `file://` CORS 限制：[CORSRequestNotHttp](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors/CORSRequestNotHttp)
- Chrome 图片优化：[Improve image delivery](https://developer.chrome.google.cn/docs/performance/insights/image-delivery?hl=en)
- MDN LCP 图片优化：[Fix LCP](https://developer.mozilla.org/en-US/blog/fix-image-lcp/)
- Unsplash 授权/商标说明：[Releases and Trademarks](https://help.unsplash.com/en/articles/2612329-releases-and-trademarks)
- Pexels 许可说明：[License](https://www.pexels.com/license/)
- Creative Commons CC0：[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- GB/T 37668—2019：[国家标准全文公开系统](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=35ECC696805C1A67C93B74FB6D0D8EFB)
