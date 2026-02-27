// Options Page JavaScript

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
  rulesContainer: document.getElementById('rulesContainer'),
  emptyState: document.getElementById('emptyState'),
  ruleModal: document.getElementById('ruleModal'),
  importModal: document.getElementById('importModal'),
  exportModal: document.getElementById('exportModal'),
  modalTitle: document.getElementById('modalTitle'),
  ruleForm: document.getElementById('ruleForm'),
  addRuleBtn: document.getElementById('addRuleBtn'),
  importBtn: document.getElementById('importBtn'),
  exportBtn: document.getElementById('exportBtn'),
  saveBtn: document.getElementById('saveBtn'),
  cancelBtn: document.getElementById('cancelBtn'),
  confirmImportBtn: document.getElementById('confirmImportBtn'),
  closeBtns: document.querySelectorAll('.close-btn'),
  enableAllToggle: document.getElementById('enableAllToggle')
};

// 当前编辑的规则 ID
let editingRuleId = null;

// 初始化
async function init() {
  await loadRules();
  bindEvents();
}

// 加载规则列表
async function loadRules() {
  try {
    const rules = await sendMessage('GET_RULES');
    renderRules(rules);
    updateEnableAllToggle(rules);
  } catch (error) {
    console.error('Failed to load rules:', error);
    showNotification('加载规则失败', 'error');
  }
}

// 渲染规则列表
function renderRules(rules) {
  if (!rules || rules.length === 0) {
    elements.rulesContainer.innerHTML = '';
    elements.emptyState.style.display = 'block';
    return;
  }

  elements.emptyState.style.display = 'none';

  elements.rulesContainer.innerHTML = rules.map(rule => `
    <div class="rule-card ${rule.enabled ? '' : 'disabled'}" data-id="${rule.id}">
      <div class="rule-header">
        <div>
          <div class="rule-title">${escapeHtml(rule.name)}</div>
          ${rule.description ? `<div class="rule-description">${escapeHtml(rule.description)}</div>` : ''}
        </div>
        <div class="rule-actions">
          <label class="switch">
            <input type="checkbox" class="rule-toggle" data-id="${rule.id}" ${rule.enabled ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
          <button class="btn btn-small btn-secondary edit-rule" data-id="${rule.id}">编辑</button>
          <button class="btn btn-small btn-danger delete-rule" data-id="${rule.id}">删除</button>
        </div>
      </div>
      <div class="rule-info">
        <div class="rule-info-item">
          <span class="rule-info-label">URL:</span>
          <span class="rule-info-value">${escapeHtml(rule.urlPattern)}</span>
        </div>
        ${rule.requestModifier?.enabled ? '<span class="badge badge-request">请求修改</span>' : ''}
        ${rule.responseModifier?.enabled ? '<span class="badge badge-response">响应修改</span>' : ''}
      </div>
    </div>
  `).join('');

  // 绑定规则卡片事件
  bindRuleCardEvents();
}

// 绑定规则卡片事件
function bindRuleCardEvents() {
  // 切换规则启用状态
  document.querySelectorAll('.rule-toggle').forEach(toggle => {
    toggle.addEventListener('change', async (e) => {
      const id = e.target.dataset.id;
      const enabled = e.target.checked;
      console.log('[Options] Toggling rule:', id, 'to', enabled);
      try {
        await sendMessage('TOGGLE_RULE', { id, enabled });
        await loadRules();
        showNotification(enabled ? '规则已启用' : '规则已禁用');
      } catch (error) {
        console.error('Failed to toggle rule:', error);
        showNotification('操作失败', 'error');
        // 恢复开关状态
        e.target.checked = !enabled;
      }
    });
  });

  // 编辑规则
  document.querySelectorAll('.edit-rule').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.target.dataset.id;
      editRule(id);
    });
  });

  // 删除规则
  document.querySelectorAll('.delete-rule').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.target.dataset.id;
      console.log('[Options] Deleting rule:', id);
      if (confirm('确定要删除这条规则吗？')) {
        try {
          await sendMessage('DELETE_RULE', { id });
          await loadRules();
          showNotification('规则已删除');
        } catch (error) {
          console.error('Failed to delete rule:', error);
          showNotification('删除失败', 'error');
        }
      }
    });
  });
}

