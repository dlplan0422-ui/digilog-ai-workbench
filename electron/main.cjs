const { app, BrowserWindow, ipcMain, dialog, session, shell, utilityProcess, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { generatePptxFile, generatePdfFile } = require('./exporters.cjs');
let autoUpdater = null;
try {
  autoUpdater = require('electron-updater').autoUpdater;
} catch {
  autoUpdater = null;
}

let mainWindow = null;

// Prevent Windows GPU driver & Chromium 0x80000003 breakpoint crashes
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const FIREFOX_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0';

const DEFAULT_API_SETTINGS = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  openaiApiKey: '',
  openaiModel: 'gpt-4o',
  anthropicApiKey: '',
  anthropicModel: 'claude-sonnet-5-6',
};

function configureAiSession() {
  const aiSession = session.fromPartition('persist:digilog-ai');
  aiSession.setUserAgent(CHROME_UA);

  aiSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    const url = details.url || '';

    // Only adjust headers for Google OAuth; keep claude.ai/chatgpt.com untouched
    if (url.includes('accounts.google.com')) {
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase().startsWith('sec-ch-ua')) {
          delete headers[key];
        }
      }
      headers['User-Agent'] = FIREFOX_UA;
    }

    callback({ requestHeaders: headers });
  });
}

function ensureSubDir(name) {
  const dir = path.join(app.getPath('userData'), name);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getProjectsDir() {
  return ensureSubDir('projects');
}

function getSkillsDir() {
  return ensureSubDir('skills');
}

function getImagesDir() {
  return ensureSubDir('images');
}

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'api-settings.json');
}

function loadApiSettings() {
  const fp = getSettingsPath();
  if (!fs.existsSync(fp)) return { ...DEFAULT_API_SETTINGS };
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
    const merged = { ...DEFAULT_API_SETTINGS, ...parsed };
    if (merged.geminiModel === 'gemini-2.5-pro') merged.geminiModel = 'gemini-3.8-flash';
    if (merged.anthropicModel === 'claude-sonnet-4-20250514') {
      merged.anthropicModel = 'claude-sonnet-5-6';
    }
    return merged;
  } catch {
    return { ...DEFAULT_API_SETTINGS };
  }
}

