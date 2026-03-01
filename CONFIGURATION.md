# 配置文件说明

## 配置文件结构

项目使用 `config.json` 文件来管理所有配置项，包括敏感信息如账号密码。

### 配置文件示例

创建 `config.json` 文件（基于 `config.example.json` 模板）：

```json
{
  "server": {
    "port": 3000,
    "sessionSecret": "your-super-secret-session-key-change-this-in-production"
  },
  "auth": {
    "username": "raricy",
    "password": "raricyfile123456"
  },
  "uploads": {
    "maxFileSize": 100,
    "allowedMimeTypes": [
      "image/*",
      "application/pdf",
      "text/plain",
      "application/msword",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/zip",
      "application/x-rar-compressed"
    ]
  },
  "files": {
    "publicDir": "./files/public",
    "privateDir": "./files/private"
  }
}
```

## 配置项说明

### server 配置
- `port`: 服务器端口号（默认：3000）
- `sessionSecret`: Session加密密钥，生产环境必须修改

### auth 配置
- `username`: 登录用户名
- `password`: 登录密码（明文存储，服务器启动时自动加密）

### uploads 配置
- `maxFileSize`: 最大文件大小（MB，默认：100MB）
- `allowedMimeTypes`: 允许上传的文件类型列表

### files 配置
- `publicDir`: 公开文件存储目录
- `privateDir`: 私密文件存储目录

## 安全注意事项

1. **保护配置文件**: `config.json` 文件包含敏感信息，已添加到 `.gitignore`
2. **修改默认密码**: 生产环境务必修改默认密码
3. **Session密钥**: 生产环境必须修改sessionSecret
4. **文件存储目录**: 可以配置为绝对路径，确保有足够权限

## 部署说明

### 首次部署
1. 复制 `config.example.json` 为 `config.json`
2. 修改 `config.json` 中的配置项
3. 启动服务器：`npm start`

### 更新配置
1. 修改 `config.json` 文件
2. 重启服务器使配置生效

### 环境变量支持（可选）

如果需要支持环境变量，可以修改 `server.js` 中的配置加载逻辑：

```javascript
// 支持环境变量覆盖
const config = {
  server: {
    port: process.env.PORT || configFile.server.port,
    sessionSecret: process.env.SESSION_SECRET || configFile.server.sessionSecret
  },
  auth: {
    username: process.env.AUTH_USERNAME || configFile.auth.username,
    password: process.env.AUTH_PASSWORD || configFile.auth.password
  }
  // ... 其他配置
};
```

## 故障排除

### 配置文件加载失败
- 确保 `config.json` 文件存在且格式正确
- 检查JSON语法是否正确
- 确保文件有读取权限

### 配置修改不生效
- 重启服务器使配置生效
- 检查配置项名称和类型是否正确
- 查看服务器启动日志确认配置加载