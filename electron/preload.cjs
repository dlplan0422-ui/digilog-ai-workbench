const { contextBridge, ipcRenderer, webUtils } = require('electron');

function extractPaths(files) {
  return Array.from(files || [])
    .map((f) => {
      try {
        return webUtils.getPathForFile(f);
      } catch {
        return f.path || '';
      }
    })
    .filter(Boolean);
}

contextBridge.exposeInMainWorld('digilogDesktop', {
  pickAndParseFiles: () => ipcRenderer.invoke('files:pickAndParse'),
  parseDroppedFiles: (files) =>
    ipcRenderer.invoke('files:parsePaths', extractPaths(files)),
  listProjects: () => ipcRenderer.invoke('projects:list'),
  saveProject: (project) => ipcRenderer.invoke('projects:save', project),
  deleteProject: (id) => ipcRenderer.invoke('projects:delete', id),
  exportMarkdown: (defaultName, content) =>
    ipcRenderer.invoke('projects:exportMd', { defaultName, content }),
  exportPptx: (payload) => ipcRenderer.invoke('projects:exportPptx', payload),
  exportPdf: (payload) => ipcRenderer.invoke('projects:exportPdf', payload),
  pickImages: () => ipcRenderer.invoke('images:pick'),
  readDroppedImages: (files) =>
    ipcRenderer.invoke('images:readPaths', extractPaths(files)),
  loadImageDataUrl: (filePath) => ipcRenderer.invoke('images:loadDataUrl', filePath),
  deleteImage: (filePath) => ipcRenderer.invoke('images:delete', filePath),
  generateImage: (payload) => ipcRenderer.invoke('api:generateImage', payload),
  editImage: (payload) => ipcRenderer.invoke('api:editImage', payload),
  listTemplates: () => ipcRenderer.invoke('templates:list'),
  pickTemplate: () => ipcRenderer.invoke('templates:pick'),
  openTemplate: (filePath) => ipcRenderer.invoke('templates:open', filePath),
  deleteTemplate: (id) => ipcRenderer.invoke('templates:delete', id),
  listCustomSkills: () => ipcRenderer.invoke('skills:list'),
  saveCustomSkill: (skill) => ipcRenderer.invoke('skills:save', skill),
  deleteCustomSkill: (id) => ipcRenderer.invoke('skills:delete', id),
  importSkillMarkdown: () => ipcRenderer.invoke('skills:importMd'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  getApiSettings: () => ipcRenderer.invoke('api:getSettings'),
  saveApiSettings: (settings) => ipcRenderer.invoke('api:saveSettings', settings),
  runAiApi: (payload) => ipcRenderer.invoke('api:run', payload),
  handoffToDesktopAi: (payload) => ipcRenderer.invoke('desktopAi:handoff', payload),
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdateNow: () => ipcRenderer.invoke('updater:installNow'),
  onUpdaterStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:status', handler);
    return () => ipcRenderer.removeListener('updater:status', handler);
  },
});