function saveApiSettings(next) {
  const merged = { ...DEFAULT_API_SETTINGS, ...loadApiSettings(), ...next };
  fs.writeFileSync(getSettingsPath(), JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

async function callGeminiApi(apiKey, model, prompt) {
  if (!apiKey) throw new Error('Gemini API 키가 입력되지 않았습니다. 상단 [API 설정]에서 입력해 주세요.');
  const modelId = (model || 'gemini-3.8-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 16384,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `Gemini API 오류 (${res.status}): ${data?.error?.message || res.statusText}`
    );
  }
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Gemini API에서 빈 응답이 반환되었습니다.');
  return text;
}

async function callOpenAiApi(apiKey, model, prompt) {
  if (!apiKey) throw new Error('OpenAI(ChatGPT) API 키가 입력되지 않았습니다. 상단 [API 설정]에서 입력해 주세요.');
  const modelId = (model || 'gpt-4o').trim();

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: modelId,
      messages: [
        {
          role: 'system',
          content:
            '당신은 대한민국 공공입찰 전시제안서 전문 수주 전략가이자 기술능력평가 심사위원입니다. 한국어로 명확하고 실전적인 마크다운 형식으로 답변하세요.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `OpenAI API 오류 (${res.status}): ${data?.error?.message || res.statusText}`
    );
  }
  const text = (data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('OpenAI API에서 빈 응답이 반환되었습니다.');
  return text;
}

async function callAnthropicApi(apiKey, model, prompt) {
  if (!apiKey) throw new Error('Anthropic(Claude) API 키가 입력되지 않았습니다. 상단 [API 설정]에서 입력해 주세요.');
  const modelId = (model || 'claude-sonnet-5-6').trim();

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey.trim(),
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: modelId,
      max_tokens: 16384,
      system:
        '당신은 대한민국 공공입찰 전시제안서 전문 수석 카피라이터 겸 스토리텔러입니다. 자연스럽고 품격 있는 한국어로 즉시 제안서에 넣을 수 있는 원고를 작성하세요.',
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `Claude API 오류 (${res.status}): ${data?.error?.message || res.statusText}`
    );
  }
  const text = (data?.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Claude API에서 빈 응답이 반환되었습니다.');
  return text;
}

function parseSkillMarkdown(fileName, raw) {
  const text = (raw || '').trim();
  let title = path.basename(fileName, path.extname(fileName));
  let description = '';
  let body = text;

  const fmMatch = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (fmMatch) {
    const fm = fmMatch[1];
    body = fmMatch[2].trim();
    const nameMatch = fm.match(/^name:\s*["']?(.+?)["']?\s*$/m);
    const descMatch = fm.match(/^description:\s*["']?(.+?)["']?\s*$/m);
    if (nameMatch) title = nameMatch[1].trim();
    if (descMatch) description = descMatch[1].trim();
  }

  const h1Match = body.match(/^#\s+(.+)$/m);
  const displayLabel = h1Match ? h1Match[1].trim() : title;
  const shortLabel =
    displayLabel
      .replace(/표준.*|가이드.*|제안서.*/g, '')
      .trim()
      .slice(0, 12) || title.slice(0, 12);

  const bulletMatches = [...body.matchAll(/^[-*]\s+(.+)$/gm)]
    .map((m) => m[1].replace(/\*\*/g, '').trim())
    .filter((line) => line.length > 8)
    .slice(0, 5);

  const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    label: displayLabel.slice(0, 60),
    shortLabel,
    reference: `가져온 스킬 (${fileName})`,
    formatSpec: '커스텀 스킬 기준',
    accentClass: 'from-indigo-500/20 to-cyan-500/10 border-indigo-500/40',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    summary:
      description ||
      body.replace(/^#.*$/gm, '').trim().slice(0, 180) ||
      '사용자가 가져온 커스텀 스킬 지침입니다.',
    toc: [
      {
        chapter: '스킬 지침',
        ratio: '전체',
        items: '가져온 SKILL.md 전문이 모든 AI 프롬프트에 자동 주입됩니다.',
      },
    ],
    masterTableColumns: '공간구분 | Zone | No. | Item | 연출내용 | 연출매체(치수·규격)',
    signatureRules:
      bulletMatches.length > 0
        ? bulletMatches
        : ['가져온 SKILL.md 전문 지침을 최우선 기준으로 적용합니다.'],
    claudeToneGuide:
      '가져온 커스텀 스킬의 서사·문체 지침을 최우선으로 준수하여 한국어 제안서 본문을 작성하세요.',
    chatgptCritiqueFocus:
      '가져온 커스텀 스킬의 필수 요건 및 평가 기준 누락 여부를 중심으로 냉정하게 점검하세요.',
    diagramGuide:
      '가져온 커스텀 스킬의 개념도·도해 규칙을 반영해 3D 투시도·아이소메트릭 발주 지시서를 작성하세요.',
    isCustom: true,
    rawSkillMarkdown: body.slice(0, 20000),
  };
}

function parseFileToText(filePath) {
  const fileName = path.basename(filePath);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };

    const worker = utilityProcess.fork(path.join(__dirname, 'fileParserWorker.cjs'));

    const timer = setTimeout(() => {
      try {
        worker.kill();
      } catch {
        // ignore
      }
      finish({
        fileName,
        text: `[시간 초과: ${fileName}] 파일 용량이 크거나 스캔본이라 15초 내 텍스트 추출을 완료하지 못했습니다. 텍스트만 복사해 넣거나 PDF를 분할해 첨부해 주세요.`,
      });
    }, 15000);

    worker.on('message', (msg) => {
      if (msg && msg.ok && msg.result) {
        finish(msg.result);
      } else {
        finish({
          fileName,
          text: `[파일 읽기 오류: ${fileName}] ${(msg && msg.error) || '지원되지 않는 형식입니다.'}`,
        });
      }
    });

    worker.on('exit', () => {
      finish({
        fileName,
        text: `[파일 처리 중단: ${fileName}] 지원 형식을 확인해 주세요.`,
      });
    });

    worker.postMessage({ filePath });
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1560,
    height: 940,
    minWidth: 1120,
    minHeight: 700,
    backgroundColor: '#090d16',
    title: '디지로그플랜 · 3-AI 전시제안서 스튜디오 (API 자동화)',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
    },
  });

  configureAiSession();

  win.webContents.on('will-attach-webview', (_event, webPreferences) => {
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = false;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  mainWindow = win;
}

function sendUpdaterStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function setupAutoUpdater() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdaterStatus({ state: 'checking', message: '새 버전 확인 중...' });
  });
  autoUpdater.on('update-available', (info) => {
    sendUpdaterStatus({
      state: 'available',
      version: info?.version || '',
      message: `새 버전 v${info?.version || ''} 발견! 자동 다운로드 중...`,
    });
  });
  autoUpdater.on('update-not-available', () => {
    sendUpdaterStatus({
      state: 'not-available',
      version: app.getVersion(),
      message: `최신 버전(v${app.getVersion()})입니다.`,
    });
  });
  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress?.percent || 0);
    sendUpdaterStatus({
      state: 'downloading',
      percent,
      message: `업데이트 다운로드 중... ${percent}%`,
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    sendUpdaterStatus({
      state: 'downloaded',
      version: info?.version || '',
      message: `새 버전 v${info?.version || ''} 준비 완료! 재시작하여 적용하세요.`,
    });
  });
  autoUpdater.on('error', (err) => {
    sendUpdaterStatus({
      state: 'error',
      message: `업데이트 확인 오류: ${err?.message || String(err)}`,
    });
  });

  setTimeout(() => {
    autoUpdater.checkForUpdates().catch(() => {});
  }, 4500);
}

