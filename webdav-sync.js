/**
 * TypingMind WebDAV Sync Extension
 * 支持坚果云 (JianGuoYun) 及其他 WebDAV 服务
 * 
 * 使用方法：
 * 1. 将此文件托管到 GitHub Gist（raw URL）
 * 2. 在 TypingMind 设置 → 扩展 中填入 URL 并安装
 */

(function () {
  const STORAGE_KEY = 'webdav_sync_config';
  const BACKUP_FILENAME = 'typingmind-backup.json';

  // ─── 配置读写 ────────────────────────────────────────────────
  function loadConfig() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  }

  // ─── 收集 TypingMind 所有 localStorage 数据 ────────────────
  function collectData() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === STORAGE_KEY) continue;
      try {
        data[key] = JSON.parse(localStorage.getItem(key));
      } catch {
        data[key] = localStorage.getItem(key);
      }
    }
    return data;
  }

  function restoreData(data) {
    Object.entries(data).forEach(([key, value]) => {
      if (key === STORAGE_KEY) return;
      try {
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
      } catch (e) {
        console.warn('WebDAV Sync: 恢复数据失败', key, e);
      }
    });
  }

  // ─── WebDAV 操作 ─────────────────────────────────────────────
  async function webdavRequest(method, url, body, headers = {}) {
    const cfg = loadConfig();
    const auth = btoa(`${cfg.username}:${cfg.password}`);
    const res = await fetch(url, {
      method,
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
        ...headers
      },
      body: body !== undefined ? body : undefined
    });
    return res;
  }

  async function uploadBackup(cfg) {
    const data = collectData();
    const payload = JSON.stringify({ version: 1, timestamp: Date.now(), data }, null, 2);
    const url = cfg.url.replace(/\/$/, '') + '/' + BACKUP_FILENAME;
    const res = await webdavRequest('PUT', url, payload);
    if (!res.ok) throw new Error(`上传失败: HTTP ${res.status}`);
    return true;
  }

  async function downloadBackup(cfg) {
    const url = cfg.url.replace(/\/$/, '') + '/' + BACKUP_FILENAME;
    const res = await webdavRequest('GET', url);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`下载失败: HTTP ${res.status}`);
    const json = await res.json();
    return json;
  }

  async function testConnection(cfg) {
    const url = cfg.url.replace(/\/$/, '') + '/';
    const res = await webdavRequest('PROPFIND', url, undefined, { Depth: '0' });
    return res.ok || res.status === 207;
  }

  // ─── UI ──────────────────────────────────────────────────────
  function createPanel() {
    const cfg = loadConfig();

    const overlay = document.createElement('div');
    overlay.id = 'webdav-overlay';
    overlay.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;
      display:flex;align-items:center;justify-content:center;
      font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    `;

    overlay.innerHTML = `
      <div style="
        background:#1e1e2e;color:#cdd6f4;border-radius:16px;
        width:420px;max-width:95vw;padding:28px 32px;
        box-shadow:0 24px 64px rgba(0,0,0,.6);
        border:1px solid #313244;
      ">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:24px;">
          <span style="font-size:22px;">☁️</span>
          <h2 style="margin:0;font-size:18px;font-weight:700;color:#cba6f7;">WebDAV 数据同步</h2>
          <button id="wdv-close" style="
            margin-left:auto;background:none;border:none;color:#6c7086;
            font-size:20px;cursor:pointer;padding:2px 6px;border-radius:6px;
          ">✕</button>
        </div>

        <div style="margin-bottom:14px;">
          <label style="font-size:12px;color:#a6adc8;display:block;margin-bottom:5px;">WebDAV 地址</label>
          <input id="wdv-url" placeholder="https://dav.jianguoyun.com/dav/TypingMind/" value="${cfg.url || ''}"
            style="width:100%;box-sizing:border-box;background:#181825;border:1px solid #313244;
            color:#cdd6f4;border-radius:8px;padding:9px 12px;font-size:14px;outline:none;">
          <div style="font-size:11px;color:#585b70;margin-top:4px;">
            坚果云示例：https://dav.jianguoyun.com/dav/你的文件夹名/
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;">
          <div>
            <label style="font-size:12px;color:#a6adc8;display:block;margin-bottom:5px;">账号（邮箱）</label>
            <input id="wdv-user" placeholder="your@email.com" value="${cfg.username || ''}"
              style="width:100%;box-sizing:border-box;background:#181825;border:1px solid #313244;
              color:#cdd6f4;border-radius:8px;padding:9px 12px;font-size:14px;outline:none;">
          </div>
          <div>
            <label style="font-size:12px;color:#a6adc8;display:block;margin-bottom:5px;">应用专用密码</label>
            <input id="wdv-pass" type="password" placeholder="在坚果云安全设置中生成" value="${cfg.password || ''}"
              style="width:100%;box-sizing:border-box;background:#181825;border:1px solid #313244;
              color:#cdd6f4;border-radius:8px;padding:9px 12px;font-size:14px;outline:none;">
          </div>
        </div>

        <div id="wdv-status" style="
          min-height:36px;background:#181825;border-radius:8px;padding:8px 12px;
          font-size:13px;color:#a6adc8;margin-bottom:18px;
          border:1px solid #313244;line-height:1.5;
        ">请先保存配置后再操作。</div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;">
          <button id="wdv-save" style="
            background:#313244;color:#cdd6f4;border:none;border-radius:8px;
            padding:9px 4px;font-size:13px;cursor:pointer;font-weight:600;
          ">💾 保存</button>
          <button id="wdv-test" style="
            background:#313244;color:#cdd6f4;border:none;border-radius:8px;
            padding:9px 4px;font-size:13px;cursor:pointer;font-weight:600;
          ">🔌 测试</button>
          <button id="wdv-upload" style="
            background:#cba6f7;color:#1e1e2e;border:none;border-radius:8px;
            padding:9px 4px;font-size:13px;cursor:pointer;font-weight:700;
          ">⬆️ 上传</button>
          <button id="wdv-download" style="
            background:#89b4fa;color:#1e1e2e;border:none;border-radius:8px;
            padding:9px 4px;font-size:13px;cursor:pointer;font-weight:700;
          ">⬇️ 下载</button>
        </div>

        <div style="margin-top:16px;font-size:11px;color:#45475a;text-align:center;line-height:1.6;">
          ⚠️ 下载会覆盖本地数据，操作前建议先上传备份<br>
          坚果云需使用「应用专用密码」而非账号密码
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const setStatus = (msg, color = '#a6adc8') => {
      const el = document.getElementById('wdv-status');
      if (el) { el.textContent = msg; el.style.color = color; }
    };

    const getFormCfg = () => ({
      url: document.getElementById('wdv-url').value.trim(),
      username: document.getElementById('wdv-user').value.trim(),
      password: document.getElementById('wdv-pass').value.trim(),
    });

    document.getElementById('wdv-close').onclick = () => overlay.remove();
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

    document.getElementById('wdv-save').onclick = () => {
      const c = getFormCfg();
      if (!c.url || !c.username || !c.password) {
        setStatus('❌ 请填写所有字段', '#f38ba8');
        return;
      }
      saveConfig(c);
      setStatus('✅ 配置已保存', '#a6e3a1');
    };

    document.getElementById('wdv-test').onclick = async () => {
      const c = getFormCfg();
      saveConfig(c);
      setStatus('🔄 正在测试连接...', '#fab387');
      try {
        const ok = await testConnection(c);
        setStatus(ok ? '✅ 连接成功！' : '❌ 连接失败，请检查地址和密码', ok ? '#a6e3a1' : '#f38ba8');
      } catch (e) {
        setStatus(`❌ 错误: ${e.message}`, '#f38ba8');
      }
    };

    document.getElementById('wdv-upload').onclick = async () => {
      const c = getFormCfg();
      if (!c.url || !c.username || !c.password) { setStatus('❌ 请先保存配置', '#f38ba8'); return; }
      saveConfig(c);
      setStatus('⬆️ 正在上传数据...', '#fab387');
      try {
        await uploadBackup(c);
        const now = new Date().toLocaleString('zh-CN');
        setStatus(`✅ 上传成功！时间：${now}`, '#a6e3a1');
      } catch (e) {
        setStatus(`❌ 上传失败: ${e.message}`, '#f38ba8');
      }
    };

    document.getElementById('wdv-download').onclick = async () => {
      const c = getFormCfg();
      if (!c.url || !c.username || !c.password) { setStatus('❌ 请先保存配置', '#f38ba8'); return; }
      saveConfig(c);
      if (!confirm('⚠️ 下载将覆盖本地所有数据，确定继续吗？')) return;
      setStatus('⬇️ 正在下载数据...', '#fab387');
      try {
        const backup = await downloadBackup(c);
        if (!backup) { setStatus('❌ 云端暂无备份文件', '#f38ba8'); return; }
        restoreData(backup.data);
        const ts = new Date(backup.timestamp).toLocaleString('zh-CN');
        setStatus(`✅ 恢复成功！备份时间：${ts}，即将刷新页面...`, '#a6e3a1');
        setTimeout(() => location.reload(), 2000);
      } catch (e) {
        setStatus(`❌ 下载失败: ${e.message}`, '#f38ba8');
      }
    };
  }

  // ─── 注入按钮到 TypingMind 界面 ──────────────────────────────
  function injectButton() {
    if (document.getElementById('webdav-sync-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'webdav-sync-btn';
    btn.title = 'WebDAV 同步';
    btn.innerHTML = '☁️';
    btn.style.cssText = `
      position:fixed;bottom:20px;right:20px;z-index:9999;
      width:44px;height:44px;border-radius:50%;
      background:#cba6f7;color:#1e1e2e;border:none;
      font-size:18px;cursor:pointer;
      box-shadow:0 4px 16px rgba(203,166,247,.4);
      transition:transform .2s,box-shadow .2s;
    `;
    btn.onmouseenter = () => btn.style.transform = 'scale(1.1)';
    btn.onmouseleave = () => btn.style.transform = 'scale(1)';
    btn.onclick = createPanel;
    document.body.appendChild(btn);
  }

  // ─── 启动 ────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectButton);
  } else {
    injectButton();
  }

  console.log('✅ WebDAV Sync Extension 已加载');
})();
