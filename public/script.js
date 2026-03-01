let currentTab = 'public';
let currentPath = '';
let isAuthenticated = false;

// 页面加载时检查认证状态
document.addEventListener('DOMContentLoaded', function() {
    checkAuthStatus();
    loadFileList(currentTab, currentPath);
    
    // 确保上传组件初始状态正确
    document.getElementById('upload-section').classList.add('hidden');
});

// 检查认证状态
async function checkAuthStatus() {
    try {
        const response = await fetch('/api/check-auth');
        const data = await response.json();
        
        isAuthenticated = data.isAuthenticated;
        updateAuthUI(data.isAuthenticated, data.username);
        
        if (isAuthenticated) {
            document.getElementById('upload-section').classList.remove('hidden');
        }
    } catch (error) {
        console.error('检查认证状态失败:', error);
    }
}

// 更新认证UI
function updateAuthUI(authenticated, username) {
    const loginForm = document.getElementById('login-form');
    const userInfo = document.getElementById('user-info');
    const currentUser = document.getElementById('current-user');
    const uploadSection = document.getElementById('upload-section');
    
    if (authenticated) {
        loginForm.classList.add('hidden');
        userInfo.classList.remove('hidden');
        uploadSection.classList.remove('hidden');
        currentUser.textContent = username;
    } else {
        loginForm.classList.remove('hidden');
        userInfo.classList.add('hidden');
        uploadSection.classList.add('hidden');
    }
}

// 登录
async function login() {
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    if (!username || !password) {
        showMessage('请输入用户名和密码', 'error');
        return;
    }
    
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showMessage('登录成功', 'success');
            await checkAuthStatus();
            loadFileList(currentTab, currentPath);
        } else {
            showMessage(data.error || '登录失败', 'error');
        }
    } catch (error) {
        showMessage('登录请求失败', 'error');
        console.error('登录失败:', error);
    }
}

// 登出
async function logout() {
    try {
        await fetch('/api/logout', { method: 'POST' });
        showMessage('已登出', 'success');
        await checkAuthStatus();
        loadFileList(currentTab, currentPath);
    } catch (error) {
        console.error('登出失败:', error);
    }
}

// 切换标签
function switchTab(tab) {
    currentTab = tab;
    currentPath = '';
    
    // 更新标签按钮状态
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    updateBreadcrumb();
    loadFileList(currentTab, currentPath);
}

// 加载文件列表
async function loadFileList(type, path) {
    const fileList = document.getElementById('file-list');
    fileList.innerHTML = '<div class="loading">加载中...</div>';
    
    try {
        const url = `/api/files/${type}?subpath=${encodeURIComponent(path)}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '加载文件列表失败');
        }
        
        const files = await response.json();
        displayFileList(files);
    } catch (error) {
        fileList.innerHTML = `<div class="error">${error.message}</div>`;
        console.error('加载文件列表失败:', error);
    }
}

// 显示文件列表
function displayFileList(files) {
    const fileList = document.getElementById('file-list');
    
    if (files.length === 0) {
        fileList.innerHTML = '<div class="loading">文件夹为空</div>';
        return;
    }
    
    // 排序：文件夹在前，文件在后，按名称排序
    files.sort((a, b) => {
        if (a.isDirectory && !b.isDirectory) return -1;
        if (!a.isDirectory && b.isDirectory) return 1;
        return a.name.localeCompare(b.name);
    });
    
    const fileListHTML = files.map(file => {
        const size = file.isDirectory ? '-' : formatFileSize(file.size);
        const modified = new Date(file.modified).toLocaleString('zh-CN');
        
        return `
            <div class="file-item" onclick="handleFileClick('${file.type}', '${file.path}', ${file.isDirectory})">
                <div class="file-icon ${file.isDirectory ? 'folder' : 'file'}">
                    ${file.isDirectory ? '📁' : '📄'}
                </div>
                <div class="file-info">
                    <div class="file-name">${escapeHtml(file.name)}</div>
                    <div class="file-details">
                        大小: ${size} | 修改时间: ${modified}
                    </div>
                </div>
                <div class="file-actions">
                    ${!file.isDirectory ? `
                        <button class="download-btn" onclick="event.stopPropagation(); downloadFile('${file.type}', '${file.path}')">
                            下载
                        </button>
                    ` : ''}
                    ${isAuthenticated ? `
                        <button class="delete-btn" onclick="event.stopPropagation(); deleteFile('${file.type}', '${file.path}', ${file.isDirectory})">
                            删除
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
    
    fileList.innerHTML = fileListHTML;
}

// 处理文件点击（进入文件夹）
function handleFileClick(type, path, isDirectory) {
    if (isDirectory) {
        currentPath = path;
        updateBreadcrumb();
        loadFileList(currentTab, currentPath);
    }
}

// 更新面包屑导航
function updateBreadcrumb() {
    const breadcrumb = document.getElementById('breadcrumb');
    const pathParts = currentPath.split('/').filter(part => part);
    
    let breadcrumbHTML = '<span class="breadcrumb-item" onclick="navigateTo(\'\')">根目录</span>';
    
    let currentPathAccumulated = '';
    pathParts.forEach((part, index) => {
        currentPathAccumulated += '/' + part;
        breadcrumbHTML += `
            <span class="breadcrumb-item" onclick="navigateTo('${currentPathAccumulated}')">
                ${escapeHtml(part)}
            </span>
        `;
    });
    
    breadcrumb.innerHTML = breadcrumbHTML;
}

// 导航到指定路径
function navigateTo(path) {
    currentPath = path;
    updateBreadcrumb();
    loadFileList(currentTab, currentPath);
}

// 下载文件
async function downloadFile(type, path) {
    try {
        const url = `/api/download/${type}/${encodeURIComponent(path)}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '下载失败');
        }
        
        const blob = await response.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = path.split('/').pop();
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(downloadUrl);
        
        showMessage('文件下载开始', 'success');
    } catch (error) {
        showMessage(error.message, 'error');
        console.error('下载失败:', error);
    }
}