ipcMain.handle('app:getVersion', () => app.getVersion());

ipcMain.handle('updater:check', async () => {
  if (!autoUpdater || !app.isPackaged) {
    return { ok: false, message: '패키징된 설치 버전에서만 자동 업데이트가 동작합니다.' };
  }
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err?.message || String(err) };
  }
});

ipcMain.handle('updater:installNow', () => {
  if (autoUpdater) {
    autoUpdater.quitAndInstall(false, true);
  }
  return { ok: true };
});

app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() === 'webview') {
    contents.setUserAgent(CHROME_UA);
    contents.setWindowOpenHandler(({ url }) => {
      if (
        url.includes('accounts.google.com') ||
        url.includes('auth0.com') ||
        url.includes('openai.com') ||
        url.includes('chatgpt.com') ||
        url.includes('claude.ai') ||
        url.includes('anthropic.com')
      ) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 560,
            height: 720,
            autoHideMenuBar: true,
            webPreferences: {
              partition: 'persist:digilog-ai',
              nodeIntegration: false,
              contextIsolation: true,
            },
          },
        };
      }
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    });
  }
});

app.whenReady().then(() => {
  app.userAgentFallback = CHROME_UA;
  createWindow();
  setupAutoUpdater();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC: API Settings & Direct 3-AI Execution
ipcMain.handle('api:getSettings', async () => loadApiSettings());
ipcMain.handle('api:saveSettings', async (_event, next) => saveApiSettings(next));

function isQuotaExhaustedError(rawMsg) {
  const m = String(rawMsg || '').toLowerCase();
  return (
    /\b402\b/.test(m) ||
    /\b429\b/.test(m) ||
    m.includes('insufficient_quota') ||
    m.includes('exceeded your current quota') ||
    m.includes('credit balance is too low') ||
    m.includes('billing_hard_limit') ||
    m.includes('billing') ||
    m.includes('resource_exhausted') ||
    m.includes('quota') ||
    m.includes('usage limit') ||
    m.includes('rate_limit_error') ||
    m.includes('free_tier') ||
    m.includes('out of credits') ||
    m.includes('payment required')
  );
}

ipcMain.handle('api:run', async (_event, { provider, prompt, overrideSettings }) => {
  const settings = { ...loadApiSettings(), ...(overrideSettings || {}) };
  try {
    let text = '';
    if (provider === 'gemini') {
      text = await callGeminiApi(settings.geminiApiKey, settings.geminiModel, prompt);
    } else if (provider === 'chatgpt') {
      text = await callOpenAiApi(settings.openaiApiKey, settings.openaiModel, prompt);
    } else if (provider === 'claude') {
      text = await callAnthropicApi(
        settings.anthropicApiKey,
        settings.anthropicModel,
        prompt
      );
    } else {
      throw new Error(`알 수 없는 AI 제공자: ${provider}`);
    }
    return { ok: true, text };
  } catch (err) {
    const errorMsg = err && err.message ? err.message : String(err);
    return {
      ok: false,
      error: errorMsg,
      quotaExhausted: isQuotaExhaustedError(errorMsg),
    };
  }
});

ipcMain.handle('desktopAi:handoff', async (_event, { provider, prompt }) => {
  const safePrompt = String(prompt || '');
  try {
    if (safePrompt) {
      clipboard.writeText(safePrompt);
    }
  } catch {
    // continue even if clipboard write fails
  }

  const targets = {
    claude: { protocol: 'claude://', web: 'https://claude.ai/new' },
    chatgpt: { protocol: 'chatgpt://', web: 'https://chatgpt.com/' },
    gemini: { protocol: '', web: 'https://gemini.google.com/app' },
  };
  const cfg = targets[provider] || targets.gemini;

  if (cfg.protocol) {
    try {
      await shell.openExternal(cfg.protocol);
      return { ok: true, launched: 'desktop', copied: Boolean(safePrompt), targetUrl: cfg.protocol };
    } catch {
      // Desktop protocol not registered — fall back to official web app URL
    }
  }

  try {
    await shell.openExternal(cfg.web);
    return { ok: true, launched: 'web', copied: Boolean(safePrompt), targetUrl: cfg.web };
  } catch (err) {
    return {
      ok: false,
      launched: 'web',
      copied: Boolean(safePrompt),
      targetUrl: cfg.web,
      error: err && err.message ? err.message : String(err),
    };
  }
});

ipcMain.handle('shell:openExternal', async (_event, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
  }
  return { ok: true };
});

// IPC: Pick & parse RFP files
ipcMain.handle('files:pickAndParse', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '제안요청서(RFP) · 과업지시서 파일 선택',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: '문서 파일 (PDF, DOCX, HWPX, TXT, MD)',
        extensions: ['pdf', 'docx', 'hwpx', 'txt', 'md', 'csv'],
      },
      { name: '모든 파일', extensions: ['*'] },
    ],
  });
  if (canceled || !filePaths.length) return [];

  const results = [];
  for (const fp of filePaths) {
    results.push(await parseFileToText(fp));
  }
  return results;
});