// 绑定全局事件
function bindEvents() {
  // 添加规则
  elements.addRuleBtn.addEventListener('click', () => {
    editingRuleId = null;
    elements.modalTitle.textContent = '添加规则';
    resetForm();
    openModal(elements.ruleModal);
  });

  // 保存规则
  elements.saveBtn.addEventListener('click', saveRule);

  // 取消
  elements.cancelBtn.addEventListener('click', () => {
    closeModal(elements.ruleModal);
  });

  // 关闭按钮
  elements.closeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      closeModal(elements.ruleModal);
    });
  });

  // 点击模态框外部关闭
  elements.ruleModal.addEventListener('click', (e) => {
    if (e.target === elements.ruleModal) {
      closeModal(elements.ruleModal);
    }
  });

  // 请求修改器类型切换
  document.getElementById('requestModifierType').addEventListener('change', (e) => {
    updateModifierPanels('request', e.target.value);
  });

  // 响应修改器类型切换
  document.getElementById('responseModifierType').addEventListener('change', (e) => {
    updateModifierPanels('response', e.target.value);
  });

  // 启用/禁用请求修改器
  document.getElementById('requestModifierEnabled').addEventListener('change', (e) => {
    const panel = document.getElementById('requestModifierPanel');
    panel.style.display = e.target.checked ? 'block' : 'none';
  });

  // 启用/禁用响应修改器
  document.getElementById('responseModifierEnabled').addEventListener('change', (e) => {
    const panel = document.getElementById('responseModifierPanel');
    panel.style.display = e.target.checked ? 'block' : 'none';
  });

  // 导入规则
  elements.importBtn.addEventListener('click', () => {
    document.getElementById('importJson').value = '';
    openModal(elements.importModal);
  });

  // 确认导入
  elements.confirmImportBtn.addEventListener('click', async () => {
    const json = document.getElementById('importJson').value.trim();
    if (!json) {
      showNotification('请输入规则 JSON', 'error');
      return;
    }

    try {
      const rules = JSON.parse(json);
      if (!Array.isArray(rules)) {
        throw new Error('规则格式错误：必须是数组');
      }

      // 逐个保存规则
      for (const rule of rules) {
        await sendMessage('SAVE_RULE', rule);
      }

      await loadRules();
      closeModal(elements.importModal);
      showNotification(`成功导入 ${rules.length} 条规则`);
    } catch (error) {
      console.error('Import failed:', error);
      showNotification('导入失败: ' + error.message, 'error');
    }
  });

  // 导出规则
  elements.exportBtn.addEventListener('click', async () => {
    try {
      const rules = await sendMessage('GET_RULES');
      document.getElementById('exportJson').value = JSON.stringify(rules, null, 2);
      openModal(elements.exportModal);
    } catch (error) {
      console.error('Export failed:', error);
      showNotification('导出失败', 'error');
    }
  });

  // 复制到剪贴板
  document.getElementById('copyBtn').addEventListener('click', () => {
    const json = document.getElementById('exportJson');
    json.select();
    document.execCommand('copy');
    showNotification('已复制到剪贴板');
  });

  // 启用/禁用所有规则
  elements.enableAllToggle.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    try {
      const rules = await sendMessage('GET_RULES');
      for (const rule of rules) {
        await sendMessage('TOGGLE_RULE', { id: rule.id, enabled });
      }
      await loadRules();
      showNotification(enabled ? '所有规则已启用' : '所有规则已禁用');
    } catch (error) {
      console.error('Failed to toggle all rules:', error);
      showNotification('操作失败', 'error');
    }
  });
}

// 更新修改器面板显示
function updateModifierPanels(type, modifierType) {
  // 隐藏所有面板
  document.getElementById(`${type}ReplacePanel`).classList.add('hidden');
  document.getElementById(`${type}RegexPanel`).classList.add('hidden');
  document.getElementById(`${type}JsonPanel`).classList.add('hidden');

  // 显示对应面板
  document.getElementById(`${type}${modifierType.charAt(0).toUpperCase() + modifierType.slice(1)}Panel`).classList.remove('hidden');
}

// 保存规则
async function saveRule() {
  const formData = {
    id: editingRuleId,
    name: document.getElementById('ruleName').value.trim(),
    urlPattern: document.getElementById('urlPattern').value.trim(),
    description: document.getElementById('ruleDescription').value.trim(),
    enabled: true,
    requestModifier: {
      enabled: document.getElementById('requestModifierEnabled').checked,
      type: document.getElementById('requestModifierType').value,
      replaceContent: document.getElementById('requestReplaceContent').value,
      searchPattern: document.getElementById('requestSearchPattern').value,
      replacePattern: document.getElementById('requestReplacePattern').value,
      jsonPath: document.getElementById('requestJsonPath').value,
      jsonValue: parseJsonValue(document.getElementById('requestJsonValue').value)
    },
    responseModifier: {
      enabled: document.getElementById('responseModifierEnabled').checked,
      type: document.getElementById('responseModifierType').value,
      replaceContent: document.getElementById('responseReplaceContent').value,
      searchPattern: document.getElementById('responseSearchPattern').value,
      replacePattern: document.getElementById('responseReplacePattern').value,
      jsonPath: document.getElementById('responseJsonPath').value,
      jsonValue: parseJsonValue(document.getElementById('responseJsonValue').value)
    }
  };

  // 验证必填字段
  if (!formData.name) {
    showNotification('请输入规则名称', 'error');
    return;
  }

  if (!formData.urlPattern) {
    showNotification('请输入 URL 匹配模式', 'error');
    return;
  }

  try {
    await sendMessage('SAVE_RULE', formData);
    closeModal(elements.ruleModal);
    await loadRules();
    showNotification(editingRuleId ? '规则已更新' : '规则已创建');
  } catch (error) {
    console.error('Failed to save rule:', error);
    showNotification('保存失败', 'error');
  }
}

