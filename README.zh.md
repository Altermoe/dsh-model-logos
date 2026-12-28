# dsh-model-logos

> English: [README.md](README.md)

为你真正在用的模型配上品牌标记 —— 内置图形、你自己的图片，以及动态图标 —— 一个为 DeepSeek Harness（DSH）Web 界面写的小插件。

![DeepSeek、千问、OpenAI 和 Google 在浅色与深色主题下的底板、配色，以及 20 px 下原始比例与按图标优化的对比](docs/preview-appearance.png)

## 为什么需要图标？

模型列表曾经很短。如今它是一片人海：DeepSeek、GPT、Claude、Gemini、Qwen、GLM、Kimi、豆包、Llama、Mistral……全都显示成同样的灰色文字。逐个读名字，是找到想要那个的办法；认出一枚标记，是不用读就能找到的办法。这就是图标成立的全部理由：它把选择从「回忆」变成「识别」。

最需要它的地方是输入区的模型按钮 —— 你发送消息前最后会看一眼的控件。界面用一串文字回答「这是哪个模型？」；而一枚标记能一眼回答，就像手机桌面不会只是一列应用名称。名字只差一个后缀的模型也很容易点错，标记能在发送前拦住这个错误。

默认尺寸下，13 px 标签旁的标记为 20 px，紧凑按钮里的标记为 16 px。[查看浅色与深色下的输入区模型按钮和菜单](docs/preview-composer.png)

「设置 → 模型」把这一点体现得更直白：提供商行显示的是路由 id（例如 `anthropic`）或显示名，添加提供商下拉框又是一串 id，模型编辑器则是一格格文本输入框。一枚 Logo 让每一行有了凭形状就能找到的轮廓，也让选择通道可以靠看，而不是靠拼写。

插件里还有第二个更安静的想法：**一个模型可以有两个品牌。** _厂商_（vendor）是提供它的通道 —— OpenRouter、火山引擎、一个本地中转。_模型_（model）是你在对话的对象 —— Claude、Qwen、DeepSeek。在聚合器的一行里，这是两个不同的答案，所以它们得到两枚不同的标记，插件也谨慎地不让其中一个冒充另一个。

## 它长什么样

在「设置 → 模型」中，提供商行和编辑器标题左侧会预留标记位，默认宽 22 px。官方通道显示厂商标记，手写提供商留空占位，**点击图标位即可为提供方选择图标**。每个模型行开头也有图标位，显示模型标记或可点击的虚线占位。添加提供商的下拉框会显示 Logo，插件自己的入口位于设置导航。以下两个界面均由校验脚本根据宿主的页面标记渲染。[模型设置页](docs/preview-settings.png) · [图标选择器](docs/preview-picker.png)

## 你得到什么

