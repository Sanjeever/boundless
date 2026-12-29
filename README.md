# 无垠（Boundless）博客

一个基于 VitePress 的简洁、现代、功能完备的个人博客，用于记录与分享。

## 功能特性

- 深色/浅色主题切换，舒适阅读
- 文章摘要与标签，便捷浏览
- 中英双语站点与归档页
- RSS 订阅（中文与英文）
- 高清图片预览
- 自定义字体与基础 SEO（含 Sitemap、OG/Twitter Cards）
- 评论系统支持 Giscus（当前默认关闭）

## 快速开始

```bash
git clone https://github.com/Sanjeever/boundless.git
cd boundless

npm i -g pnpm
pnpm i
pnpm docs:dev
```

## 构建与部署

```bash
pnpm docs:build
```

构建产物位于 `docs/.vitepress/dist`，包含中英文索引 `/llms.txt`、`/en/llms.txt` 和每页的 Markdown 文件。静态托管时，在页面路径末尾加上 `/index.md` 即可读取，例如 `/about/index.md`。

本站通过 Cloudflare Workers Builds 执行 `wrangler deploy`，将构建产物作为静态资源发布。页面地址始终返回 HTML，`Link` 响应头提供对应语言的索引和当前页的 Markdown 地址。构建后可用 `pnpm dlx wrangler dev` 在本地预览静态文件和 `docs/public/_headers` 中配置的响应头。

## 目录说明

- `docs/` 内容根目录（包含中文与英文站点）
- `docs/.vitepress/` 站点配置与主题代码
- `docs/posts/**` 与 `docs/en/posts/**` 博客文章目录

## 专辑封面维护

专辑数据保存在 `docs/.vitepress/data/albums.json`。其中 `cover` 字段使用 [Cover Art Archive](https://coverartarchive.org) 提供的封面图片，地址格式如下：

```text
https://coverartarchive.org/release-group/<RELEASE_GROUP_MBID>/front-500
```

`RELEASE_GROUP_MBID` 需要通过 [MusicBrainz](https://musicbrainz.org) 查询：

1. 在 MusicBrainz 搜索专辑。
2. 核对歌手、发行年份和专辑类型，确认找到正确的 release group。
3. 打开 release group 页面，从页面地址中复制 MBID。例如，页面地址为 `https://musicbrainz.org/release-group/c6af3dfb-e48a-4d3f-b184-dbfc1863f384` 时，MBID 即 `c6af3dfb-e48a-4d3f-b184-dbfc1863f384`。
4. 将 MBID 拼接到 Cover Art Archive 的 `front-500` 地址中。
5. 把完整地址写入 `docs/.vitepress/data/albums.json` 对应专辑的 `cover` 字段。

```json
{
  "cover": "https://coverartarchive.org/release-group/c6af3dfb-e48a-4d3f-b184-dbfc1863f384/front-500"
}
```

页面不会直接请求 `cover` 中的第三方地址。封面会以
`docs/public/images/albums/<id>.jpg` 的形式随站点部署，并由 Cloudflare 的静态资源网络
分发；`cover` 字段继续作为原始来源记录。

新增专辑或删除本地封面后，运行以下命令同步缺失文件：

```bash
pnpm sync:album-covers
```

命令默认跳过已有文件。如果修改了已有专辑的封面来源，可以先删除对应的本地文件再
运行同步命令，或覆盖刷新全部封面：

```bash
pnpm sync:album-covers -- --force
```

同步生成的本地封面需要提交到仓库，不要将下载步骤放入站点构建流程。

## AI 技能

项目在 `.agents/skills/` 中维护以下技能。外部安装技能的来源与版本校验信息记录在 `skills-lock.json`；项目自定义技能不在其中。可以在向 AI 助手提出任务时直接描述需求，或点名技能名称。

### 博客写作

来源：项目自定义

| 技能 | 用途 | 用例 |
| --- | --- | --- |
| `boundless-blog-writing` | 按本站既有的中英文语料起草、续写、改写或润色博客文章。它会区分技术实践、项目发布、技术观点、随笔和教程等体裁，要求内容具体、可核实并说明适用边界；中英文稿保持事实一致，但英文不逐句翻译。 | “使用 `boundless-blog-writing` 写一篇关于给 CLI 工具增加结构化交互的中英文文章：说明真实痛点、实现取舍、已知限制和可运行的配置。” |

### 前端视觉设计

来源：[Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)

| 技能 | 用途 | 用例 |
| --- | --- | --- |
| `design-taste-frontend` | 面向落地页、作品集和网站改版的设计与实现指引，先理解需求和现有设计，再选择合适的版式、字体、色彩与组件，避免模板化界面。 | “使用 `design-taste-frontend` 为博客新增一页作品集：先审视现有 VitePress 主题，再给出与现有站点协调的页面方案。” |

### 界面与动效设计

来源：[emilkowalski/skills](https://github.com/emilkowalski/skills)

| 技能 | 用途 | 用例 |
| --- | --- | --- |
| `animation-vocabulary` | 根据对动效外观或手感的模糊描述，反查准确的专业术语，并辨析容易混淆的相近效果，便于与设计师或 AI 沟通。 | “使用 `animation-vocabulary` 告诉我：抽屉拖过边界后产生阻力、松手再弹回的效果叫什么？” |
| `apple-design` | 将 Apple 的流体界面原则应用到 Web，指导手势跟随、弹簧动效、动量、可中断过渡、半透明材质、排版与减少动态效果等设计。 | “使用 `apple-design` 设计移动端文章目录抽屉：拖动时紧跟手指，释放后根据速度决定展开或收起，并支持中途反向操作。” |
| `emil-design-eng` | 以 Emil Kowalski 的设计工程理念打磨组件、交互反馈和动画决策，关注频率、目的、缓动、时长、变换原点及其他不易察觉但会累积影响体验的细节。 | “使用 `emil-design-eng` 审查当前博客的下拉菜单和按钮交互，并用 Before/After 表格给出改进建议。” |
| `review-animations` | 针对单次代码变更中的动效进行严格审查，检查动效目的与使用频率、缓动和时长、物理感、可中断性、性能、无障碍与整体一致性。 | “使用 `review-animations` 审查这次提交里新增的弹窗入场动画，指出阻塞合并的问题并给出明确修改值。” |

## 许可证

本仓库的所有代码与文章内容均采用 MIT License。
详见 [LICENSE](./LICENSE)。

## 致谢

本项目在搭建过程中参考并部分沿用了以下优秀开源项目的思路与实现，特此感谢：

- https://github.com/Justin3go/justin3go.com
