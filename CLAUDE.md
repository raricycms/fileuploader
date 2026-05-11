# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概览

基于 Node.js + Express 的文件共享网站，支持公开/私密文件管理。前端使用原生 HTML/CSS/JS，后端是单文件 Express 服务器（`server.js`），文件存储在本地文件系统中。

## 常用命令

```bash
npm install          # 安装依赖
npm start            # 生产模式启动 (node server.js)
npm run dev          # 开发模式启动 (nodemon server.js)
npm audit            # 安全检查
```

没有测试套件。启动前需要将 `config.example.json` 复制为 `config.json` 并修改其中的敏感配置。

## 架构

### 后端 (`server.js`)
单个 Express 应用文件，包含所有路由和中间件：

- **认证**: Session-based（express-session），密码用 bcrypt 哈希，`requireAuth` 中间件保护写操作
- **文件上传**: Multer，目标目录由 `req.body.fileType` 决定，`blockedMimeTypes` 配置文件类型黑名单
- **路径安全**: 所有文件操作使用 `path.join(baseDir, userInput)` 后检查 `fullPath.startsWith(baseDir)` 防止路径遍历
- **安全头**: CSP、X-Frame-Options、HSTS、X-Content-Type-Options 等均已在中间件中设置

### 前端 (`public/`)
- `index.html` - 中文界面，包含标签页（公开/私密）、上传控件、面包屑导航、文件列表
- `script.js` - 所有前端逻辑：API 调用、标签切换、文件上传（含进度条）、文件夹递归浏览、登录/登出
- `style.css` - 完整样式

### 配置 (`config.json`)
敏感文件，已加入 `.gitignore`。结构：
- `server.port` / `server.sessionSecret`
- `auth.username` / `auth.password`（明文存储，启动时 bcrypt 加密）
- `uploads.maxFileSize`（MB）/ `uploads.blockedMimeTypes`（支持 `type/*` 通配符）
- `files.publicDir` / `files.privateDir`（相对或绝对路径）

### 文件存储 (`files/`)
运行时生成，已加入 `.gitignore`：`files/public/` 和 `files/private/` 分别存放公开和私密文件。

## API 路由

| 路由 | 认证 | 说明 |
|------|------|------|
| `POST /api/login` | 否 | 用户名+密码登录 |
| `POST /api/logout` | 否 | 销毁 session |
| `GET /api/check-auth` | 否 | 返回当前认证状态 |
| `GET /api/files/:type?subpath=` | private 时需要 | 列出文件（type=public/private） |
| `POST /api/upload` | 是 | 上传文件（multipart, fileType 字段决定目标） |
| `GET /api/download/:type/*` | private 时需要 | 下载文件 |
| `POST /api/mkdir` | 是 | 创建文件夹（body: type, path, name） |
| `DELETE /api/delete/:type/*` | 是 | 递归删除文件或文件夹 |

## 注意

- 配置文件 `config.json` 不能提交到 Git
- 所有文件操作路由对私密文件 (`type=private`) 强制检查 `req.session.isAuthenticated`
- `path.join` 在 Windows 上会生成反斜杠路径，代码中使用 `.replace(/\\/g, '/')` 统一为前斜杠返回给前端
