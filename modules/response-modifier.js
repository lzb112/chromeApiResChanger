// 响应修改模块

export class ResponseModifier {
  constructor(ruleManager) {
    this.ruleManager = ruleManager;
  }

  // 修改响应
  async modify(url, response) {
    const rules = await this.ruleManager.getEnabledRules();

    for (const rule of rules) {
      if (this.matchUrl(url, rule.urlPattern)) {
        return this.applyModification(response, rule.responseModifier);
      }
    }

    return response;
  }

  // URL 匹配
  matchUrl(url, pattern) {
    try {
      const regex = new RegExp(pattern);
      return regex.test(url);
    } catch (e) {
      return url.includes(pattern);
    }
  }

  // 应用修改
  applyModification(response, modifier) {
    if (!modifier || !modifier.enabled) {
      return response;
    }

    switch (modifier.type) {
      case 'replace':
        return modifier.replaceContent;

      case 'regex':
        try {
          const regex = new RegExp(modifier.searchPattern, 'g');
          return response.replace(regex, modifier.replacePattern);
        } catch (e) {
          console.error('Regex replace error:', e);
          return response;
        }

      case 'json':
        try {
          const json = JSON.parse(response);
          this.setJsonValue(json, modifier.jsonPath, modifier.jsonValue);
          return JSON.stringify(json);
        } catch (e) {
          console.error('JSON modification error:', e);
          return response;
        }

      default:
        return response;
    }
  }

  // 设置 JSON 值
  setJsonValue(obj, path, value) {
    const keys = path.split('.');
    let current = obj;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (key.includes('[')) {
        const [arrName, indexStr] = key.split('[');
        const index = parseInt(indexStr.replace(']', ''));
        if (!current[arrName]) current[arrName] = [];
        if (!current[arrName][index]) current[arrName][index] = {};
        current = current[arrName][index];
      } else {
        if (!current[key]) current[key] = {};
        current = current[key];
      }
    }

    const lastKey = keys[keys.length - 1];
    if (lastKey.includes('[')) {
      const [arrName, indexStr] = lastKey.split('[');
      const index = parseInt(indexStr.replace(']', ''));
      if (!current[arrName]) current[arrName] = [];
      current[arrName][index] = value;
    } else {
      current[lastKey] = value;
    }
  }
}