ipcMain.handle('files:parsePaths', async (_event, filePaths) => {
  const results = [];
  for (const fp of filePaths || []) {
    results.push(await parseFileToText(fp));
  }
  return results;
});

// IPC: Local project storage
ipcMain.handle('projects:list', async () => {
  const dir = getProjectsDir();
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const projects = [];
  for (const f of files) {
    try {
      projects.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')));
    } catch {
      // ignore
    }
  }
  projects.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return projects;
});

ipcMain.handle('projects:save', async (_event, project) => {
  const dir = getProjectsDir();
  const id = project.id || `proj_${Date.now()}`;
  const saved = {
    ...project,
    id,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(saved, null, 2), 'utf-8');
  return saved;
});

ipcMain.handle('projects:delete', async (_event, id) => {
  const fp = path.join(getProjectsDir(), `${id}.json`);
  if (fs.existsSync(fp)) fs.unlinkSync(fp);
  return { ok: true };
});

// IPC: Custom Skills storage & SKILL.md import
ipcMain.handle('skills:list', async () => {
  const dir = getSkillsDir();
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const skills = [];
  for (const f of files) {
    try {
      skills.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')));
    } catch {
      // ignore
    }
  }
  return skills;
});

ipcMain.handle('skills:save', async (_event, skill) => {
  const dir = getSkillsDir();
  const id = skill.id || `custom_${Date.now()}`;
  const saved = {
    ...skill,
    id,
    isCustom: true,
  };
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(saved, null, 2), 'utf-8');
  return saved;
});

