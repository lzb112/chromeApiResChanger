// Background Service Worker - 处理请求拦截和修改

import { RequestInterceptor } from './modules/request-interceptor.js';
import { ResponseModifier } from './modules/response-modifier.js';
import { RuleManager } from './modules/rule-manager.js';

// 初始化模块
const ruleManager = new RuleManager();
const requestInterceptor = new RequestInterceptor(ruleManager);
const responseModifier = new ResponseModifier(ruleManager);

// 插件安装时初始化
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[HTTP Modifier] Extension installed');

  // 设置默认启用状态
  const { enabled } = await chrome.storage.local.get('enabled');
  if (enabled === undefined) {
    await chrome.storage.local.set({ enabled: true });
  }
});

// 监听来自内容脚本的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender, sendResponse);
  return true; // 保持消息通道开启，支持异步响应
});

// 处理消息
async function handleMessage(message, sender, sendResponse) {
  try {
    switch (message.type) {
      case 'GET_RULES':
        const rules = await ruleManager.getRules();
        sendResponse({ success: true, data: rules });
        break;

      case 'SAVE_RULE':
        await ruleManager.saveRule(message.data);
        // 更新拦截器规则
        await updateInterceptors();
        sendResponse({ success: true });
        break;

      case 'DELETE_RULE':
        const deleteId = message.data?.id || message.id;
        console.log('[HTTP Modifier] DELETE_RULE received:', deleteId);
        if (!deleteId) {
          sendResponse({ success: false, error: 'Missing id' });
          break;
        }
        await ruleManager.deleteRule(deleteId);
        await updateInterceptors();
        sendResponse({ success: true });
        break;

      case 'TOGGLE_RULE':
        const toggleId = message.data?.id || message.id;
        const toggleEnabled = message.data?.enabled !== undefined ? message.data.enabled : message.enabled;
        console.log('[HTTP Modifier] TOGGLE_RULE received:', toggleId, toggleEnabled);
        if (!toggleId) {
          sendResponse({ success: false, error: 'Missing id' });
          break;
        }
        await ruleManager.toggleRule(toggleId, toggleEnabled);
        await updateInterceptors();
        sendResponse({ success: true });
        break;

      case 'GET_ENABLED':
        const { enabled } = await chrome.storage.local.get('enabled');
        sendResponse({ success: true, data: enabled });
        break;

      case 'SET_ENABLED':
        await chrome.storage.local.set({ enabled: message.data?.enabled });
        await updateInterceptors();
        sendResponse({ success: true });
        break;

      case 'INTERCEPT_REQUEST':
        // 处理请求拦截
        const modifiedRequest = await requestInterceptor.intercept(
          message.data.url,
          message.data.method,
          message.data.body
        );
        sendResponse({ success: true, data: modifiedRequest });
        break;

      case 'MODIFY_RESPONSE':
        // 处理响应修改
        const modifiedResponse = await responseModifier.modify(
          message.data.url,
          message.data.response
        );
        sendResponse({ success: true, data: modifiedResponse });
        break;

      default:
        sendResponse({ success: false, error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('[HTTP Modifier] Error:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// 更新拦截器配置
async function updateInterceptors() {
  const { enabled } = await chrome.storage.local.get('enabled');

  if (!enabled) {
    // 禁用时清除所有规则
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: await chrome.declarativeNetRequest.getDynamicRules().then(rules => rules.map(r => r.id))
    });
    return;
  }

  const rules = await ruleManager.getEnabledRules();

  // 转换为 declarativeNetRequest 规则
  const dynamicRules = rules.map((rule, index) => ({
    id: index + 1,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      responseHeaders: [
        { header: 'X-HTTP-Modifier', operation: 'set', value: 'active' }
      ]
    },
    condition: {
      urlFilter: rule.urlPattern,
      resourceTypes: ['xmlhttprequest']
    }
  }));

  // 更新动态规则
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existingRules.map(r => r.id),
    addRules: dynamicRules
  });
}

// 使用 declarativeNetRequest API 进行响应修改
chrome.declarativeNetRequest.onRuleMatchedDebug?.addListener((info) => {
  console.log('[HTTP Modifier] Rule matched:', info);
});

// 初始更新
updateInterceptors();