- **输入区和模型选择器** —— 模型按钮、选择器顶部和各选项行都显示相应模型的标记。输入区空间不足时，紧凑按钮使用同一个模型的图标，没有可显示的模型图标时保留内置图标。团队模式下，紧凑按钮保留团队图标，展开后同时显示模型和团队图标。点击、搜索、勾选状态和推理强度标签仍归内置选择器所有。模型名称旁会显示宿主目录提供的本地化徽标。
- **DSH 0.4.x 的辅助模型** —— 在「设置 → 模型」中选择默认辅助模型，或在「插件」中给单个任务指定模型时，按钮都会显示所选模型的图标。菜单中能唯一识别的模型也会显示图标。「自动」「使用辅助模型」「使用主模型」和推理等级选项保留原样。
- **设置 → 模型** —— 每个提供商行和提供商编辑器标题左侧都保留标记位：官方通道填入厂商 Logo，手写提供商留空占位；每个模型行开头也预留图标位（还没有把握时在图标位里显示虚线占位，标记出现时文字不会挪动）；盖在原生提供商 `<select>` 上的自定义下拉框带 Logo（原生 select 仍留在下面作为状态来源）。两处标记位都在弹窗第一帧绘制之前就位 —— 装饰在 DOM 监视回调里同步执行（早于布局），而不是等定时器 —— 所以再次打开设置时不会先露出没有标记位的行、再横向跳一下。
- **「模型图标」页面** —— 提供方和模型的每一行左侧显示当前图标，右侧使用等宽的「默认 / 自定义」切换器。点击「默认」恢复自动识别。列表也包含宿主实时目录中的模型，例如已登录的 DeepSeek 账号提供的模型。目录外的模型可以通过「手动指定」设置图标。在「手动设置」的对应行点击「默认」并确认，即可移除这项设置。
- **随时可用的选择器** —— 在「设置 → 模型」里点击模型图标或提供方的图标位，或在「模型图标」页面点击对应行的「自定义」，即可打开选择器。已经使用自定义图标时，也可以再次点击「自定义」更换图标。选择图标后生效。点击弹窗外的空白处或关闭按钮，会保留当前图标。自定义图标的创建、重命名与删除也在这个弹窗里完成。
- **动态自定义图标** —— 自定义图标可以循环播放：编辑器把 GIF、WebP、APNG、AVIF 动图或短视频采样成 sprite atlas，并在你选择的分面上播放，海报帧始终兜底。见[动态图标](#动态图标)。

除此之外都是围绕现有界面添加的；禁用插件会移除这些装饰，让页面恢复原样。

## 选择图标

在 **设置 → 模型图标 → 图标外观** 中，可以分别设置底板（图块或透明）、配色（品牌原色或随主题自适应的灰度）和尺寸（小、默认、大）。初始设置为图块、品牌原色和默认尺寸。在「编辑范围」里选中一枚内置图标，就可以单独覆盖它的底板或配色，所有使用这枚图标的位置会同步生效。两项可以分别恢复「跟随全局」。尺寸对所有图标统一生效，输入区紧凑模型按钮的点击范围在三个档位下保持一致。

如果透明底的 DeepSeek 鲸鱼在千问旁边显得偏小，在「全局默认」下把 **视觉尺寸** 从 **原始比例** 切到 **按图标优化**。插件会根据内置图形的轮廓和留白分别缩放，输入区按钮、模型菜单和设置列表会同步更新。这个选项可以搭配任意尺寸档位，也适用于带底板的图标。自定义图标沿用保存时的裁切。

插件会先自动匹配 —— 根据模型 id 和名称、再根据提供商给出一个「初始」图标。这是有用的默认值，不是规则，每个模型都可以覆盖：

- **自动识别** —— 回到自动匹配的结果；
- **不使用图标** —— 这个模型不显示品牌标记；
- **首字母图标** —— 用名称生成一个确定性的色块，适合那些既不想冒充品牌、又希望看起来像有意为之的本地或小众模型；
- **厂商图标** —— 公司或渠道的标记（Anthropic、Google、OpenRouter、LM Studio、Strata、vLLM、Xinference 等）；
- **模型图标** —— 模型产品的标记（Claude、Gemma、千问、LongCat、OLMo、LFM 等）。

**提供方的图标同样可以配置。** 在「设置 → 模型」里点击提供方名称左侧的图标位，或在「模型图标」页面的提供方行点击「自定义」，即可打开提供方的图标选择器。可以选择厂商标记、首字母图标、「不使用图标」，也可以恢复自动识别。中转和本地服务等手动添加的提供方也可以使用内置或自定义图标。

如果你用 Basalt 在本地运行模型，可以在「厂商」标签页搜索 **Basalt**，手动选中它的图标。各个模型仍保留自己的图标。

**自定义图标。** 打开选择器的「自定义」标签页，点「+ 新建」进入编辑器。起一个名字，选一张本地图片，在方形取景框里拖动、缩放，保存时裁成 128×128 的方形图标。图标以裁剪后的 PNG（超过体积预算时转 WebP）存进 DSH 用户设置文档的 `customIcons` 字段，覆盖值记录为 `custom:<id>` —— 和 `modelIcons` / `providerIcons` 是同一份文档，随配置走，不依赖浏览器 localStorage，也不产生网络请求。自定义图标按边长的 6/24 比例裁剪圆角，20 px 时圆角为 5 px，22 px 时为 5.5 px，36 px 时为 9 px。自定义图标可以用于任意模型或提供方。点击卡片上的铅笔可以重命名，点击垃圾桶可以直接删除。重命名编辑器也提供「删除」。确认后会在同一次写入中清除引用该图标的设置，相关提供方和模型将恢复自动识别。

编辑器顶部的第二个类型 tab「动态」会把动图或短视频变成循环图标 —— 那套流程单独写在[动态图标](#动态图标)里。

图片裁剪与取景使用 MIT 许可的 [react-easy-crop](https://github.com/ValentineH/react-easy-crop)，不是手写的拖拽框。上限：40 枚自定义图标、名称 24 个字符、静态图片 12 MB；整个自定义图标文档不超过 3 MiB。

两枚真实导出 —— 一枚 128×128 静态 PNG、一枚带 atlas 的 24 帧动态 WebP —— 连同原样的 `customIcons` 片段和导入步骤放在 [`examples/custom-icons/`](examples/custom-icons/)。它们来自真实配置档，不是为文档重画的示意图。

[自定义图标编辑器的方形裁剪与缩放](docs/preview-custom-icon-demo.png)

提供方覆盖存在 `providerIcons`，模型覆盖存在 `modelIcons`，自定义图标存在 `customIcons`，三者互不冲突；提供方覆盖优先于官方渠道表，未知渠道仍回退为确定性的字母色块。

在搜索框下方可以切换「厂商」「模型」「自定义」三个标签页。打开时优先显示已保存图标所在的标签页。编辑提供方时默认打开「厂商」，编辑模型时默认打开「模型」。搜索会同时匹配三个标签页中的图标，标签旁的数字显示各自的匹配数量。有些公司和模型共用一枚图形（DeepSeek、Mistral、MiniMax），这些标记放在模型组，官方渠道行复用同一枚 artwork；当两者确实不同时 —— Anthropic≠Claude、Google≠Gemini、Alibaba≠Qwen、ByteDance≠豆包 —— 选择器会同时提供两枚标记，而不是让其中一枚冒充另一枚。

厂商和模型图标按可量化的网络知名度排序。排序快照综合 GitHub、npm、Wikipedia、Hugging Face 与 B 站信号，让常用的标记排在前面。方法与原始数据见 [`docs/rankings.md`](docs/rankings.md)。

模型覆盖项绑定在 `provider + model` 这一对上，所以两个提供商服务同名模型时可以显示不同标记；提供方覆盖则只按路由 id 记录。它们保存在 DSH 用户设置文档里（配置档的 `cordis.patch.yml`）—— `modelIcons`、`providerIcons`、自定义图标的 `customIcons`（含每枚图标可选的 `motion` 采样记录）、图标外观和 `playback` 播放策略 —— 和其他偏好放在一起，不用 localStorage，也不产生任何网络请求。

## 动态图标

自定义图标不必是静止的。在编辑器里切到「动态」，插件就接受 GIF、WebP、APNG、AVIF 动图，或 MP4 / WebM 短视频：在本地解码，把最多两秒采样成 4–24 帧，并在首帧海报旁保存一条横向的 sprite atlas。整个过程不上传，运行时也不拉取任何东西；它和别的标记一样，仍随设置文档一起走。

示例是一段更长的舞蹈 GIF 截出的两秒（20 帧、10 fps）。整块画布就是工作区：默认播放采样结果，切到「原片」后同一个方框变成当前帧上的裁剪面 —— 滚轮（或触控板双指）缩放裁剪，裁剪已到缩放上下限时手势交还给对话框继续滚动。拖动时间轴或播放头时会暂停播放、松手后恢复，采样与体积只在松手后更新一轮，拖动过程中不会重新编码。时间轴显示片段总长并自带缩放，帧数滑杆下方的采样条可以直接跳到某一帧，四种预览尺寸（20 / 22 / 36 / 64 px）按真实大小并排渲染。体积条常驻在「保存」旁边的底栏里：拖动裁剪框只会重新裁剪已解码的帧，体积随之更新而不会重新解码整段素材。超出预算时，「自动瘦身」会按固定的「画质 → 帧数 → 边长」阶梯逐项尝试，说明改了什么，并支持一键恢复 —— 截图就是走完这一步后的结果。[预览动态样例](docs/preview-motion-sample.gif) · [查看载入样例的动态采样导演台](docs/preview-motion-studio-demo.png)

播放策略按界面分面配置，位于「模型图标」页面底部：会话输入框默认 **始终播放**，设置 → 模型、模型图标页与图标选择器默认 **仅交互播放**，每一项也都可以关闭。所有分面都尊重系统的「减少动态效果」设置；选择器里的动态图标还带一枚小小的「动」角标，不播放时也能认出来。[查看分面播放设置](docs/preview-playback-settings.png)

海报永远是兜底：旧版客户端、损坏的 atlas 或开启减少动态效果的系统会画首帧，而不是丢掉图标，所以动态图标永远不会比静态图标更差。素材上限：动图 24 MB、视频 64 MB；单枚图标的 atlas 不超过 128 KiB。

## 诚实面对的情况

- **厂商 Logo 只属于官方通道。** 中转、自建服务器或本地 URL 背后没有厂商品牌，所以没有厂商 Logo —— 编造一个出来就是在撒谎。名称左侧的标记位仍然保留（留空）让各行对齐；每个官方通道都有标记，冷门通道回退为确定性的字母色块。这个空的图标位是可以点的：插件不会替你编造品牌，但会让你自己选一个。
- **没把握的模型不会被留白。** 设置里的那一行会预留图标位并显示虚线占位，一点就能打开选择器 —— 真正的标记出现时名称不会跳动。
- **仍可按名称识别模型。** 紧凑按钮的悬停提示和无障碍标签保留模型名，选择器也会在图标旁显示名称。

## 安装

从 npm 安装已发布的包到 DSH 配置档。npm 包内已带预构建的 `client.js` / `index.js`，
无需本机构建、Node.js 工具链或构建授权：

```sh
dsh plugin --profile web add dsh-model-logos
```

当前源码支持 **DSH 0.3.x（从 0.3.0-rc.1 起）** 和 **0.4.x**，包括 `0.4.0-alpha.1` 和 `0.4.0-rc.1`。DSH 加载插件前会检查已安装包的 `engines.dsh` 范围（`>=0.3.0-rc.1 <0.5.0-0`）。

也可以直接添加公开仓库。源码安装会在本机构建插件 —— 仓库的 `prepare` 脚本会执行
`pnpm run build` —— 因此需要 Node.js ≥ 24.22.2 与 pnpm，市场上首次安装时也会请求一次构建授权：

```sh
dsh plugin --profile web add github:Altermoe/dsh-model-logos
```

不用 npm 又想跳过构建，可以从
[最新发布](https://github.com/Altermoe/dsh-model-logos/releases/latest) 下载
`dsh-model-logos.tgz`，直接安装这个文件：

```sh
dsh plugin --profile web add ./dsh-model-logos.tgz
```

本地检出也可以走插件管理器安装：

```
plugin_manager action=install_bundle target=<指向本目录的绝对路径>
```

然后刷新 Web 界面。插件在「插件」里显示为 **Model Logos** / **模型 Logo**；禁用它就会移除装饰，恢复原本的界面。

## 关于这些图标

每枚内置标记都是自包含的 24×24 SVG，圆角底板和品牌图形可以独立控制。默认尺寸下，图标在输入区模型标签里为 20 px，在设置列表中为 22 px，在图标选择器的预览中为 36 px。所有图形都随插件提供。

图形不是靠肉眼重画的，而是来自固定版本的官方矢量集 —— [`@lobehub/icons-static-svg`](https://github.com/lobehub/lobe-icons) 1.102.0（MIT），加上 Simple Icons（CC0）的 Xiaomi，以及取自本应用 Web 前端的 DeepSeek 官方鲸鱼 —— 由入库的导入脚本统一收进同样的方块。构建检查会把生成的路径数据与已提交的上游文件逐条比对，所以想改一枚标记，只能改它的来源。少数例外在源码里注明：Radius 没有官方图形；AWS 保留官方 smile 符号，因为完整字标在图标尺寸下不可读；Xiaomi 保留 Simple Icons 的「mi」。智谱 / GLM 的 Z、Gemini 的极光、Strata 的三条横杠和 Basalt 的六边形由脚本从 `reference/derived/` 中固定版本的上游文件离线重建。

目录中共有 64 个厂商选项和 47 个模型选项。12 月这批新增了 38 种独立图形，另有 14 个模型家族共用发布方标志。每项都附有官方项目或 Hugging Face 模型卡。[来源清单](docs/catalog-sources.md)

原先偏差最明显的标记从来源层修正：Claude 换成官方不规则实心放射状、Ollama 换成正面看镜头的羊驼、豆包换成官方女性形象，替换掉旧的齿轮、侧脸剪影和聊天气泡。MiniMax 2025 年的波形与 Mistral 的像素方块 M 保留此前校正过的形状。品牌 Logo 是其所有者的商标，在此仅用于标识实际使用的提供商或模型。

## 开发

工具链要求 Node.js ≥ 24.22.2 与 pnpm（确切版本由 `packageManager` 固定）。`client.js` 与 `index.js` 是生成的构建产物 —— 不要手工编辑。

```sh
pnpm install          # 安装依赖；prepare 脚本同时构建两个产物
pnpm run build        # 修改 src/** 后重新生成 client.js + index.js
pnpm run verify       # 完整门禁：类型检查、lint、格式化、测试、图标/排序校验、构建、产物一致性
pnpm run verify:dom   # 用同一份构建产物在无头 Edge 中逐个验证 DSH 版本夹具
pnpm run verify:dom --dsh-version 0.3.0-rc.1  # 单独复现一个 CI 任务
pnpm run verify:host ../deepseek-harness/apps/cli  # 可选，用已构建的 DSH CLI 在隔离环境验证真实界面
pnpm run preview      # 生成完整图集到 .preview/，同时更新 README 的精简示例图
pnpm run logo:check   # 校验入库图标与固定版本官方矢量一致
pnpm run rank:check   # 校验选择器顺序与提交的热度快照一致
```

### 发布（维护者）

npm 包是非 scoped 的公开包。`pnpm publish` 会先执行 `prepublishOnly`（完整 `verify`
门禁），再把生成的 `client.js` / `index.js` 打进包。一次发布是一个只改 `version`、
`docs/engineering.md` 验证日志与 `docs/awesome-plugin.md` §8 发布记录的提交；npm 版本、
tag 与 release 资产必须指向同一个提交。

`scripts/` 下的两个交互式脚本会跑完整流程。它们不会保存或打印凭证：npm 认证用 pnpm
自己已登录的凭证（或你导出的 `NPM_TOKEN`），GitHub 认证用 `gh` 登录、`GH_TOKEN` /
`GITHUB_TOKEN`，或本次临时输入的 token。

```sh
pnpm run release:dry-run    # 预演：检查仓库状态、凭证、打包，不发布任何东西
pnpm run release            # 门禁、发布提交、推送、tag、npm 发布、资产、GitHub release
```

`release:dry-run` 只验证不发布；它会校验凭证、试打包并打印完整计划（加 `--gates`
还会跑完整门禁）。`release` 在每个破坏性步骤前询问，npm 双因素授权要求交互式终端
（脚本会打印授权链接，授权后继续），失败后可用 `--from <step>` 从指定步骤续跑。
两者都尊重环境里的 `EDGE`、`DSH_WEB_URL` 与常规代理变量。

两个脚本都锁定在 `main` 上：分支是常量而非选项，且在每个破坏性步骤（提交、推送、
tag、发布、打包、GitHub release）前都会复查。`prepublishOnly` 会先执行
`pnpm run guard:release-branch`，因此直接在其他分支上运行 `pnpm publish` 也会在门禁
之前被拒绝。

手动执行时等价于：

```sh
pnpm run verify
git commit -am "chore: bump the version to X"   # 版本 + 发布记录
git push origin main
git tag -a vX -m "dsh-model-logos X" && git push origin vX
pnpm publish --access public                    # prepublishOnly 会再跑一次 verify
pnpm pack                                       # 同一棵树 → dsh-model-logos-X.tgz
gh release create vX dsh-model-logos.tgz --title "dsh-model-logos X" --notes-file notes.md
```

`pnpm pack` 产出的文件名带版本号，附到 release 前改名为版本无关的
`dsh-model-logos.tgz`；`latest/download/` 按字面文件名匹配，带版本号会在下次发布时 404。
发布记录里同时记下它的 SHA-256。

发布新版本前先提升 `version`，并建立对应的附注 `v<version>` tag 与 release（`v0.6.0`、`0.7.0`……）；tag 必须与 `package.json` 的版本一致，否则商店与 `dshmarket` 会显示一个 npm 上并不存在的版本。发布后用
`pnpm view dsh-model-logos version` 确认版本，再用
`dsh plugin --profile web add dsh-model-logos` 在干净配置档里验证安装。

模块图、贡献规则与验证日志在 [`docs/engineering.md`](docs/engineering.md)；运行时契约与设计决策在 [`docs/architecture.md`](docs/architecture.md)。

## 相关文档

- [`docs/prior-art.md`](docs/prior-art.md) · [中文版](docs/prior-art.zh-CN.md) —— 这个插件与其他 DSH 图标插件的关系。
- [`docs/awesome-plugin.md`](docs/awesome-plugin.md) —— 上架元数据与提交清单。