// 上传文件
async function uploadFiles() {
    const fileInput = document.getElementById('file-input');
    const fileType = document.getElementById('file-type').value;
    
    if (!fileInput.files.length) {
        showMessage('请选择要上传的文件', 'error');
        return;
    }
    
    const progressSection = document.getElementById('upload-progress');
    const progressBar = progressSection.querySelector('.progress');
    const progressText = document.getElementById('progress-text');
    
    progressSection.classList.remove('hidden');
    
    for (let i = 0; i < fileInput.files.length; i++) {
        const file = fileInput.files[i];
        const formData = new FormData();
        formData.append('file', file);
        formData.append('fileType', fileType);
        
        try {
            progressText.textContent = `上传中: ${file.name} (${i + 1}/${fileInput.files.length})`;
            progressBar.style.width = `${((i + 1) / fileInput.files.length) * 100}%`;
            
            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || '上传失败');
            }
            
            const data = await response.json();
            showMessage(`文件 ${file.name} 上传成功`, 'success');
            
        } catch (error) {
            showMessage(`文件 ${file.name} 上传失败: ${error.message}`, 'error');
            console.error('上传失败:', error);
        }
    }
    
    // 重置上传状态
    fileInput.value = '';
    progressSection.classList.add('hidden');
    progressBar.style.width = '0%';
    
    // 刷新文件列表
    loadFileList(currentTab, currentPath);
}

// 创建文件夹
async function createFolder() {
    const folderName = prompt('请输入文件夹名称:');
    if (!folderName) return;
    
    const fileType = document.getElementById('file-type').value;
    
    try {
        const response = await fetch('/api/mkdir', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                type: fileType,
                path: currentPath,
                name: folderName
            })
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '创建文件夹失败');
        }
        
        showMessage('文件夹创建成功', 'success');
        loadFileList(currentTab, currentPath);
    } catch (error) {
        showMessage(error.message, 'error');
        console.error('创建文件夹失败:', error);
    }
}

// 删除文件/文件夹
async function deleteFile(type, path, isDirectory) {
    const itemType = isDirectory ? '文件夹' : '文件';
    const itemName = path.split('/').pop();
    
    if (!confirm(`确定要删除${itemType} "${itemName}" 吗？此操作不可撤销。`)) {
        return;
    }
    
    try {
        const response = await fetch(`/api/delete/${type}/${encodeURIComponent(path)}`, {
            method: 'DELETE'
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '删除失败');
        }
        
        showMessage(`${itemType}删除成功`, 'success');
        loadFileList(currentTab, currentPath);
    } catch (error) {
        showMessage(error.message, 'error');
        console.error('删除失败:', error);
    }
}

// 工具函数
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showMessage(message, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = type;
    messageDiv.textContent = message;
    
    const main = document.querySelector('main');
    main.insertBefore(messageDiv, main.firstChild);
    
    setTimeout(() => {
        messageDiv.remove();
    }, 5000);
}

// 允许拖拽上传
document.addEventListener('DOMContentLoaded', function() {
    const fileList = document.getElementById('file-list');
    
    fileList.addEventListener('dragover', function(e) {
        e.preventDefault();
        fileList.style.backgroundColor = '#f0f8ff';
    });
    
    fileList.addEventListener('dragleave', function(e) {
        e.preventDefault();
        fileList.style.backgroundColor = '';
    });
    
    fileList.addEventListener('drop', function(e) {
        e.preventDefault();
        fileList.style.backgroundColor = '';
        
        if (!isAuthenticated) {
            showMessage('请先登录才能上传文件', 'error');
            return;
        }
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            const fileInput = document.getElementById('file-input');
            fileInput.files = files;
            uploadFiles();
        }
    });
});