ipcMain.handle('skills:delete', async (_event, id) => {
  const fp = path.join(getSkillsDir(), `${id}.json`);
  if (fs.existsSync(fp)) fs.unlinkSync(fp);
  return { ok: true };
});

ipcMain.handle('skills:importMd', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '커스텀 스킬 파일(SKILL.md / .md / .txt) 선택',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '스킬 문서 (MD, TXT)', extensions: ['md', 'txt'] },
      { name: '모든 파일', extensions: ['*'] },
    ],
  });
  if (canceled || !filePaths.length) return [];

  const dir = getSkillsDir();
  const imported = [];
  for (const fp of filePaths) {
    try {
      const raw = fs.readFileSync(fp, 'utf-8');
      const skill = parseSkillMarkdown(path.basename(fp), raw);
      fs.writeFileSync(
        path.join(dir, `${skill.id}.json`),
        JSON.stringify(skill, null, 2),
        'utf-8'
      );
      imported.push(skill);
    } catch {
      // ignore
    }
  }
  return imported;
});

ipcMain.handle('projects:exportMd', async (_event, { defaultName, content }) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: '통합 제안서 기준서 저장',
    defaultPath: `${defaultName || '디지로그플랜_제안서_기준서'}.md`,
    filters: [{ name: 'Markdown 문서', extensions: ['md'] }],
  });
  if (canceled || !filePath) return { saved: false };
  fs.writeFileSync(filePath, content, 'utf-8');
  return { saved: true, filePath };
});

ipcMain.handle('projects:exportPptx', async (_event, payload) => {
  const safeName = (payload?.defaultName || '디지로그플랜_제안서').replace(
    /[\\/:*?"<>|]/g,
    '_'
  );
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: `PPTX 저장 (${payload?.stageLabel || '최종본'})`,
    defaultPath: `${safeName}.pptx`,
    filters: [{ name: 'PowerPoint 프레젠테이션', extensions: ['pptx'] }],
  });
  if (canceled || !filePath) return { saved: false };
  try {
    const res = await generatePptxFile(filePath, payload);
    if (payload?.openAfter !== false) {
      await shell.openPath(filePath);
    }
    return res;
  } catch (err) {
    return {
      saved: false,
      error: err && err.message ? err.message : String(err),
    };
  }
});

ipcMain.handle('projects:exportPdf', async (_event, payload) => {
  const safeName = (payload?.defaultName || '디지로그플랜_제안서').replace(
    /[\\/:*?"<>|]/g,
    '_'
  );
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: `PDF 저장 (${payload?.stageLabel || '최종본'})`,
    defaultPath: `${safeName}.pdf`,
    filters: [{ name: 'PDF 문서', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return { saved: false };
  try {
    const res = await generatePdfFile(filePath, payload);
    if (payload?.openAfter !== false) {
      await shell.openPath(filePath);
    }
    return res;
  } catch (err) {
    return {
      saved: false,
      error: err && err.message ? err.message : String(err),
    };
  }
});

function imageToEntry(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  const mime = mimeMap[ext] || 'image/png';
  const buf = fs.readFileSync(filePath);
  const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: path.basename(filePath),
    path: filePath,
    dataUrl,
    addedAt: new Date().toISOString(),
  };
}

ipcMain.handle('images:pick', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '스튜디오에서 확인할 이미지 선택 (개념도·투시도·참고자료)',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: '이미지 파일 (PNG, JPG, WEBP, GIF)',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
      },
    ],
  });
  if (canceled || !filePaths.length) return [];

  const imgDir = getImagesDir();
  const results = [];
  for (const fp of filePaths) {
    try {
      const targetName = `${Date.now()}_${path.basename(fp)}`;
      const copiedPath = path.join(imgDir, targetName);
      fs.copyFileSync(fp, copiedPath);
      results.push(imageToEntry(copiedPath));
    } catch {
      // skip unreadable image
    }
  }
  return results;
});

