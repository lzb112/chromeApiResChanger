// Main World Script - 在主页面上下文中运行，直接拦截 XHR 和 fetch

(function() {
  'use strict';

  // 防止重复注入
  if (window.__httpModifierInjected) {
    return;
  }
  window.__httpModifierInjected = true;

  console.log('[HTTP Modifier] Main world script loaded');

  // 从页面存储中读取规则（通过 content script 同步）
  let rulesCache = [];
  let extensionEnabled = true;

  // 监听来自 content script 的消息
  window.addEventListener('message', function(event) {
    if (event.source !== window) return;
    if (!event.data || !event.data.type) return;

    if (event.data.type === 'HTTP_MODIFIER_RULES') {
      rulesCache = event.data.rules || [];
      extensionEnabled = event.data.enabled !== false;
      console.log('[HTTP Modifier] Rules updated:', rulesCache.length, 'rules');
      console.log('[HTTP Modifier] First 3 rules:', rulesCache.slice(0, 3).map(r => ({ name: r.name, pattern: r.urlPattern, enabled: r.enabled, responseEnabled: r.responseModifier?.enabled })));
    }
  });

  // 通知 content script 我们已就绪
  window.postMessage({ type: 'HTTP_MODIFIER_READY' }, '*');

  // 延迟再次通知（确保 content script 已经加载）
  setTimeout(() => {
    window.postMessage({ type: 'HTTP_MODIFIER_READY' }, '*');
  }, 500);

  // 检查 URL 是否匹配规则（子串匹配）
  function shouldIntercept(url) {
    if (!extensionEnabled) return false;
    if (!rulesCache || rulesCache.length === 0) return false;

    return rulesCache.filter(r => r.enabled).some(rule => {
      // 使用子串匹配：如果 URL 包含配置的字符串，则匹配
      const matched = url.includes(rule.urlPattern);
      return matched;
    });
  }

  // 获取匹配的规则（子串匹配）
  function getMatchingRule(url) {
    if (!extensionEnabled) {
      console.log('[HTTP Modifier] Extension disabled');
      return null;
    }

    const enabledRules = rulesCache.filter(r => r.enabled);
    console.log('[HTTP Modifier] Checking URL:', url);
    console.log('[HTTP Modifier] Enabled rules count:', enabledRules.length);

    return enabledRules.find(rule => {
      // 使用子串匹配：如果 URL 包含配置的字符串，则匹配
      const matched = url.includes(rule.urlPattern);
      console.log('[HTTP Modifier] Testing substring:', rule.urlPattern, 'Result:', matched);
      return matched;
    });
  }

  // 修改响应体
  function modifyResponseBody(response, rule) {
    if (!rule || !rule.responseModifier || !rule.responseModifier.enabled) {
      return response;
    }

    try {
      let modifiedResponse = response;
      const modifier = rule.responseModifier;

      if (modifier.type === 'replace') {
        modifiedResponse = modifier.replaceContent;
      } else if (modifier.type === 'regex') {
        const regex = new RegExp(modifier.searchPattern, 'g');
        modifiedResponse = response.replace(regex, modifier.replacePattern);
      } else if (modifier.type === 'json') {
        try {
          const json = JSON.parse(response);
          setJsonValue(json, modifier.jsonPath, modifier.jsonValue);
          modifiedResponse = JSON.stringify(json);
        } catch (e) {
          console.error('[HTTP Modifier] JSON parse error:', e);
        }
      }

      return modifiedResponse;
    } catch (e) {
      console.error('[HTTP Modifier] Error modifying response:', e);
      return response;
    }
  }

  // 修改请求体
  function modifyRequestBody(body, rule) {
    if (!rule || !rule.requestModifier || !rule.requestModifier.enabled) {
      return body;
    }

    try {
      let modifiedBody = body;
      const modifier = rule.requestModifier;

      if (modifier.type === 'replace') {
        modifiedBody = modifier.replaceContent;
      } else if (modifier.type === 'regex') {
        const regex = new RegExp(modifier.searchPattern, 'g');
        modifiedBody = body.replace(regex, modifier.replacePattern);
      } else if (modifier.type === 'json') {
        try {
          const json = JSON.parse(body);
          setJsonValue(json, modifier.jsonPath, modifier.jsonValue);
          modifiedBody = JSON.stringify(json);
        } catch (e) {
          console.error('[HTTP Modifier] JSON parse error:', e);
        }
      }

      return modifiedBody;
    } catch (e) {
      console.error('[HTTP Modifier] Error modifying request:', e);
      return body;
    }
  }

  // 设置 JSON 值
  function setJsonValue(obj, path, value) {
    const keys = path.split('.');
    let current = obj;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (key.includes('[')) {
        const [arrName, indexStr] = key.split('[');
        const index = parseInt(indexStr.replace(']', ''));
        current = current[arrName][index];
      } else {
        current = current[key];
      }
      if (!current) return obj;
    }

    const lastKey = keys[keys.length - 1];
    if (lastKey.includes('[')) {
      const [arrName, indexStr] = lastKey.split('[');
      const index = parseInt(indexStr.replace(']', ''));
      current[arrName][index] = value;
    } else {
      current[lastKey] = value;
    }

    return obj;
  }

  // ==================== 拦截 XMLHttpRequest ====================

  const OriginalXHR = window.XMLHttpRequest;

  // 存储每个 XHR 实例的修改后的响应
  const xhrResponseMap = new WeakMap();

  function ModifiedXHR() {
    const xhr = new OriginalXHR();
    let requestUrl = '';
    let matchedRule = null;
    let modifiedResponseText = null;
    let isModified = false;

    // 保存原始方法引用
    const originalOpen = xhr.open.bind(xhr);
    const originalSend = xhr.send.bind(xhr);
    const originalAddEventListener = xhr.addEventListener.bind(xhr);

    // 存储包装后的监听器，用于后续的移除
    const wrappedListeners = new Map();

    // 包装事件监听器
    function wrapListener(listener) {
      if (wrappedListeners.has(listener)) {
        return wrappedListeners.get(listener);
      }

      const wrapped = function(event) {
        // 如果已经修改了响应但覆盖失败，使用包装对象作为 this
        if (isModified && modifiedResponseText) {
          try {
            // 测试是否能读取到修改后的值
            const testResponse = xhr.responseText;
            if (testResponse !== modifiedResponseText) {
              // 属性覆盖失败，使用包装对象
              const wrappedXhr = createWrappedXhr(xhr, modifiedResponseText);
              return listener.call(wrappedXhr, event);
            }
          } catch (e) {
            const wrappedXhr = createWrappedXhr(xhr, modifiedResponseText);
            return listener.call(wrappedXhr, event);
          }
        }
        return listener.call(xhr, event);
      };

      wrappedListeners.set(listener, wrapped);
      return wrapped;
    }

    // 创建包装后的 XHR 对象
    function createWrappedXhr(originalXhr, modifiedText) {
      return new Proxy(originalXhr, {
        get: function(target, prop) {
          if (prop === 'responseText') {
            return modifiedText;
          }
          if (prop === 'response') {
            const type = target.responseType;
            if (type === 'json') {
              try {
                return JSON.parse(modifiedText);
              } catch (e) {
                return modifiedText;
              }
            }
            return modifiedText;
          }
          const value = target[prop];
          return typeof value === 'function' ? value.bind(target) : value;
        }
      });
    }

    // 拦截 addEventListener
    xhr.addEventListener = function(type, listener, options) {
      return originalAddEventListener(type, wrapListener(listener), options);
    };

    // 重写 open
    xhr.open = function(method, url, async, user, password) {
      requestUrl = url;

      let fullUrl = url;
      if (typeof url === 'string' && !url.startsWith('http')) {
        fullUrl = new URL(url, window.location.href).href;
      }

      matchedRule = getMatchingRule(fullUrl);
      if (matchedRule) {
        console.log('[HTTP Modifier] XHR matched rule for:', fullUrl);
      }

      return originalOpen(method, url, async, user, password);
    };

    // 拦截 onreadystatechange 属性的设置
    let userOnReadyStateChange = null;
    Object.defineProperty(xhr, 'onreadystatechange', {
      get: function() {
        return userOnReadyStateChange;
      },
      set: function(value) {
        userOnReadyStateChange = value;
        // 如果用户设置了 onreadystatechange，包装它
        if (value) {
          originalAddEventListener.call(xhr, 'readystatechange', function() {
            if (xhr.readyState === 4) {
              // 延迟调用用户的回调，确保我们的修改已经生效
              setTimeout(function() {
                if (userOnReadyStateChange) {
                  userOnReadyStateChange.call(xhr);
                }
              }, 0);
            }
          });
        }
      },
      configurable: true
    });

    // 重写 send
    xhr.send = function(body) {
      // 修改请求体
      if (matchedRule && body) {
        const modifiedBody = modifyRequestBody(body, matchedRule);
        body = modifiedBody;
      }

      // 立即注册 readystatechange 监听器，在 readyState 变为 4 时立即修改
      xhr.addEventListener('readystatechange', function onReadyStateChange() {
        if (xhr.readyState === 4 && matchedRule && !isModified) {
          const originalResponse = xhr.responseText;
          const modifiedResponse = modifyResponseBody(originalResponse, matchedRule);

          if (modifiedResponse !== originalResponse) {
            modifiedResponseText = modifiedResponse;
            isModified = true;
            console.log('[HTTP Modifier] XHR Response modified for:', requestUrl);
            console.log('[HTTP Modifier] Original:', originalResponse.substring(0, 100));
            console.log('[HTTP Modifier] Modified:', modifiedResponseText.substring(0, 100));

            // 关键：立即覆盖原始 XHR 的属性，确保在事件触发前完成
            try {
              Object.defineProperty(xhr, 'responseText', {
                get: function() { return modifiedResponseText; },
                configurable: true
              });
              Object.defineProperty(xhr, 'response', {
                get: function() {
                  const type = xhr.responseType;
                  if (type === 'json') {
                    try {
                      return JSON.parse(modifiedResponseText);
                    } catch (e) {
                      return modifiedResponseText;
                    }
                  }
                  return modifiedResponseText;
                },
                configurable: true
              });
              console.log('[HTTP Modifier] Successfully overrode XHR properties');
            } catch (e) {
              console.log('[HTTP Modifier] Could not override properties:', e.message);
            }
          }
        }
      });

      return originalSend(body);
    };

    return xhr;
  }

  // 复制 XHR 的静态属性
  ModifiedXHR.prototype = OriginalXHR.prototype;
  ModifiedXHR.UNSENT = OriginalXHR.UNSENT;
  ModifiedXHR.OPENED = OriginalXHR.OPENED;
  ModifiedXHR.HEADERS_RECEIVED = OriginalXHR.HEADERS_RECEIVED;
  ModifiedXHR.LOADING = OriginalXHR.LOADING;
  ModifiedXHR.DONE = OriginalXHR.DONE;

  window.XMLHttpRequest = ModifiedXHR;

  // ==================== 拦截 Fetch API ====================

  const originalFetch = window.fetch;

  window.fetch = async function(input, init) {
    // 获取完整 URL
    let url;
    if (typeof input === 'string') {
      url = input;
    } else if (input instanceof Request) {
      url = input.url;
    } else {
      url = String(input);
    }

    // 处理相对路径
    let fullUrl = url;
    if (typeof url === 'string' && !url.startsWith('http')) {
      fullUrl = new URL(url, window.location.href).href;
    }

    const method = init?.method || 'GET';
    const matchedRule = getMatchingRule(fullUrl);

    if (matchedRule) {
      console.log('[HTTP Modifier] Fetch matched rule for:', fullUrl);
    } else {
      console.log('[HTTP Modifier] Fetch no match for:', fullUrl);
    }

    let body = init?.body;

    // 修改请求体
    if (matchedRule && body) {
      console.log('[HTTP Modifier] Fetch modifying request body');
      const bodyText = typeof body === 'string' ? body : await new Response(body).text();
      const modifiedBody = modifyRequestBody(bodyText, matchedRule);
      if (modifiedBody !== bodyText) {
        init = { ...init, body: modifiedBody };
      }
    }

    // 发送请求
    const response = await originalFetch(input, init);

    // 修改响应体
    if (matchedRule) {
      console.log('[HTTP Modifier] Fetch modifying response...');
      try {
        const clonedResponse = response.clone();
        const responseText = await clonedResponse.text();
        console.log('[HTTP Modifier] Original response:', responseText.substring(0, 100));

        const modifiedResponseText = modifyResponseBody(responseText, matchedRule);

        if (modifiedResponseText !== responseText) {
          console.log('[HTTP Modifier] Fetch Response modified for:', fullUrl);
          console.log('[HTTP Modifier] Modified response:', modifiedResponseText.substring(0, 100));
          return new Response(modifiedResponseText, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers
          });
        } else {
          console.log('[HTTP Modifier] Fetch Response not modified (content unchanged)');
        }
      } catch (e) {
        console.error('[HTTP Modifier] Error modifying fetch response:', e);
      }
    }

    return response;
  };

  console.log('[HTTP Modifier] Main world interception ready');

  // 验证 XHR 是否被正确拦截
  const testXhr = new XMLHttpRequest();
  console.log('[HTTP Modifier] XHR test - responseText getter exists:', typeof testXhr.responseText);
  console.log('[HTTP Modifier] XHR prototype check:', XMLHttpRequest.prototype.hasOwnProperty('responseText'));

  // 添加测试函数
  window.__httpModifierTest = function(url) {
    const matched = shouldIntercept(url);
    console.log('[HTTP Modifier] Test URL:', url, 'Matched:', matched);
    return matched;
  };

  // 添加诊断函数
  window.__httpModifierDiagnose = function() {
    console.log('========== HTTP Modifier 诊断 ==========');
    console.log('扩展启用状态:', extensionEnabled);
    console.log('规则缓存:', rulesCache);
    console.log('当前页面 URL:', window.location.href);
    console.log('=======================================');
    return {
      enabled: extensionEnabled,
      rules: rulesCache,
      location: window.location.href
    };
  };

  // 手动测试 URL 匹配（子串匹配）
  window.__httpModifierTestMatch = function(url, pattern) {
    const result = url.includes(pattern);
    console.log(`测试: URL "${url}" 包含子串 "${pattern}" => ${result}`);
    return result;
  };

  // 测试 XHR 拦截是否生效
  window.__httpModifierTestXHR = function() {
    console.log('[HTTP Modifier] Testing XHR interception...');
    const testXhr = new XMLHttpRequest();
    console.log('[HTTP Modifier] XHR constructor name:', testXhr.constructor.name);
    console.log('[HTTP Modifier] Is ModifiedXHR:', testXhr.constructor !== OriginalXHR);
    return testXhr.constructor !== OriginalXHR;
  };

  // 手动发送测试请求验证拦截效果
  window.__httpModifierSendTest = function(url, pattern, modifyTo) {
    console.log('[HTTP Modifier] Sending test request to:', url);

    // 临时创建一条规则
    const tempRule = {
      id: 'test_rule',
      name: 'Test Rule',
      urlPattern: pattern || url,
      enabled: true,
      responseModifier: {
        enabled: true,
        type: 'replace',
        replaceContent: modifyTo || '{"test": "modified"}'
      }
    };

    // 添加到规则缓存
    rulesCache.push(tempRule);
    console.log('[HTTP Modifier] Temp rule added');

    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.onreadystatechange = function() {
      if (xhr.readyState === 4) {
        console.log('[HTTP Modifier] Test response received:');
        console.log('[HTTP Modifier] responseText:', xhr.responseText.substring(0, 200));

        // 检查是否被修改
        const isModified = xhr.responseText === (modifyTo || '{"test": "modified"}');
        console.log('[HTTP Modifier] Is response modified:', isModified);

        // 移除临时规则
        rulesCache = rulesCache.filter(r => r.id !== 'test_rule');
      }
    };
    xhr.send();
  };
})();
