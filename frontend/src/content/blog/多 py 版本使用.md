---
title: '多 py 版本使用'
description: 'Lorem ipsum dolor sit amet'
pubDate: 'March 10 2026'
heroImage: '../../assets/blog-placeholder-3.jpg'
tags:
  - AI
  - Python
---
# 前言

对于开发者而言，同语言通常有不同版本，而 python 作为前后兼容性较差的语言，通常需要用户自行进行适配

# 准备工具

- Termux -> linux 虚拟终端
- proot-distro -> Termux 中 Docker 替代品
- Python - 3.11.3 -> 调用 AI 模型
- Gemma-2-2b-it -> 开源模型文件(是 HuggingFace 模型都可以)
- 8G 内存手机

# 具体步骤
---
## 1. 部署 Ubuntu 环境

Termux 环境是模拟 Linux 终端，缺少真正的运行环境，相较于手动补全环境，直接部署 Ubuntu 更加方便。
除此之外，Transformer 和 Torch 专门适配了部分 Python 版本，因此最好手动指定 Python 版本。而 Termux pkg 提供的 Python 是 Termux pkg 团队专门适配过的版本，与实际需求 Python 版本存在差异，需要手动下载 Python 并配置环境。

*pyvenv 会接管 bash 的命令，每次输入命令都会启动 pyvenv 环境，因此会导致明显的卡顿问题，所以不使用 pyvenv*

### 1.1 安装 proot-distro

> [!INFO]
> 相关信息
> [proot-distro](https://github.com/termux/proot-distro) 开源地址
> [[proot-distro 基本功能]]

```bash
pkg install proot-distro
```

如果找不到 proot-distro 则需要更新一下 pkg 的源

```bash
pkg update && pkg upgrade
```

### 1.2 安装 Ubuntu 容器

```bash
proot-distro install ubuntu
```

## 2. 安装 Python 解释器环境

由于 Termux 的 Python 版本是经过 Termux pkg 维护团队适配修改过的，因此需要手动从镜像源下载 Python 文件

### 2.1 进入 Ubuntu 容器

```bash
proot-distro login ubuntu
```

### 2.2 下载并解压 Python 3.11.3 文件

自行选择路径存放 Python 环境

```bash
mkdir /home/.env && cd /home/.env
wget https://mirrors.huaweicloud.com/python/3.11.3/Python-3.11.3.tgz
```
```bash
tar -xzvf Python-3.11.3.tgz
```

### 2.3 配置环境变量

```bash
vim ~/.bashrc
```

进入 .bashrc 文件之后在文件末尾添加如下内容

```shell
export PATH="/home/.env/python-3.11.3/bin:$PATH"
export LD_LIBRARY="/home/.env/python-3.11.3/lib:$LD_LIBRARY_PATH"
```

编写并保存之后需要重新加载环境变量

```bash
source ~/.bashrc
```

## 3. 运行模型

使用 Gemma-2-2b-it 进行部署，实际可以运用其他模型
*Gemma 官方描述所说，Gemma 模型是专门适配手机的模型，比其 Qwen 或 DeepSeek 对于手机的适配要好一些*

### 3.1 下载 HuggingFace 模型文件

```bash
cd /home/huggingface/
git clone https://huggingface.co/google/gemma-2-2b-it
```

### 3.2 配置 Python 项目

> [!INFO]
> 相关信息
> [[Python uv 基本功能]]

Python 的项目管理工具有很多，采用 uv 进行项目管理

#### 3.2.1 安装并配置 uv

没有进入 venv 虚拟环境的情况下，pip 下载的库文件是全局共享的，对于 uv 这种通用项目管理工具，安装在全局环境是最好的。

```bash
pip install uv
```