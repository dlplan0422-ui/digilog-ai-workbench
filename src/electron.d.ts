import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import type { HallPreset, ProposalProject, SampleTemplate } from './types';

export interface ParsedFileResult {
  fileName: string;
  text: string;
}

export interface ApiSettings {
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
  anthropicApiKey: string;
  anthropicModel: string;
}

export interface ApiRunResponse {
  ok: boolean;
  text?: string;
  error?: string;
  quotaExhausted?: boolean;
}

export interface GeneratedImageResponse {
  ok: boolean;
  image?: PickedImageResult;
  modelUsed?: string;
  error?: string;
  quotaExhausted?: boolean;
}

export interface ExportPayload {
  defaultName: string;
  title: string;
  stageLabel: string;
  hallLabel: string;
  clientOrg: string;
  budget: string;
  formatSpec: string;
  content: string;
  step1?: string;
  step2?: string;
  step3?: string;
  step4?: string;
  images?: { name: string; path: string; kind?: string }[];
  openAfter?: boolean;
}

export interface PickedImageResult {
  id: string;
  name: string;
  path: string;
  dataUrl: string;
  addedAt: string;
}

export interface UpdaterStatus {
  state: 'checking' | 'available' | 'downloading' | 'downloaded' | 'not-available' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface DigilogDesktopAPI {
  pickAndParseFiles: () => Promise<ParsedFileResult[]>;
  parseDroppedFiles: (files: FileList | File[]) => Promise<ParsedFileResult[]>;
  listProjects: () => Promise<ProposalProject[]>;
  saveProject: (project: ProposalProject) => Promise<ProposalProject>;
  deleteProject: (id: string) => Promise<{ ok: boolean }>;
  exportMarkdown: (
    defaultName: string,
    content: string
  ) => Promise<{ saved: boolean; filePath?: string }>;
  exportPptx: (
    payload: ExportPayload
  ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  exportPdf: (
    payload: ExportPayload
  ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  pickImages: () => Promise<PickedImageResult[]>;
  readDroppedImages: (files: FileList | File[]) => Promise<PickedImageResult[]>;
  loadImageDataUrl: (filePath: string) => Promise<string>;
  deleteImage: (filePath: string) => Promise<{ ok: boolean }>;
  generateImage: (payload: {
    prompt: string;
    label: string;
    preferredProvider?: 'openai' | 'gemini';
  }) => Promise<GeneratedImageResponse>;
  editImage: (payload: {
    sourcePath: string;
    editPrompt: string;
    label?: string;
  }) => Promise<GeneratedImageResponse>;
  listTemplates: () => Promise<SampleTemplate[]>;
  pickTemplate: () => Promise<SampleTemplate | null>;
  openTemplate: (filePath: string) => Promise<{ ok: boolean }>;
  deleteTemplate: (id: string) => Promise<{ ok: boolean }>;
  listCustomSkills: () => Promise<HallPreset[]>;
  saveCustomSkill: (skill: HallPreset) => Promise<HallPreset>;
  deleteCustomSkill: (id: string) => Promise<{ ok: boolean }>;
  importSkillMarkdown: () => Promise<HallPreset[]>;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
  getApiSettings: () => Promise<ApiSettings>;
  saveApiSettings: (settings: Partial<ApiSettings>) => Promise<ApiSettings>;
  runAiApi: (payload: {
    provider: 'gemini' | 'chatgpt' | 'claude';
    prompt: string;
    overrideSettings?: Partial<ApiSettings>;
  }) => Promise<ApiRunResponse>;
  handoffToDesktopAi: (payload: {
    provider: 'gemini' | 'chatgpt' | 'claude';
    prompt: string;
  }) => Promise<{ ok: boolean; launched: 'desktop' | 'web'; copied: boolean; targetUrl: string; error?: string }>;
  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ ok: boolean; message?: string }>;
  installUpdateNow: () => Promise<{ ok: boolean }>;
  onUpdaterStatus: (cb: (status: UpdaterStatus) => void) => () => void;
}

declare global {
  interface Window {
    digilogDesktop?: DigilogDesktopAPI;
  }

  namespace JSX {
    interface IntrinsicElements {
      webview: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        partition?: string;
        allowpopups?: boolean;
      };
    }
  }
}

export {};
