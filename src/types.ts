export type BuiltinHallType =
  | 'museum'
  | 'experience'
  | 'contents'
  | 'culture'
  | 'pr'
  | 'science';

export type HallType = BuiltinHallType | (string & {});

export interface QAChecks {
  noDummyText: boolean;
  pinSync: boolean;
  titleBodyMatch: boolean;
  mediaSpecs: boolean;
  theaterMeta: boolean;
  readability: boolean;
}

export interface StageChatMessage {
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ProjectImage {
  id: string;
  name: string;
  path: string;
  addedAt: string;
}

export interface SampleTemplate {
  id: string;
  name: string;
  fileName: string;
  ext: string;
  filePath: string;
  formGuide: string;
  addedAt: string;
}

export interface ProposalProject {
  id?: string;
  ownerId: string;
  title: string;
  hallType: HallType;
  clientOrg: string;
  budget: string;
  pageLimit: string;
  rfpSummary: string;
  step1Analysis: string;
  step2Strategy: string;
  step3Narrative: string;
  step4Final: string;
  stageChats?: Record<string, StageChatMessage[]>;
  images?: ProjectImage[];
  appliedTemplateName?: string;
  appliedTemplateGuide?: string;
  qaChecks: QAChecks;
  activeStage: number;
  createdAt: string;
  updatedAt: string;
}

export interface HallPreset {
  id: HallType;
  label: string;
  shortLabel: string;
  reference: string;
  formatSpec: string;
  accentClass: string;
  badgeClass: string;
  summary: string;
  toc: { chapter: string; ratio: string; items: string }[];
  masterTableColumns: string;
  signatureRules: string[];
  claudeToneGuide: string;
  chatgptCritiqueFocus: string;
  diagramGuide: string;
  isCustom?: boolean;
  rawSkillMarkdown?: string;
}

export const DEFAULT_QA_CHECKS: QAChecks = {
  noDummyText: false,
  pinSync: false,
  titleBodyMatch: false,
  mediaSpecs: false,
  theaterMeta: false,
  readability: false,
};
