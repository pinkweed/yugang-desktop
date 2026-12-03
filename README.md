# 鱼缸

你是否随手记录了太多灵感，最后却又没能用上，或难以再刺激自己将其使用。
让我们把零碎的灵感做成卡片，像养小鱼一样在让它们活在 Mac 里的一口缸中。

网页、图片、音频，或不想忘的一句话——放进缸里，它们就会变成卡片自己游起来。点开即看即听，标题、主图、正文与来源一目了然；采集网页时只留核心内容，不把整站冗余搬进缸里。

- 自由掌控： 支持同时养多口缸、给卡片换色、暂停游动，或拉远视角俯瞰整池。
- 自然代谢： 21 天未打开的卡片会沉入缸底，30 天自动捞出，需要时随时放回。
- 完全本地： 整口缸只活在你的电脑里，数据绝不上传任何服务器。

免费下载使用。目前仅支持 Apple Silicon Mac。

## 环境

- Apple Silicon 的 Mac。
- 请自己安装 Node.js。终端里执行 `node -v` 能显示版本即可。用 Homebrew 安装时，`/opt/homebrew/bin/node` 也可以。还没有的话，到 <https://nodejs.org/> 安装。

## 安装与运行

从 [Releases](https://github.com/pinkweed/yugang-desktop/releases/tag/v1.0) 下载 `鱼缸-v1.0.zip`，解压得到 `鱼缸-v1.0` 文件夹。压缩包里已经带有 `node_modules`，解压后即可运行。

`lib/`、`node_modules/` 和 `package.json` 留在这个文件夹里，一起使用。

1. 双击 `启动鱼缸.app`。成功后浏览器打开 <http://127.0.0.1:53880/>。
2. 应用没有签名。第一次若提示无法打开：按住 Control 键点 `启动鱼缸.app`，选择「打开」，再点「仍要打开」。
3. 要停掉时，双击 `停止鱼缸.app`。

从本仓库检出源码来运行时，在含有 `package.json` 的目录执行 `npm install`，让 `node_modules` 出现在 `lib/` 和 `package.json` 旁边，再双击 `启动鱼缸.app`。

操作细节见 [使用说明.md](使用说明.md)。

## 目录

| 路径 | 内容 |
| --- | --- |
| `启动鱼缸.app`、`停止鱼缸.app` | 启动、停止本文件夹里的服务 |
| `server.mjs`、`lib/` | 本地服务 |
| `dist/` | 页面和资源 |
| `package.json` | 依赖声明 |
| `data/` | 你的数据。第一次启动后生成，不进入版本库 |

## 权利

欢迎免费下载和使用；源码只供查阅，未经允许不得复制、修改后再分发。保留所有权利。全文见 [COPYRIGHT](COPYRIGHT)。

---

# Yugang

Have you casually recorded too many inspirations, only to end up not using them, or finding it hard to spur yourself to use them again?
Let us turn scattered inspirations into cards, and, like keeping little fish, let them live in a tank on your Mac.

Web pages, images, audio, or a sentence you do not want to forget — put them in the tank, and they become cards that swim on their own. Click to view or listen. The title, main image, body, and source are clear at a glance. When collecting a web page, only the core content is kept; the redundant rest of the site is not brought into the tank.

- Full control: Supports keeping several tanks at the same time, changing card colors, pausing swimming, or zooming out to look down over the whole pond.
- Natural metabolism: A card that has not been opened for 21 days sinks to the bottom of the tank. After 30 days it is automatically pulled out, and you can put it back whenever needed.
- Fully local: The whole tank lives only on your computer. Data is never uploaded to any server.

Free to download and use. Currently only Apple Silicon Macs are supported.

## Requirements

- An Apple Silicon Mac.
- Install Node.js yourself. In Terminal, `node -v` should print a version. If you installed it with Homebrew, `/opt/homebrew/bin/node` also works. If you do not have it yet, install it from <https://nodejs.org/>.

## Install and run

Download `Yugang-v1.0-en.zip` from [Releases](https://github.com/pinkweed/yugang-desktop/releases/tag/v1.0), and unzip it to get the `Yugang-v1.0-en` folder. The archive already includes `node_modules`, so it can run after unzipping. The Chinese package on the same Release is `鱼缸-v1.0.zip`.

Keep `lib/`, `node_modules/`, and `package.json` in this folder, and use them together.

1. Double-click `Start Yugang.app`. On success, the browser opens <http://127.0.0.1:53880/>.
2. The app is not signed. If macOS says it cannot be opened the first time: hold the Control key and click `Start Yugang.app`, choose Open, then click Open Anyway.
3. To stop it, double-click `Stop Yugang.app`.

If you run it from a source checkout of this repository, run `npm install` in the directory that contains `package.json`, so `node_modules` appears beside `lib/` and `package.json`, then double-click `启动鱼缸.app`.

For operating details, see `User Guide.md` in the unzipped English folder.

## Directory

| Path | Contents |
| --- | --- |
| `启动鱼缸.app`, `停止鱼缸.app` | Start and stop the service in this folder |
| `server.mjs`, `lib/` | Local service |
| `dist/` | Page and assets |
| `package.json` | Dependency declaration |
| `data/` | Your data. Created after the first launch. Not stored in the repository |

## Rights

Free to download and use. The source is for reading only. Do not copy it, modify it, and then redistribute it without permission. All rights reserved. Full text: [COPYRIGHT](COPYRIGHT).
