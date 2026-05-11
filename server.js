const express = require('express');
const multer = require('multer');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const app = express();

// 加载配置文件
let config;
try {
  config = require('./config.json');
} catch (error) {
  console.error('配置文件加载失败，请确保 config.json 文件存在');
  process.exit(1);
}

const PORT = config.server.port || 3000;

// 创建文件存储目录
const publicDir = path.resolve(config.files.publicDir || './files/public');
const privateDir = path.resolve(config.files.privateDir || './files/private');

if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
if (!fs.existsSync(privateDir)) fs.mkdirSync(privateDir, { recursive: true });

// 用户配置
const USERNAME = config.auth.username;
const PASSWORD_HASH = bcrypt.hashSync(config.auth.password, 10);

// 中间件配置
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// 安全头设置
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;");
  next();
});
app.use(session({
  secret: config.server.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: { 
    maxAge: 24 * 60 * 60 * 1000, // 24小时
    httpOnly: true,              // 防止XSS攻击
    secure: process.env.NODE_ENV === 'production', // 生产环境使用HTTPS
    sameSite: 'strict'           // CSRF防护
  }
}));

// 文件上传配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const fileType = req.body.fileType || 'public';
    const uploadPath = fileType === 'private' ? privateDir : publicDir;
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // 安全文件名处理：正确处理中文编码
    let safeFilename = file.originalname;
    
    // 确保文件名使用正确的编码
    if (Buffer.isBuffer(safeFilename)) {
      safeFilename = safeFilename.toString('utf8');
    }
    
    // 移除路径遍历
    safeFilename = safeFilename.replace(/\.\./g, '_');
    
    // 移除Windows非法字符（保留中文）
    safeFilename = safeFilename.replace(/[\\/:*?"<>|]/g, '_');
    
    // 限制文件名长度
    safeFilename = safeFilename.substring(0, 255);
    
    // 如果文件名为空，使用时间戳
    if (!safeFilename || safeFilename.trim() === '') {
      safeFilename = 'file_' + Date.now();
    }
    
    cb(null, safeFilename);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: (config.uploads.maxFileSize || 100) * 1024 * 1024 } // 使用配置文件中的文件大小限制
});

// 认证中间件
const requireAuth = (req, res, next) => {
  if (req.session.isAuthenticated) {
    next();
  } else {
    res.status(401).json({ error: '需要登录' });
  }
};

// 登录路由
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  if (username === USERNAME && bcrypt.compareSync(password, PASSWORD_HASH)) {
    req.session.isAuthenticated = true;
    req.session.username = username;
    res.json({ success: true, message: '登录成功' });
  } else {
    res.status(401).json({ success: false, error: '用户名或密码错误' });
  }
});

// 登出路由
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true, message: '已登出' });
});

// 检查登录状态
app.get('/api/check-auth', (req, res) => {
  res.json({ 
    isAuthenticated: !!req.session.isAuthenticated,
    username: req.session.username 
  });
});

// 获取文件列表
app.get('/api/files/:type', (req, res) => {
  const { type } = req.params;
  const { subpath = '' } = req.query;
  
  if (type !== 'public' && type !== 'private') {
    return res.status(400).json({ error: '无效的文件类型' });
  }
  
  // 检查私密文件访问权限
  if (type === 'private' && !req.session.isAuthenticated) {
    return res.status(401).json({ error: '需要登录才能访问私密文件' });
  }
  
  const baseDir = type === 'private' ? privateDir : publicDir;
  const targetPath = path.join(baseDir, subpath);
  
  // 安全检查：确保路径在允许的目录内
  if (!targetPath.startsWith(baseDir)) {
    return res.status(400).json({ error: '无效的路径' });
  }
  
  try {
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: '路径不存在' });
    }
    
    const files = fs.readdirSync(targetPath, { withFileTypes: true, encoding: 'utf8' }).map(dirent => {
      const fullPath = path.join(targetPath, dirent.name);
      const stats = fs.statSync(fullPath);
      
      // 确保文件名使用正确的编码
      let fileName = dirent.name;
      if (Buffer.isBuffer(fileName)) {
        fileName = fileName.toString('utf8');
      }
      
      return {
        name: fileName,
        isDirectory: dirent.isDirectory(),
        size: stats.size,
        modified: stats.mtime,
        path: path.join(subpath, fileName).replace(/\\/g, '/'),
        type: type
      };
    });
    
    res.json(files);
  } catch (error) {
    res.status(500).json({ error: '读取文件列表失败' });
  }
});

