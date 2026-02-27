// Content Script - 负责与 Background 通信，将规则同步到 Main World

(function() {
  'use strict';

  console.log('[HTTP Modifier] Content script loaded (isolated world)');

  let syncInterval = null;
  let isContextValid = true;

  // 检查扩展上下文是否有效
  function checkContext() {
    try {
      return !!chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  // 与 background 通信的辅助函数
  async function sendMessage(type, data) {
    if (!checkContext()) {
      isContextValid = false;
      throw new Error('Extension context invalidated');
    }

    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage({ type, data }, (response) => {
          if (chrome.runtime.lastError) {
            const errorMsg = chrome.runtime.lastError.message || '';
            if (errorMsg.includes('context invalidated') || errorMsg.includes('Could not establish connection')) {
              isContextValid = false;
              console.log('[HTTP Modifier] Extension was reloaded, please refresh the page');
            }
            reject(chrome.runtime.lastError);
          } else if (response?.success) {
            resolve(response.data);
          } else {
            reject(new Error(response?.error || 'Unknown error'));
          }
        });
      } catch (e) {
        isContextValid = false;
        reject(e);
      }
    });
  }

  // 同步规则到 main world
  async function syncRulesToMainWorld() {
    if (!isContextValid) {
      // 尝试检查上下文是否恢复（很少见，但可能发生）
      if (!checkContext()) {
        return; // 静默返回，不再报错
      }
      isContextValid = true;
    }

    try {
      const enabled = await sendMessage('GET_ENABLED');
      const rules = await sendMessage('GET_RULES');

      window.postMessage({
        type: 'HTTP_MODIFIER_RULES',
        rules: rules,
        enabled: enabled
      }, '*');

      console.log('[HTTP Modifier] Rules synced to main world:', rules.length);
    } catch (e) {
      // 只记录一次错误，避免重复刷屏
      if (isContextValid) {
        console.error('[HTTP Modifier] Failed to sync rules:', e.message || e);
      }
    }
  }

  // 监听来自 main world 的消息
  window.addEventListener('message', async function(event) {
    if (event.source !== window) return;
    if (!event.data || !event.data.type) return;

    if (event.data.type === 'HTTP_MODIFIER_READY') {
      console.log('[HTTP Modifier] Main world is ready, syncing rules...');
      await syncRulesToMainWorld();
    }
  });

  // 启动定期同步
  function startSync() {
    if (syncInterval) {
      clearInterval(syncInterval);
    }
    syncInterval = setInterval(syncRulesToMainWorld, 2000);
  }

  // 停止同步
  function stopSync() {
    if (syncInterval) {
      clearInterval(syncInterval);
      syncInterval = null;
    }
  }

  // 初始同步
  setTimeout(syncRulesToMainWorld, 100);
  startSync();

  // 强制刷新规则（供用户手动调用）
  window.__httpModifierRefresh = async function() {
    console.log('[HTTP Modifier] Manual refresh triggered');
    if (!checkContext()) {
      console.warn('[HTTP Modifier] Extension context invalidated. Please refresh the page and try again.');
      return;
    }
    await syncRulesToMainWorld();
    console.log('[HTTP Modifier] Refresh complete');
  };

  console.log('[HTTP Modifier] Content script ready');
  console.log('[HTTP Modifier] Run window.__httpModifierRefresh() to manually refresh rules');
})();