ipcMain.handle('images:readPaths', async (_event, filePaths) => {
  const imgDir = getImagesDir();
  const results = [];
  for (const fp of filePaths || []) {
    try {
      const ext = path.extname(fp).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) continue;
      const targetName = `${Date.now()}_${path.basename(fp)}`;
      const copiedPath = path.join(imgDir, targetName);
      fs.copyFileSync(fp, copiedPath);
      results.push(imageToEntry(copiedPath));
    } catch {
      // skip
    }
  }
  return results;
});

ipcMain.handle('images:loadDataUrl', async (_event, filePath) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) return '';
    return imageToEntry(filePath).dataUrl;
  } catch {
    return '';
  }
});

ipcMain.handle('images:delete', async (_event, filePath) => {
  try {
    if (filePath && fs.existsSync(filePath) && filePath.startsWith(getImagesDir())) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore
  }
  return { ok: true };
});

async function generateImageWithOpenAi(apiKey, prompt) {
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: 'gpt-image-1',
      prompt,
      size: '1536x1024',
      quality: 'medium',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`OpenAI 이미지 생성 오류 (${res.status}): ${data?.error?.message || res.statusText}`);
  }
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new Error('OpenAI 이미지 데이터가 비어 있습니다.');
  return Buffer.from(b64, 'base64');
}

function extractBase64ImageFromGeminiResponse(data) {
  // Interactions API primary convenience field
  if (data?.output_image?.data) return data.output_image.data;
  if (data?.outputImage?.data) return data.outputImage.data;

  // Interactions API outputs / steps arrays
  const collections = [data?.outputs, data?.output, data?.steps];
  for (const col of collections) {
    if (!Array.isArray(col)) continue;
    for (let i = col.length - 1; i >= 0; i -= 1) {
      const item = col[i];
      if (!item) continue;
      if (item.type === 'image' && item.data) return item.data;
      if (item.output_image?.data) return item.output_image.data;
      if (Array.isArray(item.content)) {
        for (let j = item.content.length - 1; j >= 0; j -= 1) {
          const part = item.content[j];
          if (part?.type === 'image' && part?.data) return part.data;
          if (part?.inlineData?.data) return part.inlineData.data;
          if (part?.inline_data?.data) return part.inline_data.data;
        }
      }
    }
  }

  // generateContent API response format
  const parts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const p = parts[i];
      if (p?.inlineData?.data) return p.inlineData.data;
      if (p?.inline_data?.data) return p.inline_data.data;
    }
  }

  return null;
}

const GEMINI_IMAGE_INTERACTIONS_MODELS = [
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
];

const GEMINI_IMAGE_GENERATECONTENT_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
];