// 文件上传
app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '没有选择文件' });
  }
  
  // 文件类型安全检查（黑名单方式）
  const blockedTypes = config.uploads.blockedMimeTypes || [];
  if (blockedTypes.length > 0) {
    const fileMimeType = req.file.mimetype;
    const isBlocked = blockedTypes.some(blockedType => {
      if (blockedType.endsWith('/*')) {
        const baseType = blockedType.slice(0, -2);
        return fileMimeType.startsWith(baseType);
      }
      return fileMimeType === blockedType;
    });
    
    if (isBlocked) {
      // 删除已上传的危险文件
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: '禁止上传的文件类型' });
    }
  }
  
  res.json({ 
    success: true, 
    message: '文件上传成功',
    filename: req.file.filename,
    type: req.body.fileType || 'public'
  });
});

// 文件下载
app.get('/api/download/:type/*', (req, res) => {
  const { type } = req.params;
  const filePath = req.params[0];
  
  if (type !== 'public' && type !== 'private') {
    return res.status(400).json({ error: '无效的文件类型' });
  }
  
  // 检查私密文件访问权限
  if (type === 'private' && !req.session.isAuthenticated) {
    return res.status(401).json({ error: '需要登录才能下载私密文件' });
  }
  
  const baseDir = type === 'private' ? privateDir : publicDir;
  const fullPath = path.join(baseDir, filePath);
  
  // 安全检查
  if (!fullPath.startsWith(baseDir) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: '文件不存在' });
  }
  
  if (fs.statSync(fullPath).isDirectory()) {
    return res.status(400).json({ error: '不能下载文件夹' });
  }
  
  // 正确处理中文文件名下载
  const filename = path.basename(fullPath);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.download(fullPath);
});

// 创建文件夹
app.post('/api/mkdir', requireAuth, (req, res) => {
  const { type, path: dirPath, name } = req.body;
  
  if (!type || !name) {
    return res.status(400).json({ error: '缺少必要参数' });
  }
  
  const baseDir = type === 'private' ? privateDir : publicDir;
  const fullPath = path.join(baseDir, dirPath || '', name);
  
  // 安全检查
  if (!fullPath.startsWith(baseDir)) {
    return res.status(400).json({ error: '无效的路径' });
  }
  
  try {
    fs.mkdirSync(fullPath, { recursive: true });
    res.json({ success: true, message: '文件夹创建成功' });
  } catch (error) {
    res.status(500).json({ error: '创建文件夹失败' });
  }
});

// 删除文件/文件夹
app.delete('/api/delete/:type/*', requireAuth, (req, res) => {
  const { type } = req.params;
  const targetPath = req.params[0];
  
  const baseDir = type === 'private' ? privateDir : publicDir;
  const fullPath = path.join(baseDir, targetPath);
  
  // 安全检查
  if (!fullPath.startsWith(baseDir) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: '文件或文件夹不存在' });
  }
  
  try {
    const deleteRecursive = (path) => {
      if (fs.statSync(path).isDirectory()) {
        fs.readdirSync(path).forEach(file => {
          const curPath = path.join(path, file);
          deleteRecursive(curPath);
        });
        fs.rmdirSync(path);
      } else {
        fs.unlinkSync(path);
      }
    };
    
    deleteRecursive(fullPath);
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    res.status(500).json({ error: '删除失败' });
  }
});

// 提供前端页面
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`文件共享工具运行在 http://localhost:${PORT}`);
  console.log(`用户名: ${config.auth.username}`);
  console.log('密码: [配置文件中设置]');
  console.log('文件存储目录:');
  console.log(`  公开文件: ${publicDir}`);
  console.log(`  私密文件: ${privateDir}`);
});