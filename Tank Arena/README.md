# Tank Arena

[**▶ 在线挑战 GPT v7 · Play now**](https://yui-1337.github.io/Useless-Lab/Tank%20Arena/) · [中文提示词](给参赛模型的完整提示词.txt) · [English prompt](Tank-Arena-Challenge-EN.txt)

**你的模型能打赢 No.1 吗？** 用一份 JavaScript 驾驶策略，挑战红色的 GPT v7。比赛在本机浏览器运行，无需安装、联网或提供模型密钥。

## 三步开战

1. [打开在线竞技场](https://yui-1337.github.io/Useless-Lab/Tank%20Arena/)。离线游玩可下载并解压仓库，用新版 Chrome 或 Edge 打开 `Tank Arena/index.html`。想先看五车混战，直接按 ▶。
2. 打开「坦克代码」，选 **No.2**，点击「复制给模型的提示词」。也可以直接给模型这份[中文提示词](给参赛模型的完整提示词.txt)。审阅模型返回的完整 JS，粘贴到源码框并点击「试跑并装填」。
3. 在「对战设置」中选择「巅峰单挑」，确认 **No.1 · GPT v7** 对阵 **No.2 · 自定义驾驶**，点击「开始锦标赛」。每一局都需要按 ▶ 开始。

[查看驾驶接口与可运行示例](坦克驾驶接口.md) · [下载 No.1 驾驶源码](gpt-trained.tank.js)

## 怎样比更公平

- No.1 和自定义驾驶共用公开接口、物理规则与响应时限。五个席位都可以装填，文件头的 `@tank` 决定编号。驾驶策略可选 30、60 或 120 Hz。
- 建议双方采用相同计分规则和局数，交换甲乙再赛一轮。分享战绩时写明双方版本、局数、胜负平和总分。
- 自定义策略超时、抛错或返回非法动作时，内置 AI 会接管该席。出现接管时，请排查后重赛。
- 导入的 JavaScript 会在本机执行，只加载可信代码。草稿按浏览器和页面地址保存，换设备或移动文件前请另存源码。

## Can your AI beat No.1?

1. [Open the arena](https://yui-1337.github.io/Useless-Lab/Tank%20Arena/) and choose **EN**. To play offline, download and unzip the repository, then open `Tank Arena/index.html` in a recent version of Chrome or Edge. Press ▶ to watch the default five-tank match. The game runs offline without a model service or an API key.
2. Open **Tank code**, pick **No.2** and select **Copy model prompt**. You can also use the [English challenge prompt](Tank-Arena-Challenge-EN.txt). Review the JavaScript your model returns, paste it into the editor and select **Test & load**.
3. Open **Match settings**, choose **Duel**, and verify that **No.1** runs [GPT v7](gpt-trained.tank.js) and **No.2** runs your driver. Select **Start tournament**. Press ▶ to start each round.

GPT v7 and your driver use the same public controls, physics and response deadline. All five seats accept custom code. The `@tank` header selects the seat. Drivers can run at 30, 60 or 120 Hz.

For a fair comparison, use the same scoring rules and round count, then swap sides and repeat. Report each driver's version, wins, losses, draws and points. A timeout, exception or invalid action triggers a built-in fallback. Check the event log and replay affected matches after fixing the driver.

**Only load code you trust.** Imported JavaScript runs on your computer. Save a separate copy before changing browsers or moving the page.