async function callGeminiNanoBanana({
  apiKey,
  prompt,
  inputImageBase64,
  inputMimeType,
  transparentBackground = false,
}) {
  const key = (apiKey || '').trim();
  if (!key) {
    throw new Error('Gemini API 키가 입력되지 않았습니다. 상단 [API 설정]에서 입력해 주세요.');
  }

  const errors = [];

  // 1) Try Interactions API (current official Nano Banana endpoint)
  for (const model of GEMINI_IMAGE_INTERACTIONS_MODELS) {
    const input = [{ type: 'text', text: prompt }];
    if (inputImageBase64) {
      input.push({
        type: 'image',
        mime_type: inputMimeType || 'image/png',
        data: inputImageBase64,
      });
    }

    const responseFormat = {
      type: 'image',
      mime_type: 'image/png',
      aspect_ratio: '16:9',
    };
    if (transparentBackground && model === 'gemini-nano-banana-3') {
      responseFormat.background = 'transparent';
    }

    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model,
          input,
          response_format: responseFormat,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const b64 = extractBase64ImageFromGeminiResponse(data);
        if (b64) {
          return { buffer: Buffer.from(b64, 'base64'), modelUsed: model };
        }
        errors.push(`${model}(interactions): 빈 이미지 응답`);
      } else {
        const msg = data?.error?.message || res.statusText || 'Unknown error';
        errors.push(`${model}(${res.status}): ${msg}`);
      }
    } catch (e) {
      errors.push(`${model}: ${e && e.message ? e.message : String(e)}`);
    }
  }

  // 2) Fallback: generateContent API with responseModalities: ['IMAGE', 'TEXT']
  for (const model of GEMINI_IMAGE_GENERATECONTENT_MODELS) {
    const parts = [{ text: prompt }];
    if (inputImageBase64) {
      parts.push({
        inlineData: {
          mimeType: inputMimeType || 'image/png',
          data: inputImageBase64,
        },
      });
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const b64 = extractBase64ImageFromGeminiResponse(data);
        if (b64) {
          return { buffer: Buffer.from(b64, 'base64'), modelUsed: model };
        }
        errors.push(`${model}(generateContent): 빈 이미지 응답`);
      } else {
        const msg = data?.error?.message || res.statusText || 'Unknown error';
        errors.push(`${model}(${res.status}): ${msg}`);
      }
    } catch (e) {
      errors.push(`${model}: ${e && e.message ? e.message : String(e)}`);
    }
  }

  throw new Error(`Gemini 이미지 생성 실패 — 모든 Nano Banana 모델 호출 실패: ${errors.join(' | ')}`);
}

async function generateImageWithGemini(apiKey, prompt) {
  return callGeminiNanoBanana({ apiKey, prompt });
}

ipcMain.handle('api:generateImage', async (_event, { prompt, label, preferredProvider }) => {
  const settings = loadApiSettings();
  const safeLabel = String(label || 'concept')
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 48);
  const imgDir = getImagesDir();
  const outPath = path.join(imgDir, `${Date.now()}_${safeLabel}.png`);

  try {
    let result = null;
    if (preferredProvider === 'openai' && settings.openaiApiKey) {
      try {
        const buf = await generateImageWithOpenAi(settings.openaiApiKey, prompt);
        result = { buffer: buf, modelUsed: 'gpt-image-1' };
      } catch (e) {
        if (settings.geminiApiKey) {
          result = await generateImageWithGemini(settings.geminiApiKey, prompt);
        } else {
          throw e;
        }
      }
    } else if (settings.geminiApiKey) {
      // Default to Gemini Nano Banana as requested
      result = await generateImageWithGemini(settings.geminiApiKey, prompt);
    } else if (settings.openaiApiKey) {
      const buf = await generateImageWithOpenAi(settings.openaiApiKey, prompt);
      result = { buffer: buf, modelUsed: 'gpt-image-1' };
    } else {
      throw new Error('이미지 생성을 위해 Gemini API 키가 필요합니다. 상단 [API 설정]에서 입력해 주세요.');
    }

    fs.writeFileSync(outPath, result.buffer);
    return { ok: true, image: imageToEntry(outPath), modelUsed: result.modelUsed };
  } catch (err) {
    const errorMsg = err && err.message ? err.message : String(err);
    return {
      ok: false,
      error: errorMsg,
      quotaExhausted: isQuotaExhaustedError(errorMsg),
    };
  }
});

