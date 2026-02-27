// Popup JavaScript

// 与 background 通信的辅助函数
async function sendMessage(type, data) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, data }, (response) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else if (response?.success) {
        resolve(response.data);
      } else {
        reject(new Error(response?.error || 'Unknown error'));
      }
    });
  });
}

// DOM 元素
const elements = {
  masterToggle: document.getElementById('masterToggle'),
  statusText: document.getElementById('statusText'),
  activeRulesCount: document.getElementById('activeRulesCount'),
  openOptionsBtn: document.getElementById('openOptionsBtn'),
  addQuickRuleBtn: document.getElementById('addQuickRuleBtn'),
  clearLogsBtn: document.getElementById('clearLogsBtn'),
  recentLogs: document.getElementById('recentLogs'),
  helpLink: document.getElementById('helpLink')
};

// 拦截日志
let interceptLogs = [];

// 初始化
async function init() {
  await loadStatus();
  await loadRules();
  bindEvents();
  loadLogs();
}

// 加载启用状态
async function loadStatus() {
  try {
    const enabled = await sendMessage('GET_ENABLED');
    elements.masterToggle.checked = enabled;
    updateStatusUI(enabled);
  } catch (error) {
    console.error('Failed to load status:', error);
  }
}

// 加载规则
async function loadRules() {
  try {
    const rules = await sendMessage('GET_RULES');
    const enabledRules = rules.filter(r => r.enabled);
    elements.activeRulesCount.textContent = `${enabledRules.length} 条规则生效中`;
  } catch (error) {
    console.error('Failed to load rules:', error);
  }
}

// 更新状态 UI
function updateStatusUI(enabled) {
  if (enabled) {
    elements.statusText.textContent = '已启用';
    elements.statusText.classList.remove('disabled');
  } else {
    elements.statusText.textContent = '已禁用';
    elements.statusText.classList.add('disabled');
  }
}

// 绑定事件
function bindEvents() {
  // 主开关
  elements.masterToggle.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    try {
      await sendMessage('SET_ENABLED', { enabled });
      updateStatusUI(enabled);
      showNotification(enabled ? '插件已启用' : '插件已禁用');
    } catch (error) {
      console.error('Failed to set enabled:', error);
      elements.masterToggle.checked = !enabled;
      showNotification('操作失败', 'error');
    }
  });

  // 打开配置页面
  elements.openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });

  // 快速添加规则
  elements.addQuickRuleBtn.addEventListener('click', async () => {
    // 获取当前标签页的 URL
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.url) {
        const url = new URL(tab.url);
        const domain = url.hostname;

        // 创建基于当前域名的规则
        const rule = {
          name: `${domain} 规则`,
          urlPattern: domain.replace(/\./g, '\\.') + '.*',
          enabled: true,
          description: `自动创建的规则，匹配 ${domain}`,
          requestModifier: {
            enabled: false,
            type: 'replace',
            replaceContent: ''
          },
          responseModifier: {
            enabled: false,
            type: 'replace',
            replaceContent: ''
          }
        };

        await sendMessage('SAVE_RULE', rule);
        showNotification('已创建规则，请前往配置页面完善');

        // 打开配置页面
        setTimeout(() => {
          chrome.runtime.openOptionsPage();
          window.close();
        }, 1000);
      }
    } catch (error) {
      console.error('Failed to create quick rule:', error);
      showNotification('创建规则失败', 'error');
    }
  });

  // 清除日志
  elements.clearLogsBtn.addEventListener('click', () => {
    interceptLogs = [];
    renderLogs();
    showNotification('日志已清除');
  });

  // 帮助链接
  elements.helpLink.addEventListener('click', (e) => {
    e.preventDefault();
    // 打开帮助页面或显示帮助信息
    alert(`使用帮助：

1. 点击"规则配置"打开配置页面
2. 添加规则，设置 URL 匹配模式
3. 选择请求或响应修改方式
4. 启用规则后即可生效

支持三种修改方式：
- 完全替换：替换整个 body
- 正则替换：使用正则表达式匹配替换
- JSON 修改：修改 JSON 对象的指定字段`);
  });
}

// 加载日志（模拟）
function loadLogs() {
  // 从 storage 加载日志
  chrome.storage.local.get('intercept_logs', (result) => {
    interceptLogs = result.intercept_logs || [];
    renderLogs();
  });
}

// 渲染日志
function renderLogs() {
  if (interceptLogs.length === 0) {
    elements.recentLogs.innerHTML = '<p class="empty">暂无记录</p>';
    return;
  }

  const recentLogs = interceptLogs.slice(-5).reverse();
  elements.recentLogs.innerHTML = recentLogs.map(log => `
    <div class="log-item">
      <span class="log-url" title="${escapeHtml(log.url)}">${escapeHtml(truncateUrl(log.url))}</span>
      <span class="log-status ${log.action}">${log.action === 'modified' ? '已修改' : '已拦截'}</span>
    </div>
  `).join('');
}

// 截断 URL
function truncateUrl(url, maxLength = 35) {
  if (url.length <= maxLength) return url;
  return url.substring(0, maxLength - 3) + '...';
}

// HTML 转义
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 显示通知
function showNotification(message, type = 'success') {
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 6px;
    color: white;
    font-size: 12px;
    z-index: 10000;
    animation: fadeIn 0.3s ease-out;
    background: ${type === 'error' ? '#ef4444' : '#22c55e'};
  `;
  notification.textContent = message;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = 'fadeOut 0.3s ease-out';
    setTimeout(() => notification.remove(), 300);
  }, 2000);
}

// 添加动画样式
const style = document.createElement('style');
style.textContent = `
  @keyframes fadeIn {
    from { opacity: 0; transform: translateX(-50%) translateY(-10px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
  }
  @keyframes fadeOut {
    from { opacity: 1; transform: translateX(-50%) translateY(0); }
    to { opacity: 0; transform: translateX(-50%) translateY(-10px); }
  }
`;
document.head.appendChild(style);

// 监听来自 content script 的日志消息
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'LOG_INTERCEPT') {
    interceptLogs.push(message.data);
    // 只保留最近 50 条
    if (interceptLogs.length > 50) {
      interceptLogs = interceptLogs.slice(-50);
    }
    // 保存到 storage
    chrome.storage.local.set({ intercept_logs: interceptLogs });
    renderLogs();
  }
});

// 初始化
document.addEventListener('DOMContentLoaded', init);
