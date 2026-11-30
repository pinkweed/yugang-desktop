# 鱼缸

把 Markdown 收成卡片，放在自己 Mac 上的鱼缸里。21 天没打开会沉底，30 天会被捞起。

A local Markdown tank for Apple Silicon Macs.

## 这是什么

鱼缸在本机起一个只监听 `127.0.0.1` 的页面，默认端口 `53880`。把整理好的 `.md` 拖进页面，或点选文件导入，会变成可以展开阅读的卡片，图片可以放大。可以新建鱼缸，也可以在已有鱼缸之间切换。用关键词投喂之后，相关的卡片更容易被游到眼前。

一张卡如果 21 天没有打开，会沉到缸底。沉底后仍可拖动，松手会再落下。30 天没有打开，会进入「已捞起」，可以再放回池中。

数据写在解压目录里的 `data/`。这个目录第一次启动后才会出现。换电脑时，把整个文件夹带走即可。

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