// 解析 JSON 值
function parseJsonValue(value) {
  if (!value.trim()) return null;
  try {
    return JSON.parse(value);
  } catch (e) {
    return value;
  }
}

// 编辑规则
async function editRule(id) {
  try {
    const rules = await sendMessage('GET_RULES');
    const rule = rules.find(r => r.id === id);
    if (!rule) {
      showNotification('规则不存在', 'error');
      return;
    }

    editingRuleId = id;
    elements.modalTitle.textContent = '编辑规则';

    // 填充表单
    document.getElementById('ruleId').value = rule.id;
    document.getElementById('ruleName').value = rule.name || '';
    document.getElementById('urlPattern').value = rule.urlPattern || '';
    document.getElementById('ruleDescription').value = rule.description || '';

    // 请求修改器
    if (rule.requestModifier) {
      document.getElementById('requestModifierEnabled').checked = rule.requestModifier.enabled;
      document.getElementById('requestModifierType').value = rule.requestModifier.type || 'replace';
      document.getElementById('requestReplaceContent').value = rule.requestModifier.replaceContent || '';
      document.getElementById('requestSearchPattern').value = rule.requestModifier.searchPattern || '';
      document.getElementById('requestReplacePattern').value = rule.requestModifier.replacePattern || '';
      document.getElementById('requestJsonPath').value = rule.requestModifier.jsonPath || '';
      document.getElementById('requestJsonValue').value = rule.requestModifier.jsonValue !== null
        ? JSON.stringify(rule.requestModifier.jsonValue)
        : '';

      document.getElementById('requestModifierPanel').style.display = rule.requestModifier.enabled ? 'block' : 'none';
      updateModifierPanels('request', rule.requestModifier.type || 'replace');
    }

    // 响应修改器
    if (rule.responseModifier) {
      document.getElementById('responseModifierEnabled').checked = rule.responseModifier.enabled;
      document.getElementById('responseModifierType').value = rule.responseModifier.type || 'replace';
      document.getElementById('responseReplaceContent').value = rule.responseModifier.replaceContent || '';
      document.getElementById('responseSearchPattern').value = rule.responseModifier.searchPattern || '';
      document.getElementById('responseReplacePattern').value = rule.responseModifier.replacePattern || '';
      document.getElementById('responseJsonPath').value = rule.responseModifier.jsonPath || '';
      document.getElementById('responseJsonValue').value = rule.responseModifier.jsonValue !== null
        ? JSON.stringify(rule.responseModifier.jsonValue)
        : '';

      document.getElementById('responseModifierPanel').style.display = rule.responseModifier.enabled ? 'block' : 'none';
      updateModifierPanels('response', rule.responseModifier.type || 'replace');
    }

    openModal(elements.ruleModal);
  } catch (error) {
    console.error('Failed to load rule:', error);
    showNotification('加载规则失败', 'error');
  }
}

// 重置表单
function resetForm() {
  elements.ruleForm.reset();
  document.getElementById('ruleId').value = '';
  document.getElementById('requestModifierPanel').style.display = 'none';
  document.getElementById('responseModifierPanel').style.display = 'none';
  updateModifierPanels('request', 'replace');
  updateModifierPanels('response', 'replace');
}

// 更新"启用所有规则"开关状态
function updateEnableAllToggle(rules) {
  if (!rules || rules.length === 0) {
    elements.enableAllToggle.checked = false;
    elements.enableAllToggle.disabled = true;
    return;
  }

  elements.enableAllToggle.disabled = false;
  elements.enableAllToggle.checked = rules.every(r => r.enabled);
}

// 打开模态框
function openModal(modal) {
  modal.classList.add('active');
}

// 关闭模态框
function closeModal(modal) {
  modal.classList.remove('active');
}

// 关闭导入模态框（全局函数）
window.closeImportModal = function() {
  closeModal(elements.importModal);
};

// 关闭导出模态框（全局函数）
window.closeExportModal = function() {
  closeModal(elements.exportModal);
};

// HTML 转义
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 显示通知
function showNotification(message, type = 'success') {
  // 创建通知元素
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 20px;
    border-radius: 8px;
    color: white;
    font-size: 14px;
    z-index: 10000;
    animation: slideIn 0.3s ease-out;
    background: ${type === 'error' ? '#ef4444' : '#22c55e'};
  `;
  notification.textContent = message;

  document.body.appendChild(notification);

  // 3秒后移除
  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease-out';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// 添加动画样式
const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
  @keyframes slideOut {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(100%); opacity: 0; }
  }
`;
document.head.appendChild(style);

// 初始化
document.addEventListener('DOMContentLoaded', init);