ipcMain.handle('api:editImage', async (_event, { sourcePath, editPrompt, label }) => {
  const settings = loadApiSettings();
  if (!settings.geminiApiKey) {
    return {
      ok: false,
      error: '이미지 수정(Nano Banana)을 위해 Gemini API 키가 필요합니다. 상단 [API 설정]에서 입력해 주세요.',
    };
  }
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return { ok: false, error: '원본 이미지 파일을 찾을 수 없습니다.' };
  }
  const instruction = String(editPrompt || '').trim();
  if (!instruction) {
    return { ok: false, error: '수정 요청 프롬프트를 입력해 주세요.' };
  }

  try {
    const ext = path.extname(sourcePath).toLowerCase();
    const mimeMap = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
    };
    const inputMimeType = mimeMap[ext] || 'image/png';
    const inputImageBase64 = fs.readFileSync(sourcePath).toString('base64');

    const fullPrompt = `${instruction}\nMaintain photorealistic museum/exhibition architectural rendering quality, consistent lighting and perspective, 16:9 widescreen, no watermarks, no gibberish text.`;
    const result = await callGeminiNanoBanana({
      apiKey: settings.geminiApiKey,
      prompt: fullPrompt,
      inputImageBase64,
      inputMimeType,
    });

    const baseLabel = String(label || path.basename(sourcePath, ext))
      .replace(/^\d+_/, '')
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .slice(0, 40);
    const outPath = path.join(getImagesDir(), `${Date.now()}_${baseLabel}_수정.png`);
    fs.writeFileSync(outPath, result.buffer);
    return { ok: true, image: imageToEntry(outPath), modelUsed: result.modelUsed };
  } catch (err) {
    const errorMsg = err && err.message ? err.message : String(err);
    return {
      ok: false,
      error: errorMsg,
      quotaExhausted: isQuotaExhaustedError(errorMsg),
    };
  }
});

function getTemplatesDir() {
  return ensureSubDir('templates');
}

function listTemplates() {
  const dir = getTemplatesDir();
  const metaPath = path.join(dir, '_index.json');
  if (!fs.existsSync(metaPath)) return [];
  try {
    const arr = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveTemplatesIndex(arr) {
  const dir = getTemplatesDir();
  fs.writeFileSync(path.join(dir, '_index.json'), JSON.stringify(arr, null, 2), 'utf-8');
}

ipcMain.handle('templates:list', async () => listTemplates());

ipcMain.handle('templates:pick', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '편집 샘플 제안서 파일 선택 (PPTX, PDF, DOCX, HWPX, MD)',
    properties: ['openFile'],
    filters: [
      {
        name: '제안서 파일 (PPTX, PDF, DOCX, HWPX, MD)',
        extensions: ['pptx', 'pdf', 'docx', 'hwpx', 'md', 'txt'],
      },
    ],
  });
  if (canceled || !filePaths.length) return null;
  const srcPath = filePaths[0];
  const ext = path.extname(srcPath).toLowerCase();
  const origName = path.basename(srcPath);
  const dir = getTemplatesDir();
  const id = `tpl_${Date.now()}`;
  const copiedPath = path.join(dir, `${id}${ext}`);
  fs.copyFileSync(srcPath, copiedPath);

  let formGuide = `샘플 파일명: ${origName} (${ext.replace('.', '').toUpperCase()})`;
  if (ext === '.md' || ext === '.txt' || ext === '.pdf' || ext === '.docx' || ext === '.hwpx') {
    const parsed = await parseFileToText(copiedPath);
    if (parsed && parsed.text) {
      formGuide = `${formGuide}\n\n${parsed.text.slice(0, 6000)}`;
    }
  }

  const entry = {
    id,
    name: origName.replace(ext, ''),
    fileName: origName,
    ext: ext.replace('.', '').toUpperCase(),
    filePath: copiedPath,
    formGuide,
    addedAt: new Date().toISOString(),
  };

  const next = [entry, ...listTemplates()];
  saveTemplatesIndex(next);
  return entry;
});

ipcMain.handle('templates:open', async (_event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    await shell.openPath(filePath);
    return { ok: true };
  }
  return { ok: false };
});

ipcMain.handle('templates:delete', async (_event, id) => {
  const list = listTemplates();
  const target = list.find((t) => t.id === id);
  if (target && target.filePath && fs.existsSync(target.filePath) && target.filePath.startsWith(getTemplatesDir())) {
    try {
      fs.unlinkSync(target.filePath);
    } catch {
      // ignore
    }
  }
  const next = list.filter((t) => t.id !== id);
  saveTemplatesIndex(next);
  return { ok: true };
});
