import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutTemplate,
  Loader2,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createEmptyProject,
  createSampleGyeongjuProject,
  HALL_PRESETS,
  HALL_TYPE_LIST,
  QA_ITEMS,
} from './data/hallPresets';
import {
  buildExportMarkdown,
  buildRevisionPrompt,
  buildStep1Prompt,
  buildStep2Prompt,
  buildStep3Prompt,
  buildStep4Prompt,
  runAutoDiagnostics,
} from './utils/promptBuilder';
import { extractRfpMetadata } from './utils/metadataExtractor';
import type { ApiSettings, UpdaterStatus } from './electron';
import type {
  HallPreset,
  HallType,
  ProjectImage,
  ProposalProject,
  QAChecks,
  SampleTemplate,
  StageChatMessage,
} from './types';

type AiTabId = 'gemini' | 'chatgpt' | 'claude';

const AI_TABS: {
  id: AiTabId;
  label: string;
  url: string;
  color: string;
}[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    url: 'https://gemini.google.com/',
    color: 'text-sky-300 border-sky-400/60 bg-sky-500/15',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    url: 'https://chatgpt.com/',
    color: 'text-emerald-300 border-emerald-400/60 bg-emerald-500/15',
  },
  {
    id: 'claude',
    label: 'Claude',
    url: 'https://claude.ai/',
    color: 'text-amber-300 border-amber-400/60 bg-amber-500/15',
  },
];

const STAGES = [
  {
    step: 1,
    title: 'RFP 분석·총괄표',
    aiTab: 'gemini' as AiTabId,
    aiLabel: 'Gemini',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  {
    step: 2,
    title: '전략·모의심사',
    aiTab: 'chatgpt' as AiTabId,
    aiLabel: 'ChatGPT',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  {
    step: 3,
    title: '서사·카피·시나리오',
    aiTab: 'claude' as AiTabId,
    aiLabel: 'Claude',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  {
    step: 4,
    title: '통합·개념도 발주',
    aiTab: 'gemini' as AiTabId,
    aiLabel: 'Gemini',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  {
    step: 5,
    title: 'QA·최종본',
    aiTab: 'gemini' as AiTabId,
    aiLabel: '최종',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
] as const;

const DEFAULT_SETTINGS: ApiSettings = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  openaiApiKey: '',
  openaiModel: 'gpt-4o',
  anthropicApiKey: '',
  anthropicModel: 'claude-sonnet-5-6',
};

const QUICK_REVISIONS = [
  '모형·디오라마 실측 치수(W×D m)와 HW 핵심 규격을 더 구체화해 줘',
  '존별 2줄 헤드라인을 더 힘 있고 감성적으로 다듬어 줘',
  '배리어프리(촉각모형·점자·수어) 요소를 자연스럽게 보강해 줘',
  '핵심 내용을 평가위원이 한눈에 보기 쉽게 마크다운 표로 정리해 줘',
];

interface WebviewElement extends HTMLElement {
  reload: () => void;
  goBack: () => void;
  goForward: () => void;
  focus: () => void;
}

interface CustomSkillDraft {
  id?: string;
  shortLabel: string;
  label: string;
  formatSpec: string;
  masterTableColumns: string;
  rulesText: string;
  claudeToneGuide: string;
  rawSkillMarkdown: string;
}

const EMPTY_SKILL_DRAFT: CustomSkillDraft = {
  shortLabel: '',
  label: '',
  formatSpec: 'A3 가로 · 권장 25~30p',
  masterTableColumns: '공간구분 | Zone | No. | Item | 연출내용 | 연출매체(치수·규격)',
  rulesText: '',
  claudeToneGuide: '발주처 의도에 맞춘 명쾌하고 설득력 있는 한국어 제안서 문체로 작성하세요.',
  rawSkillMarkdown: '',
};

export default function App() {
  const [savedProjects, setSavedProjects] = useState<ProposalProject[]>([]);
  const [customSkills, setCustomSkills] = useState<HallPreset[]>([]);
  const [templates, setTemplates] = useState<SampleTemplate[]>([]);
  const [apiSettings, setApiSettings] = useState<ApiSettings>(DEFAULT_SETTINGS);
  const [project, setProject] = useState<ProposalProject>(() =>
    createEmptyProject('museum')
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [exporting, setExporting] = useState<'pptx' | 'pdf' | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [step2Mode, setStep2Mode] = useState<'strategy' | 'critique'>('strategy');
  const [showGuide, setShowGuide] = useState(false);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);
  const [showImagesModal, setShowImagesModal] = useState(false);
  const [skillDraft, setSkillDraft] = useState<CustomSkillDraft>(EMPTY_SKILL_DRAFT);

  // Image viewer state
  const [imageDataUrls, setImageDataUrls] = useState<Record<string, string>>({});
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageZoom, setImageZoom] = useState(1);
  const [generatingImages, setGeneratingImages] = useState(false);
  const [imageGenProgress, setImageGenProgress] = useState('');
  const [imageGenError, setImageGenError] = useState<string | null>(null);
  const [imageEditPrompt, setImageEditPrompt] = useState('');
  const [editingImage, setEditingImage] = useState(false);

  // Auto-updater state
  const [appVersion, setAppVersion] = useState('2.4.0');
  const [updaterStatus, setUpdaterStatus] = useState<UpdaterStatus | null>(null);

  // Revision chat state
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // API execution state
  const [runningStep, setRunningStep] = useState<number | null>(null);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [handoffModal, setHandoffModal] = useState<{
    open: boolean;
    provider: AiTabId;
    stageNum: number;
    label: string;
    prompt: string;
    reason: string;
    pasteText: string;
  } | null>(null);
  const [testingProvider, setTestingProvider] = useState<AiTabId | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<AiTabId, { ok: boolean; msg: string }>>
  >({});

  // Optional right webview browser
  const [activeAiTab, setActiveAiTab] = useState<AiTabId>('gemini');
  const [mountedAiTabs, setMountedAiTabs] = useState<Record<AiTabId, boolean>>({
    gemini: false,
    chatgpt: false,
    claude: false,
  });
  const [showAiPane, setShowAiPane] = useState(false);
  const webviewRefs = useRef<Record<AiTabId, WebviewElement | null>>({
    gemini: null,
    chatgpt: null,
    claude: null,
  });

  const switchAiTab = (tab: AiTabId) => {
    setActiveAiTab(tab);
    setMountedAiTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  };

  const allPresets = useMemo(
    () => [...HALL_TYPE_LIST, ...customSkills],
    [customSkills]
  );

  const preset = useMemo(
    () => allPresets.find((p) => p.id === project.hallType) || HALL_PRESETS.museum,
    [allPresets, project.hallType]
  );

  const diagnostics = useMemo(() => runAutoDiagnostics(project), [project]);

  const configuredKeyCount = useMemo(
    () =>
      [
        apiSettings.geminiApiKey,
        apiSettings.openaiApiKey,
        apiSettings.anthropicApiKey,
      ].filter((k) => k && k.trim().length > 5).length,
    [apiSettings]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  useEffect(() => {
    window.digilogDesktop?.listProjects().then((list) => {
      if (Array.isArray(list)) setSavedProjects(list);
    });
    window.digilogDesktop?.listCustomSkills().then((list) => {
      if (Array.isArray(list)) setCustomSkills(list);
    });
    window.digilogDesktop?.listTemplates().then((list) => {
      if (Array.isArray(list)) setTemplates(list);
    });
    window.digilogDesktop?.getApiSettings().then((s) => {
      if (s) setApiSettings({ ...DEFAULT_SETTINGS, ...s });
    });
    window.digilogDesktop?.getAppVersion().then((v) => {
      if (v) setAppVersion(v);
    });
    const unsubUpdater = window.digilogDesktop?.onUpdaterStatus((st) => {
      setUpdaterStatus(st);
      if (st.state === 'not-available') {
        showToast(st.message || '최신 버전입니다.');
      }
    });
    return () => {
      unsubUpdater?.();
    };
  }, []);

  // Load image previews when Image Viewer opens or images list changes
  useEffect(() => {
    if (!showImagesModal || !window.digilogDesktop) return;
    const imgs = project.images || [];
    imgs.forEach((img) => {
      if (!imageDataUrls[img.id]) {
        window.digilogDesktop?.loadImageDataUrl(img.path).then((url) => {
          if (url) {
            setImageDataUrls((prev) => ({ ...prev, [img.id]: url }));
          }
        });
      }
    });
  }, [showImagesModal, project.images, imageDataUrls]);

  const updateField = <K extends keyof ProposalProject>(
    key: K,
    value: ProposalProject[K]
  ) => {
    setProject((prev) => ({
      ...prev,
      [key]: value,
      updatedAt: new Date().toISOString(),
    }));
    setDirty(true);
  };

  const getStageOutput = (proj: ProposalProject, stage: number): string => {
    if (stage === 1) return proj.step1Analysis;
    if (stage === 2) return proj.step2Strategy;
    if (stage === 3) return proj.step3Narrative;
    if (stage === 4) return proj.step4Final;
    return buildExportMarkdown(proj, preset);
  };

  const handleHallTypeChange = (nextType: HallType) => {
    const nextPreset =
      allPresets.find((p) => p.id === nextType) || HALL_PRESETS.museum;
    setProject((prev) => ({
      ...prev,
      hallType: nextType,
      pageLimit:
        !prev.pageLimit ||
        allPresets.some((p) => p.formatSpec === prev.pageLimit)
          ? nextPreset.formatSpec
          : prev.pageLimit,
      updatedAt: new Date().toISOString(),
    }));
    setDirty(true);
  };

  const handleSaveApiSettings = async () => {
    if (!window.digilogDesktop) return;
    const saved = await window.digilogDesktop.saveApiSettings(apiSettings);
    setApiSettings(saved);
    showToast('3-AI API 설정이 내 PC에 안전하게 저장되었습니다.');
  };

  const handleTestProvider = async (provider: AiTabId) => {
    if (!window.digilogDesktop) return;
    setTestingProvider(provider);
    setTestResults((prev) => ({ ...prev, [provider]: undefined }));
    try {
      const res = await window.digilogDesktop.runAiApi({
        provider,
        prompt: '연결 테스트입니다. "연결 성공"이라고 짧게 답해 주세요.',
        overrideSettings: apiSettings,
      });
      if (res.ok) {
        setTestResults((prev) => ({
          ...prev,
          [provider]: { ok: true, msg: '연결 성공!' },
        }));
      } else {
        setTestResults((prev) => ({
          ...prev,
          [provider]: { ok: false, msg: res.error || '연결 실패' },
        }));
      }
    } finally {
      setTestingProvider(null);
    }
  };

  const triggerDesktopHandoff = async (
    provider: AiTabId,
    stageNum: number,
    prompt: string,
    reason: string,
    label?: string
  ) => {
    setHandoffModal({
      open: true,
      provider,
      stageNum,
      label: label || (stageNum >= 1 && stageNum <= 4 ? `STEP ${stageNum} ${STAGES[stageNum - 1].title}` : '이미지 시안 생성'),
      prompt,
      reason,
      pasteText: '',
    });
    if (window.digilogDesktop) {
      const res = await window.digilogDesktop.handoffToDesktopAi({ provider, prompt });
      const aiName = provider === 'claude' ? 'Claude' : provider === 'chatgpt' ? 'ChatGPT' : 'Gemini';
      if (res.ok) {
        showToast(
          `API 충전금 소진 감지 → 프롬프트를 복사하고 ${aiName} ${res.launched === 'desktop' ? '데스크탑 앱' : '앱 화면'}을 열었습니다.`
        );
      }
    }
  };

  const applyHandoffPaste = () => {
    if (!handoffModal) return;
    const pasted = handoffModal.pasteText.trim();
    if (!pasted) {
      showToast('데스크탑 AI 앱에서 받은 응답을 붙여넣어 주세요.');
      return;
    }
    const stageNum = handoffModal.stageNum;
    if (stageNum >= 1 && stageNum <= 4) {
      const now = new Date().toISOString();
      setProject((prev) => {
        const next: ProposalProject = { ...prev, updatedAt: now };
        if (stageNum === 1) next.step1Analysis = pasted;
        else if (stageNum === 2) {
          next.step2Strategy =
            step2Mode === 'critique' && next.step2Strategy.trim()
              ? `${next.step2Strategy}\n\n---\n### [ChatGPT 모의심사 피드백]\n${pasted}`
              : pasted;
        } else if (stageNum === 3) next.step3Narrative = pasted;
        else if (stageNum === 4) next.step4Final = pasted;
        return next;
      });
      setDirty(true);
      showToast(`STEP ${stageNum} 결과를 반영했습니다!`);
    }
    setHandoffModal(null);
  };

  const runSingleStageApi = async (
    stageNum: number,
    baseProject: ProposalProject
  ): Promise<{
    ok: boolean;
    updated: ProposalProject;
    error?: string;
    quotaExhausted?: boolean;
    prompt?: string;
    provider?: AiTabId;
  }> => {
    if (!window.digilogDesktop) {
      return { ok: false, updated: baseProject, error: '데스크톱 환경에서만 실행 가능합니다.' };
    }

    const stageMeta = STAGES[stageNum - 1];
    let prompt = '';
    if (stageNum === 1) prompt = buildStep1Prompt(baseProject, preset);
    else if (stageNum === 2) prompt = buildStep2Prompt(baseProject, step2Mode, preset);
    else if (stageNum === 3) prompt = buildStep3Prompt(baseProject, preset);
    else if (stageNum === 4) prompt = buildStep4Prompt(baseProject, preset);

    setRunningStep(stageNum);
    setApiError(null);

    try {
      const res = await window.digilogDesktop.runAiApi({
        provider: stageMeta.aiTab,
        prompt,
      });
      if (!res.ok || !res.text) {
        return {
          ok: false,
          updated: baseProject,
          error: res.error || 'AI 응답 생성에 실패했습니다.',
          quotaExhausted: Boolean(res.quotaExhausted),
          prompt,
          provider: stageMeta.aiTab,
        };
      }

      const now = new Date().toISOString();
      const next: ProposalProject = { ...baseProject, updatedAt: now };
      if (stageNum === 1) next.step1Analysis = res.text;
      else if (stageNum === 2) {
        next.step2Strategy =
          step2Mode === 'critique' && next.step2Strategy.trim()
            ? `${next.step2Strategy}\n\n---\n### [ChatGPT 모의심사 피드백]\n${res.text}`
            : res.text;
      } else if (stageNum === 3) next.step3Narrative = res.text;
      else if (stageNum === 4) next.step4Final = res.text;

      setProject(next);
      setDirty(true);
      return { ok: true, updated: next };
    } finally {
      setRunningStep(null);
    }
  };

  const handleRunCurrentStage = async () => {
    if (project.activeStage > 4) return;
    if (configuredKeyCount === 0) {
      setShowApiModal(true);
      showToast('먼저 [API 설정]에서 API 키를 입력해 주세요.');
      return;
    }
    const res = await runSingleStageApi(project.activeStage, project);
    if (!res.ok) {
      setApiError(res.error || '실행 오류');
      if (res.quotaExhausted && res.prompt && res.provider) {
        await triggerDesktopHandoff(
          res.provider,
          project.activeStage,
          res.prompt,
          res.error || 'API 충전금(할당량)이 모두 소진되었습니다.'
        );
      } else if ((res.error || '').includes('API 키가 입력되지 않았습니다')) {
        setShowApiModal(true);
      }
    } else {
      showToast(
        `STEP ${project.activeStage} (${currentStageMeta.aiLabel}) 자동 생성이 완료되었습니다!`
      );
    }
  };

  const handleRunFullPipeline = async () => {
    if (configuredKeyCount < 3) {
      setShowApiModal(true);
      showToast('1~4단계 전체 자동 실행을 위해 3개 AI API 키를 모두 입력해 주세요.');
      return;
    }
    if (!project.rfpSummary.trim()) {
      showToast('먼저 STEP 1에 RFP·과업지시서 내용을 입력하거나 파일을 첨부해 주세요.');
      updateField('activeStage', 1);
      return;
    }

    setRunningPipeline(true);
    setApiError(null);
    let current = { ...project };
    try {
      for (const step of [1, 2, 3, 4]) {
        current = { ...current, activeStage: step };
        setProject(current);
        const res = await runSingleStageApi(step, current);
        if (!res.ok) {
          setApiError(`STEP ${step} 중단: ${res.error}`);
          if (res.quotaExhausted && res.prompt && res.provider) {
            await triggerDesktopHandoff(
              res.provider,
              step,
              res.prompt,
              `STEP ${step} 실행 중 API 충전금 소진: ${res.error}`
            );
          }
          return;
        }
        current = res.updated;
      }
      current = { ...current, activeStage: 5 };
      setProject(current);
      if (apiSettings.geminiApiKey) {
        showToast('1~4단계 완료! 기획서에 맞는 아이소·존별 투시도를 Gemini로 자동 생성합니다...');
        await handleGenerateConceptImages(current);
      } else {
        showToast('1~4단계 전체 자동 협업이 완료되었습니다! PPTX/PDF로 확인해 보세요.');
      }
    } finally {
      setRunningPipeline(false);
    }
  };

  // Per-stage revision chat handler
  const handleSendRevision = async (customText?: string) => {
    const instruction = (customText ?? chatInput).trim();
    if (!instruction || !window.digilogDesktop) return;
    const stageNum = project.activeStage;
    if (stageNum > 4) return;

    const stageMeta = STAGES[stageNum - 1];
    const stageKey = String(stageNum);
    const currentOutput = getStageOutput(project, stageNum);
    const prevMsgs = project.stageChats?.[stageKey] || [];
    const userMsg: StageChatMessage = {
      role: 'user',
      content: instruction,
      createdAt: new Date().toISOString(),
    };

    setChatInput('');
    setChatLoading(true);
    setApiError(null);

    try {
      const prompt = buildRevisionPrompt(
        `STEP ${stageNum} ${stageMeta.title}`,
        currentOutput,
        instruction,
        project
      );
      const res = await window.digilogDesktop.runAiApi({
        provider: stageMeta.aiTab,
        prompt,
      });

      if (!res.ok || !res.text) {
        setApiError(res.error || '수정 지시 반영에 실패했습니다.');
        return;
      }

      const assistantMsg: StageChatMessage = {
        role: 'assistant',
        content: `수정 지시를 반영해 결과물을 업데이트했습니다 (${res.text.length.toLocaleString()}자).`,
        createdAt: new Date().toISOString(),
      };

      const next: ProposalProject = {
        ...project,
        stageChats: {
          ...(project.stageChats || {}),
          [stageKey]: [...prevMsgs, userMsg, assistantMsg],
        },
        updatedAt: new Date().toISOString(),
      };
      if (stageNum === 1) next.step1Analysis = res.text;
      else if (stageNum === 2) next.step2Strategy = res.text;
      else if (stageNum === 3) next.step3Narrative = res.text;
      else if (stageNum === 4) next.step4Final = res.text;

      setProject(next);
      setDirty(true);
      showToast(`STEP ${stageNum} 수정 사항이 즉시 반영되었습니다!`);
    } finally {
      setChatLoading(false);
    }
  };

  // Auto-extract metadata with Gemini API (optional precision refinement)
  const handleAiExtractMeta = async () => {
    if (!window.digilogDesktop || !project.rfpSummary.trim()) return;
    setParsing(true);
    try {
      const res = await window.digilogDesktop.runAiApi({
        provider: 'gemini',
        prompt: `다음 RFP/과업지시서 내용에서 사업명, 발주처, 사업비, 제안서 규격(판형·쪽수)만 찾아 JSON으로만 출력하세요. 없는 항목은 빈 문자열("")로 두세요.
형식: {"title":"","clientOrg":"","budget":"","pageLimit":""}

[문서 내용]
${project.rfpSummary.slice(0, 8000)}`,
      });
      if (res.ok && res.text) {
        const jsonMatch = res.text.match(/\{[\s\S]*?\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Partial<{
            title: string;
            clientOrg: string;
            budget: string;
            pageLimit: string;
          }>;
          setProject((prev) => ({
            ...prev,
            title: parsed.title?.trim() || prev.title,
            clientOrg: parsed.clientOrg?.trim() || prev.clientOrg,
            budget: parsed.budget?.trim() || prev.budget,
            pageLimit: parsed.pageLimit?.trim() || prev.pageLimit,
            updatedAt: new Date().toISOString(),
          }));
          setDirty(true);
          showToast('Gemini AI가 사업명·발주처·사업비·규격을 정밀 추출했습니다.');
        }
      } else {
        showToast(res.error || 'AI 정밀 추출 실패');
      }
    } catch {
      showToast('AI 응답 형식을 해석하지 못했습니다.');
    } finally {
      setParsing(false);
    }
  };

  const buildDynamicImageJobs = async (target: ProposalProject) => {
    const context = [
      target.step1Analysis,
      target.step3Narrative,
      target.step4Final,
      target.rfpSummary,
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 7000);

    const baseStyle =
      'Architectural museum exhibition interior design rendering, photorealistic lighting, clean museum quality, no text watermarks, no gibberish Korean text, 16:9 widescreen';
    const titleText = target.title || preset.shortLabel;

    // 1) Ask Gemini to extract an exact dynamic shot list matching the proposal (isometric + all zones + signature/exterior)
    try {
      const planRes = await window.digilogDesktop!.runAiApi({
        provider: 'gemini',
        prompt: `다음 공공입찰 전시제안서 기획 내용을 분석하여, 최종 제안서에 꼭 들어가야 하는 핵심 3D 시각 시안(전체 아이소메트릭 완성예상도, 모든 주요 Zone/전시실 투시도, 시그니처 특화물/외부 상징조형물 투시도) 목록을 JSON 배열로만 출력하세요.
규칙:
- 반드시 첫 번째 항목은 전체 전시관 아이소메트릭 완성예상도로 넣으세요.
- 기획서에 실제로 존재하는 모든 Zone/전시실/핵심 특화 코너 수에 맞춰 유동적으로 결정하세요 (고정 4장이 아님! 최소 3장 ~ 최대 10장).
- label은 짧은 한국어 파일명(공백 대신 _, 특수문자 제외, 예: 전체_아이소메트릭_완성예상도, 존1_로비_투시도, 시그니처_천고_특화_투시도).
- prompt는 영어로 작성한 구체적이고 사실적인 건축·전시 인테리어 렌더링 프롬프트 (텍스트 워터마크/깨진 한글 금지 명시).
출력 형식(JSON만 출력, 마크다운 설명 금지):
[{"label":"...","prompt":"..."}]

[사업명]: ${titleText}
[전시관 유형]: ${preset.label}
[기획 내용]
${context}`,
      });

      if (planRes.ok && planRes.text) {
        const match = planRes.text.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]) as Array<{ label?: string; prompt?: string }>;
          const valid = parsed
            .filter((item) => item && item.label && item.prompt)
            .slice(0, 12)
            .map((item) => ({
              label: String(item.label).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 44),
              prompt: `${String(item.prompt)} ${baseStyle}`,
            }));
          if (valid.length >= 2) {
            return valid;
          }
        }
      }
    } catch {
      // Fall back to regex zone extraction below
    }

    // 2) Fallback: regex-detect Zones / 전시실 from the actual proposal text
    const zoneMatches = new Set<string>();
    const re = /(?:Zone\s*\d+|존\s*\d+|제\s*\d+\s*전시실|전시실\s*\d+)[^\n|]{0,24}/gi;
    for (const m of context.matchAll(re)) {
      const cleaned = m[0]
        .replace(/[*#>|`[\]]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 4 && cleaned.length <= 28) {
        zoneMatches.add(cleaned);
      }
      if (zoneMatches.size >= 8) break;
    }

    const jobs: { label: string; prompt: string }[] = [
      {
        label: '전체_아이소메트릭_완성예상도',
        prompt: `Cutaway isometric 3D architectural diagram of the entire exhibition hall for "${titleText}" (${preset.label}). Show all distinct zones, smooth visitor circulation, warm museum lighting, diorama displays, media walls, and minimalist architectural cutaway walls on a clean dark slate background. Context: ${context.slice(0, 900)}. ${baseStyle}`,
      },
    ];

    if (zoneMatches.size > 0) {
      Array.from(zoneMatches).forEach((z, idx) => {
        const safe = z.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 32);
        jobs.push({
          label: `${safe}_투시도`,
          prompt: `Eye-level wide-angle 3D interior perspective rendering of "${z}" (Zone ${idx + 1}) in "${titleText}". Tailored exhibition displays, museum spotlighting, architectural graphic walls, natural visitor flow, barrier-free layout. Context: ${context.slice(0, 700)}. ${baseStyle}`,
        });
      });
    } else {
      jobs.push(
        {
          label: '존1_인트로_투시도',
          prompt: `Eye-level wide-angle 3D interior perspective rendering of Zone 1 Entrance Prologue & Lobby for "${titleText}". Dramatic architectural welcome wall, subtle ambient LED lighting, sculptural centerpiece, barrier-free low desk. ${baseStyle}`,
        },
        {
          label: '존2_핵심전시_투시도',
          prompt: `Eye-level wide-angle 3D interior perspective rendering of Zone 2 Main Exhibition Gallery for "${titleText}". Illuminated scale diorama model, glass museum showcases, architectural lighting, visitors exploring. ${baseStyle}`,
        },
        {
          label: '존3_실감체험_투시도',
          prompt: `Eye-level wide-angle 3D interior perspective rendering of Zone 3 Immersive Media & Interactive Zone for "${titleText}". Multi-wall projection mapping theater, interactive touch table, atmospheric heritage storytelling. ${baseStyle}`,
        }
      );
    }

    return jobs.slice(0, 12);
  };

  // Auto-generate dynamic Isometric & Zone Perspective concept images via Gemini Nano Banana
  const handleGenerateConceptImages = async (projectOverride?: ProposalProject) => {
    if (!window.digilogDesktop) return;
    if (!apiSettings.geminiApiKey) {
      setShowApiModal(true);
      showToast('Gemini 이미지 생성을 위해 상단 [API 설정]에서 Gemini API 키를 입력해 주세요.');
      return;
    }

    const target = projectOverride ?? project;
    setGeneratingImages(true);
    setImageGenError(null);
    setApiError(null);
    setImageGenProgress('기획서를 분석하여 필요한 아이소·존별 투시도 수량을 자동 산정 중...');

    const created: ProjectImage[] = [];
    const urls: Record<string, string> = {};
    const errors: string[] = [];

    try {
      const jobs = await buildDynamicImageJobs(target);
      setShowImagesModal(true);

      for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        const msg = `Gemini 시안 생성 중 (${i + 1}/${jobs.length}): ${job.label.replace(/_/g, ' ')}`;
        setImageGenProgress(msg);
        showToast(msg);

        const res = await window.digilogDesktop.generateImage({
          label: job.label,
          prompt: job.prompt,
          preferredProvider: 'gemini',
        });

        if (res.ok && res.image) {
          const entry: ProjectImage = {
            id: res.image.id,
            name: res.image.name,
            path: res.image.path,
            addedAt: res.image.addedAt,
          };
          created.push(entry);
          urls[res.image.id] = res.image.dataUrl;

          // Update viewer immediately after each image finishes
          setImageDataUrls((prev) => ({ ...prev, [entry.id]: res.image!.dataUrl }));
          setProject((prev) => ({
            ...prev,
            images: [...(prev.images || []), entry],
            updatedAt: new Date().toISOString(),
          }));
          setActiveImageIdx((target.images?.length || 0) + created.length - 1);
          setDirty(true);
        } else {
          const errMsg = `${job.label}: ${res.error || '알 수 없는 오류'}`;
          errors.push(errMsg);
          setImageGenError(errMsg);
          setApiError(`이미지 생성 실패 (${errMsg})`);
          if (res.quotaExhausted) {
            await triggerDesktopHandoff(
              'gemini',
              5,
              job.prompt,
              `Gemini 이미지 API 충전금/할당량 소진 (${job.label}): ${res.error}`,
              `이미지 시안 (${job.label.replace(/_/g, ' ')})`
            );
            break;
          }
        }
      }

      if (created.length > 0) {
        setShowImagesModal(true);
        showToast(
          `Gemini 아이소·존별 투시도 ${created.length}장 자동 생성 완료! 스튜디오 이미지 뷰어에서 확인·수정할 수 있습니다.`
        );
      } else if (errors.length > 0) {
        showToast('이미지 생성에 실패했습니다. 뷰어 상단 오류 메시지를 확인해 주세요.');
      }
    } finally {
      setImageGenProgress('');
      setGeneratingImages(false);
    }
  };

  // Edit the currently selected image inside the Studio Image Viewer via Gemini Nano Banana
  const handleEditActiveImage = async () => {
    if (!window.digilogDesktop) return;
    const currentImages = project.images || [];
    const targetImg = currentImages[activeImageIdx];
    if (!targetImg) {
      showToast('수정할 이미지를 먼저 선택해 주세요.');
      return;
    }
    const prompt = imageEditPrompt.trim();
    if (!prompt) {
      showToast('수정 요청 프롬프트를 입력해 주세요.');
      return;
    }
    if (!apiSettings.geminiApiKey) {
      setShowApiModal(true);
      showToast('이미지 수정을 위해 Gemini API 키가 필요합니다.');
      return;
    }

    setEditingImage(true);
    setImageGenError(null);
    setImageGenProgress(`Gemini로 이미지 수정 중: ${targetImg.name}`);
    try {
      const res = await window.digilogDesktop.editImage({
        sourcePath: targetImg.path,
        editPrompt: prompt,
        label: targetImg.name.replace(/\.[^.]+$/, ''),
      });
      if (res.ok && res.image) {
        const entry: ProjectImage = {
          id: res.image.id,
          name: res.image.name,
          path: res.image.path,
          addedAt: res.image.addedAt,
        };
        setImageDataUrls((prev) => ({ ...prev, [entry.id]: res.image!.dataUrl }));
        setProject((prev) => {
          const nextImages = [...(prev.images || []), entry];
          setActiveImageIdx(nextImages.length - 1);
          return {
            ...prev,
            images: nextImages,
            updatedAt: new Date().toISOString(),
          };
        });
        setImageEditPrompt('');
        setImageZoom(1);
        setDirty(true);
        showToast(`수정된 이미지가 저장되었습니다 (${res.modelUsed || 'Gemini Nano Banana'}).`);
      } else {
        const errMsg = res.error || '이미지 수정에 실패했습니다.';
        setImageGenError(errMsg);
        setApiError(`이미지 수정 실패: ${errMsg}`);
        if (res.quotaExhausted) {
          await triggerDesktopHandoff(
            'gemini',
            5,
            prompt,
            `Gemini 이미지 수정 API 충전금/할당량 소진: ${errMsg}`,
            `이미지 수정 (${targetImg.name})`
          );
        }
      }
    } finally {
      setImageGenProgress('');
      setEditingImage(false);
    }
  };

  // Export PPTX / PDF for current stage or final combined
  const handleExportOffice = async (format: 'pptx' | 'pdf', stageOverride?: number) => {
    if (!window.digilogDesktop) return;
    const stageNum = stageOverride ?? project.activeStage;
    const stageLabel =
      stageNum >= 5
        ? '최종 통합본'
        : `STEP ${stageNum} ${STAGES[stageNum - 1].title}`;
    const content = getStageOutput(project, stageNum);
    if (!content.trim() && !(stageNum >= 5 && (project.step1Analysis || project.step3Narrative))) {
      showToast(`${stageLabel} 내용이 비어 있습니다. 먼저 생성하거나 붙여넣어 주세요.`);
      return;
    }

    const baseName = `${project.title.trim() || '디지로그플랜_제안서'}_${
      stageNum >= 5 ? '최종본' : `STEP${stageNum}`
    }`;
    const payload = {
      defaultName: baseName,
      title: project.title.trim() || `${preset.shortLabel} 전시제안서`,
      stageLabel,
      hallLabel: preset.label,
      clientOrg: project.clientOrg,
      budget: project.budget,
      formatSpec: project.pageLimit || preset.formatSpec,
      content,
      step1: project.step1Analysis,
      step2: project.step2Strategy,
      step3: project.step3Narrative,
      step4: project.step4Final,
      images: (project.images || []).map((im) => ({ name: im.name, path: im.path })),
      openAfter: true,
    };

    setExporting(format);
    try {
      const res =
        format === 'pptx'
          ? await window.digilogDesktop.exportPptx(payload)
          : await window.digilogDesktop.exportPdf(payload);
      if (res.saved) {
        showToast(`${stageLabel} ${format.toUpperCase()} 파일 저장 완료! 바로 열었습니다.`);
      } else if (res.error) {
        setApiError(`${format.toUpperCase()} 생성 오류: ${res.error}`);
      }
    } finally {
      setExporting(null);
    }
  };

  const applyExtractedMetadata = (combinedText: string, prev: ProposalProject) => {
    const meta = extractRfpMetadata(combinedText);
    const updatedFields: string[] = [];
    const next = { ...prev };
    if (meta.title && !prev.title.trim()) {
      next.title = meta.title;
      updatedFields.push('사업명');
    }
    if (meta.clientOrg && !prev.clientOrg.trim()) {
      next.clientOrg = meta.clientOrg;
      updatedFields.push('발주처');
    }
    if (meta.budget && !prev.budget.trim()) {
      next.budget = meta.budget;
      updatedFields.push('사업비');
    }
    if (
      meta.pageLimit &&
      (!prev.pageLimit.trim() ||
        allPresets.some((p) => p.formatSpec === prev.pageLimit))
    ) {
      next.pageLimit = meta.pageLimit;
      updatedFields.push('제안서 규격');
    }
    return { next, updatedFields };
  };

  const appendParsedFiles = (results: { fileName: string; text: string }[]) => {
    if (!results.length) return;
    const rawCombined = results.map((r) => r.text).join('\n\n');
    const formatted = results
      .map(
        (r) =>
          `\n--- [첨부파일: ${r.fileName}] ---\n${r.text.slice(0, 10000)}`
      )
      .join('\n');

    setProject((prev) => {
      const { next, updatedFields } = applyExtractedMetadata(rawCombined, prev);
      next.rfpSummary = `${prev.rfpSummary}${prev.rfpSummary ? '\n' : ''}${formatted}`.slice(
        0,
        25000
      );
      next.updatedAt = new Date().toISOString();
      if (updatedFields.length > 0) {
        showToast(
          `${results.length}개 파일 반영 · 자동 입력됨: ${updatedFields.join(', ')}`
        );
      } else {
        showToast(`${results.length}개 파일에서 텍스트를 추출했습니다.`);
      }
      return next;
    });
    setDirty(true);
  };

  const handlePickFiles = async () => {
    if (!window.digilogDesktop) return;
    setParsing(true);
    try {
      const results = await window.digilogDesktop.pickAndParseFiles();
      appendParsedFiles(results);
    } finally {
      setParsing(false);
    }
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!window.digilogDesktop || !e.dataTransfer.files.length) return;
    setParsing(true);
    try {
      const results = await window.digilogDesktop.parseDroppedFiles(
        e.dataTransfer.files
      );
      appendParsedFiles(results);
    } finally {
      setParsing(false);
    }
  };

  // Image Viewer handlers
  const handleAddImages = async () => {
    if (!window.digilogDesktop) return;
    const picked = await window.digilogDesktop.pickImages();
    if (!picked.length) return;
    const newEntries: ProjectImage[] = picked.map((p) => ({
      id: p.id,
      name: p.name,
      path: p.path,
      addedAt: p.addedAt,
    }));
    const newUrls: Record<string, string> = {};
    picked.forEach((p) => {
      newUrls[p.id] = p.dataUrl;
    });
    setImageDataUrls((prev) => ({ ...prev, ...newUrls }));
    const prevCount = (project.images || []).length;
    updateField('images', [...(project.images || []), ...newEntries]);
    setActiveImageIdx(prevCount);
    showToast(`${picked.length}장의 이미지를 스튜디오에 추가했습니다.`);
  };

  const handleDeleteImage = async (img: ProjectImage) => {
    await window.digilogDesktop?.deleteImage(img.path);
    const nextImgs = (project.images || []).filter((i) => i.id !== img.id);
    updateField('images', nextImgs);
    setActiveImageIdx((i) => Math.max(0, Math.min(i, nextImgs.length - 1)));
    showToast('이미지를 삭제했습니다.');
  };

  // Sample Template handlers
  const handlePickTemplate = async () => {
    if (!window.digilogDesktop) return;
    setParsing(true);
    try {
      const added = await window.digilogDesktop.pickTemplate();
      if (!added) return;
      const list = await window.digilogDesktop.listTemplates();
      setTemplates(list);
      showToast(`편집 샘플 제안서 '${added.name}'이(가) 등록되었습니다.`);
    } finally {
      setParsing(false);
    }
  };

  const handleApplyTemplate = (tpl: SampleTemplate) => {
    setProject((prev) => ({
      ...prev,
      appliedTemplateName: tpl.name,
      appliedTemplateGuide: tpl.formGuide,
      updatedAt: new Date().toISOString(),
    }));
    setDirty(true);
    setShowTemplatesModal(false);
    showToast(`'${tpl.name}' 편집 샘플 폼이 프로젝트에 적용되었습니다.`);
  };

  const handleClearTemplate = () => {
    setProject((prev) => ({
      ...prev,
      appliedTemplateName: '',
      appliedTemplateGuide: '',
      updatedAt: new Date().toISOString(),
    }));
    setDirty(true);
    showToast('적용된 샘플 폼을 해제했습니다.');
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!window.digilogDesktop) return;
    if (!window.confirm('이 편집 샘플 제안서를 삭제할까요?')) return;
    await window.digilogDesktop.deleteTemplate(id);
    const list = await window.digilogDesktop.listTemplates();
    setTemplates(list);
    showToast('샘플 제안서를 삭제했습니다.');
  };

  const handleImportSkillMd = async () => {
    if (!window.digilogDesktop) return;
    const imported = await window.digilogDesktop.importSkillMarkdown();
    if (!imported.length) return;
    const updated = await window.digilogDesktop.listCustomSkills();
    setCustomSkills(updated);
    handleHallTypeChange(imported[0].id);
    showToast(`${imported.length}개 커스텀 스킬이 즉시 추가·적용되었습니다!`);
  };

  const handleSaveCustomSkill = async () => {
    if (!window.digilogDesktop) return;
    const shortLabel = skillDraft.shortLabel.trim();
    if (!shortLabel) {
      showToast('스킬 짧은 이름(예: 기획전, 야간경관)을 입력해 주세요.');
      return;
    }
    const rules = skillDraft.rulesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const skillObj: HallPreset = {
      id: skillDraft.id || `custom_${Date.now()}`,
      shortLabel: shortLabel.slice(0, 14),
      label: (skillDraft.label.trim() || shortLabel).slice(0, 60),
      reference: '사용자 커스텀 스킬',
      formatSpec: skillDraft.formatSpec.trim() || 'A3 가로',
      accentClass: 'from-indigo-500/20 to-cyan-500/10 border-indigo-500/40',
      badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
      summary:
        rules[0] ||
        skillDraft.rawSkillMarkdown.slice(0, 140) ||
        `${shortLabel} 전용 커스텀 제안서 스킬`,
      toc: [
        {
          chapter: '커스텀 구조',
          ratio: '전체',
          items: '입력된 핵심 규칙 및 마크다운 지침에 따라 목차와 세부페이지를 구성합니다.',
        },
      ],
      masterTableColumns:
        skillDraft.masterTableColumns.trim() ||
        '공간구분 | Zone | No. | Item | 연출내용 | 연출매체',
      signatureRules:
        rules.length > 0 ? rules : ['커스텀 스킬 지침을 최우선으로 적용합니다.'],
      claudeToneGuide:
        skillDraft.claudeToneGuide.trim() ||
        '발주처 의도에 맞춘 설득력 있는 한국어 제안서 문체로 작성하세요.',
      chatgptCritiqueFocus:
        '커스텀 스킬의 필수 요건 및 평가 배점 항목 누락 여부를 중심으로 점검하세요.',
      diagramGuide:
        '커스텀 스킬 지침에 맞춰 3D 투시도·아이소메트릭·핵심 도해 발주 지시서를 작성하세요.',
      isCustom: true,
      rawSkillMarkdown: skillDraft.rawSkillMarkdown.trim() || undefined,
    };

    const saved = await window.digilogDesktop.saveCustomSkill(skillObj);
    const updated = await window.digilogDesktop.listCustomSkills();
    setCustomSkills(updated);
    setSkillDraft(EMPTY_SKILL_DRAFT);
    handleHallTypeChange(saved.id);
    showToast(`커스텀 스킬 '${saved.shortLabel}'이(가) 저장 및 적용되었습니다.`);
  };

  const handleDeleteCustomSkill = async (id: string) => {
    if (!window.digilogDesktop) return;
    if (!window.confirm('이 커스텀 스킬을 삭제할까요?')) return;
    await window.digilogDesktop.deleteCustomSkill(id);
    const updated = await window.digilogDesktop.listCustomSkills();
    setCustomSkills(updated);
    if (project.hallType === id) {
      handleHallTypeChange('museum');
    }
    showToast('커스텀 스킬을 삭제했습니다.');
  };

  const handleSave = async () => {
    if (!window.digilogDesktop) return;
    setSaving(true);
    try {
      const toSave: ProposalProject = {
        ...project,
        title: project.title.trim() || `${preset.shortLabel} 신규 제안서`,
      };
      const saved = await window.digilogDesktop.saveProject(toSave);
      setProject(saved);
      setDirty(false);
      const list = await window.digilogDesktop.listProjects();
      setSavedProjects(list);
      showToast('내 PC에 프로젝트가 저장되었습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (id: string) => {
    if (!window.digilogDesktop) return;
    if (!window.confirm('이 프로젝트를 삭제할까요?')) return;
    await window.digilogDesktop.deleteProject(id);
    const list = await window.digilogDesktop.listProjects();
    setSavedProjects(list);
    if (project.id === id) {
      setProject(createEmptyProject('museum'));
      setDirty(false);
    }
    showToast('프로젝트를 삭제했습니다.');
  };

  const handleExportMd = async () => {
    const md = buildExportMarkdown(project, preset);
    const fname = (project.title.trim() || '디지로그플랜_제안서_기준서').replace(
      /[\\/:*?"<>|]/g,
      '_'
    );
    if (window.digilogDesktop) {
      const res = await window.digilogDesktop.exportMarkdown(fname, md);
      if (res.saved) {
        showToast('통합 기준서(.md)가 내 PC에 저장되었습니다.');
      }
      return;
    }
    await navigator.clipboard.writeText(md);
    showToast('통합 기준서가 클립보드에 복사되었습니다.');
  };

  const activePrompt = useMemo(() => {
    switch (project.activeStage) {
      case 1:
        return buildStep1Prompt(project, preset);
      case 2:
        return buildStep2Prompt(project, step2Mode, preset);
      case 3:
        return buildStep3Prompt(project, preset);
      case 4:
        return buildStep4Prompt(project, preset);
      default:
        return buildExportMarkdown(project, preset);
    }
  }, [project, step2Mode, preset]);

  const currentStageMeta = STAGES[project.activeStage - 1] || STAGES[0];
  const currentChatMessages =
    project.stageChats?.[String(project.activeStage)] || [];

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(activePrompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
    showToast('프롬프트가 클립보드에 복사되었습니다.');
  };

  const toggleQa = (key: keyof QAChecks) => {
    updateField('qaChecks', {
      ...project.qaChecks,
      [key]: !project.qaChecks[key],
    });
  };

  const checkedQaCount = Object.values(project.qaChecks).filter(Boolean).length;
  const isBusy = runningStep !== null || runningPipeline || chatLoading;
  const projectImages = project.images || [];
  const activeImage = projectImages[activeImageIdx];

  return (
    <div className="h-screen w-screen bg-[#090d16] text-slate-100 flex flex-col overflow-hidden select-none">
      {/* Top Studio Bar */}
      <header className="h-14 shrink-0 border-b border-slate-800 bg-[#0d1322] px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-slate-950" />
          </div>
          <div className="shrink-0 hidden xl:block">
            <div className="text-xs font-extrabold text-white leading-none flex items-center gap-1.5">
              디지로그플랜 3-AI 스튜디오
              <button
                type="button"
                onClick={async () => {
                  const res = await window.digilogDesktop?.checkForUpdates();
                  if (res && !res.ok && res.message) showToast(res.message);
                  else showToast('새 버전 확인 중...');
                }}
                title="클릭하여 업데이트 확인"
                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 hover:bg-slate-700 cursor-pointer"
              >
                v{appVersion}
              </button>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              PPTX·PDF · AI 투시도 · 자동업데이트
            </div>
          </div>

          <input
            type="text"
            value={project.title}
            onChange={(e) => updateField('title', e.target.value)}
            placeholder="사업명 (RFP 첨부 시 자동 입력)"
            className="bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none w-52 xl:w-72 select-text"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowTemplatesModal(true)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-bold cursor-pointer ${
              project.appliedTemplateName
                ? 'border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200'
                : 'border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200'
            }`}
            title="편집 샘플 제안서 폼 등록·적용"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            편집샘플
          </button>

          <button
            type="button"
            onClick={() => setShowImagesModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
            title="스튜디오 이미지 뷰어"
          >
            <ImageIcon className="w-3.5 h-3.5 text-cyan-300" />
            이미지({projectImages.length})
          </button>

          <button
            type="button"
            onClick={() => setShowApiModal(true)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-bold cursor-pointer ${
              configuredKeyCount === 3
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            API({configuredKeyCount}/3)
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleRunFullPipeline}
            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-sky-500 via-emerald-500 to-amber-500 hover:opacity-90 disabled:opacity-50 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 shadow cursor-pointer"
          >
            {runningPipeline ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            {runningPipeline ? `S${runningStep}...` : '자동실행'}
          </button>

          <button
            type="button"
            onClick={() => setShowProjectsModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            ({savedProjects.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setProject(createSampleGyeongjuProject());
              setDirty(true);
              showToast('국립경주박물관 사로국 예시를 불러왔습니다.');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            예시
          </button>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
              showGuide
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 bg-slate-800/80 text-slate-300'
            }`}
            title="스킬 가이드"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {dirty ? '저장*' : '저장'}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !showAiPane;
              setShowAiPane(next);
              if (next) switchAiTab(activeAiTab);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            {showAiPane ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            웹
          </button>
        </div>
      </header>

      {updaterStatus &&
        ['available', 'downloading', 'downloaded'].includes(updaterStatus.state) && (
          <div className="shrink-0 bg-indigo-950/90 border-b border-indigo-500/40 px-4 py-1.5 flex items-center justify-between text-xs text-indigo-100">
            <span>{updaterStatus.message}</span>
            {updaterStatus.state === 'downloaded' && (
              <button
                type="button"
                onClick={() => window.digilogDesktop?.installUpdateNow()}
                className="rounded-md bg-amber-400 hover:bg-amber-300 px-3 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer"
              >
                업데이트 적용 및 재시작
              </button>
            )}
          </div>
        )}

      {/* Main Split View */}
      <div className="flex-1 min-h-0 flex">
        <section
          className={`${
            showAiPane ? 'w-[50%]' : 'w-full'
          } h-full border-r border-slate-800 flex flex-col overflow-hidden bg-[#0a0f1c]`}
        >
          {/* Hall Type Pills + Auto-filled Metadata */}
          <div className="px-4 py-2 border-b border-slate-800/80 bg-[#0d1322]/60 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {allPresets.map((item) => {
                const selected = project.hallType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleHallTypeChange(item.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-bold border transition cursor-pointer ${
                      selected
                        ? `bg-gradient-to-r ${item.accentClass} text-white`
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.isCustom ? `★ ${item.shortLabel}` : item.shortLabel}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowSkillsModal(true)}
                className="inline-flex items-center gap-1 rounded-md border border-dashed border-indigo-400/60 bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-1 text-[11px] font-bold text-indigo-300 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                스킬
              </button>

              {project.appliedTemplateName && (
                <span className="ml-1 inline-flex items-center gap-1 rounded-md border border-fuchsia-400/40 bg-fuchsia-500/10 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                  샘플폼: {project.appliedTemplateName}
                  <button
                    type="button"
                    onClick={handleClearTemplate}
                    className="ml-1 hover:text-white cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={project.clientOrg}
                onChange={(e) => updateField('clientOrg', e.target.value)}
                placeholder="발주처 (자동입력)"
                className="bg-slate-950/80 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-500/50 focus:outline-none w-32 select-text"
              />
              <input
                type="text"
                value={project.budget}
                onChange={(e) => updateField('budget', e.target.value)}
                placeholder="사업비 (자동입력)"
                className="bg-slate-950/80 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-500/50 focus:outline-none w-32 select-text"
              />
              <input
                type="text"
                value={project.pageLimit}
                onChange={(e) => updateField('pageLimit', e.target.value)}
                placeholder="제안서 규격"
                className="bg-slate-950/80 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-500/50 focus:outline-none w-36 select-text"
              />
            </div>
          </div>

          {/* 5-Step Tabs */}
          <div className="px-4 pt-2 pb-2 border-b border-slate-800/80 grid grid-cols-5 gap-2 bg-[#0c1120]">
            {STAGES.map((st) => {
              const isCurrent = project.activeStage === st.step;
              const isRunningThis = runningStep === st.step;
              return (
                <button
                  key={st.step}
                  type="button"
                  onClick={() => {
                    updateField('activeStage', st.step);
                    if (showAiPane && st.step <= 4) switchAiTab(st.aiTab);
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                    isCurrent
                      ? 'border-amber-400/70 bg-slate-900 shadow-sm shadow-amber-500/10'
                      : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                      STEP {st.step}
                      {isRunningThis && (
                        <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
                      )}
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded border font-bold ${st.badge}`}
                    >
                      {st.aiLabel}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-100 truncate mt-0.5">
                    {st.title}
                  </div>
                </button>
              );
            })}
          </div>

          {apiError && (
            <div className="mx-4 mt-2.5 rounded-xl border border-rose-500/50 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200 flex items-center justify-between gap-2 select-text">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                {apiError}
              </span>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="text-[11px] underline text-rose-300 cursor-pointer shrink-0"
              >
                닫기
              </button>
            </div>
          )}

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 select-text">
            {showGuide && (
              <div
                className={`rounded-xl border bg-gradient-to-br ${preset.accentClass} p-3 text-[11px] space-y-2`}
              >
                <div className="font-bold text-white">
                  {preset.label} · {preset.reference} ({preset.formatSpec})
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-200/90">
                  {preset.signatureRules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <div className="font-mono text-[10px] bg-slate-950/70 rounded px-2 py-1 text-amber-300">
                  총괄표: {preset.masterTableColumns}
                </div>
              </div>
            )}

            {project.activeStage <= 4 ? (
              <div
                className={`grid gap-4 ${
                  showAiPane ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                }`}
              >
                {/* Left Column: RFP Input + Prompt */}
                <div
                  className={`${
                    showAiPane ? '' : 'lg:col-span-5'
                  } space-y-3 flex flex-col`}
                >
                  {project.activeStage === 1 && (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDropFiles}
                      className={`rounded-xl border p-3 transition ${
                        isDragging
                          ? 'border-amber-400 bg-amber-500/10'
                          : 'border-slate-800 bg-[#0d1322]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold text-slate-200">
                          RFP · 과업지시서 첨부 (자동 메타 입력)
                        </span>
                        <div className="flex gap-1.5">
                          {project.rfpSummary.trim() && (
                            <button
                              type="button"
                              disabled={parsing}
                              onClick={handleAiExtractMeta}
                              className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/40 px-2 py-1 text-[10px] font-bold text-violet-200 cursor-pointer"
                              title="Gemini API로 사업명/발주처/사업비/규격 정밀 추출"
                            >
                              <Wand2 className="w-3 h-3" />
                              AI 정밀추출
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={parsing}
                            onClick={handlePickFiles}
                            className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 px-2.5 py-1 text-[11px] font-bold text-sky-300 cursor-pointer"
                          >
                            <FileUp className="w-3.5 h-3.5" />
                            {parsing ? '추출 중...' : '파일 첨부'}
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={6}
                        value={project.rfpSummary}
                        onChange={(e) => updateField('rfpSummary', e.target.value)}
                        placeholder="PDF·DOCX·HWPX·TXT 파일을 끌어다 놓거나 [파일 첨부]를 누르면 사업명·발주처·사업비·제안서 규격이 자동 입력됩니다."
                        className="w-full rounded-lg bg-slate-950/90 border border-slate-800 p-2.5 text-xs text-slate-100 placeholder:text-slate-500 leading-relaxed focus:border-sky-500/50 focus:outline-none resize-y"
                      />
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-3.5 flex-1 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded border font-bold ${currentStageMeta.badge}`}
                        >
                          {currentStageMeta.aiLabel} 프롬프트
                        </span>
                        {project.activeStage === 2 && (
                          <div className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5">
                            <button
                              type="button"
                              onClick={() => setStep2Mode('strategy')}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                step2Mode === 'strategy'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'text-slate-400'
                              }`}
                            >
                              전략
                            </button>
                            <button
                              type="button"
                              onClick={() => setStep2Mode('critique')}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                step2Mode === 'critique'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'text-slate-400'
                              }`}
                            >
                              모의심사
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleCopyPrompt}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
                        >
                          {copied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <ClipboardCopy className="w-3.5 h-3.5" />
                          )}
                          복사
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={handleRunCurrentStage}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-2.5 py-1 text-xs font-extrabold text-slate-950 shadow cursor-pointer"
                        >
                          {runningStep === project.activeStage ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Zap className="w-3.5 h-3.5" />
                          )}
                          {runningStep === project.activeStage
                            ? '생성중...'
                            : `${currentStageMeta.aiLabel} 실행`}
                        </button>
                      </div>
                    </div>

                    <pre className="flex-1 min-h-[200px] max-h-[380px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950/90 border border-slate-800 p-2.5 text-[11px] text-slate-300 font-mono leading-relaxed">
                      {activePrompt}
                    </pre>
                  </div>
                </div>

                {/* Right Column: Result Editor + Stage PPTX/PDF + Revision Chat */}
                <div
                  className={`${
                    showAiPane ? '' : 'lg:col-span-7'
                  } space-y-3 flex flex-col`}
                >
                  <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-3.5 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div>
                        <span className="text-xs font-bold text-white">
                          STEP {project.activeStage} · {currentStageMeta.aiLabel} 결과물
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={exporting !== null}
                          onClick={() => handleExportOffice('pptx')}
                          className="inline-flex items-center gap-1 rounded-md border border-orange-500/40 bg-orange-500/15 hover:bg-orange-500/25 px-2.5 py-1 text-[11px] font-bold text-orange-200 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          {exporting === 'pptx' ? '생성중...' : 'PPTX 확인'}
                        </button>
                        <button
                          type="button"
                          disabled={exporting !== null}
                          onClick={() => handleExportOffice('pdf')}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-2.5 py-1 text-[11px] font-bold text-rose-200 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {exporting === 'pdf' ? '생성중...' : 'PDF 확인'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'activeStage',
                              Math.min(5, project.activeStage + 1)
                            )
                          }
                          className="rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-amber-300 cursor-pointer"
                        >
                          다음 →
                        </button>
                      </div>
                    </div>

                    {project.activeStage === 1 && (
                      <textarea
                        rows={13}
                        value={project.step1Analysis}
                        onChange={(e) => updateField('step1Analysis', e.target.value)}
                        placeholder="[Gemini 실행]을 누르면 RFP 분석 · 페이지맵 · 연출총괄표 기준서가 생성됩니다."
                        className="w-full rounded-lg bg-slate-950/90 border border-slate-800 p-3 text-xs text-slate-100 placeholder:text-slate-500 font-mono leading-relaxed focus:border-sky-500/60 focus:outline-none resize-y"
                      />
                    )}
                    {project.activeStage === 2 && (
                      <textarea
                        rows={13}
                        value={project.step2Strategy}
                        onChange={(e) => updateField('step2Strategy', e.target.value)}
                        placeholder="[ChatGPT 실행]을 누르면 Win Theme 전략 또는 모의심사 피드백이 생성됩니다."
                        className="w-full rounded-lg bg-slate-950/90 border border-slate-800 p-3 text-xs text-slate-100 placeholder:text-slate-500 font-mono leading-relaxed focus:border-emerald-500/60 focus:outline-none resize-y"
                      />
                    )}
                    {project.activeStage === 3 && (
                      <textarea
                        rows={13}
                        value={project.step3Narrative}
                        onChange={(e) => updateField('step3Narrative', e.target.value)}
                        placeholder="[Claude 실행]을 누르면 슬로건 · 헤드라인 · 4단 서사 · 시나리오 원고가 생성됩니다."
                        className="w-full rounded-lg bg-slate-950/90 border border-slate-800 p-3 text-xs text-slate-100 placeholder:text-slate-500 font-mono leading-relaxed focus:border-amber-500/60 focus:outline-none resize-y"
                      />
                    )}
                    {project.activeStage === 4 && (
                      <textarea
                        rows={13}
                        value={project.step4Final}
                        onChange={(e) => updateField('step4Final', e.target.value)}
                        placeholder="[Gemini 실행]을 누르면 최종 세부연출 스토리보드 및 3D 개념도 발주 지시서가 생성됩니다."
                        className="w-full rounded-lg bg-slate-950/90 border border-slate-800 p-3 text-xs text-slate-100 placeholder:text-slate-500 font-mono leading-relaxed focus:border-violet-500/60 focus:outline-none resize-y"
                      />
                    )}
                  </div>

                  {/* Per-Stage Revision Chat Window */}
                  <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                        STEP {project.activeStage} 수정 지시 대화창 ({currentStageMeta.aiLabel})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        지시 내용을 보내면 위 결과물이 즉시 수정 반영됩니다
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REVISIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSendRevision(q)}
                          className="rounded-full border border-slate-700 bg-slate-900 hover:border-amber-500/50 hover:text-amber-200 px-2.5 py-0.5 text-[10px] text-slate-300 cursor-pointer"
                        >
                          + {q.slice(0, 22)}...
                        </button>
                      ))}
                    </div>

                    {currentChatMessages.length > 0 && (
                      <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-lg bg-slate-950/80 border border-slate-800/80 p-2.5">
                        {currentChatMessages.map((msg, idx) => (
                          <div
                            key={`${msg.createdAt}-${idx}`}
                            className={`text-[11px] rounded-lg px-2.5 py-1.5 ${
                              msg.role === 'user'
                                ? 'bg-amber-500/15 text-amber-100 ml-6'
                                : 'bg-slate-800/80 text-slate-200 mr-6'
                            }`}
                          >
                            <span className="font-bold mr-1.5">
                              {msg.role === 'user' ? '지시:' : `${currentStageMeta.aiLabel}:`}
                            </span>
                            {msg.content}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={chatInput}
                        disabled={isBusy}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSendRevision();
                          }
                        }}
                        placeholder="예: 2존 디오라마 크기를 4×2.5m로 바꾸고 체험 단계를 추가해 줘"
                        className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !chatInput.trim()}
                        onClick={() => handleSendRevision()}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-slate-950 cursor-pointer shrink-0"
                      >
                        {chatLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        수정 지시
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* STEP 5: Final Export (PPTX / PDF / MD) & QA */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 space-y-3.5">
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5">
                    <h3 className="text-xs font-extrabold text-amber-200">
                      최종 제안서 파일 바로 만들기 ({project.pageLimit || preset.formatSpec})
                    </h3>
                    <button
                      type="button"
                      disabled={generatingImages}
                      onClick={() => handleGenerateConceptImages()}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
                    >
                      {generatingImages ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Wand2 className="w-4 h-4" />
                      )}
                      {generatingImages
                        ? imageGenProgress || 'Gemini 아이소·투시도 시안 생성 중...'
                        : '기획서 맞춤 아이소·존별 투시도 다시 생성 (Gemini)'}
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => handleExportOffice('pptx', 5)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 py-2.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        {exporting === 'pptx' ? '생성 중...' : '최종본 PPTX 저장'}
                      </button>
                      <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => handleExportOffice('pdf', 5)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 py-2.5 text-xs font-extrabold text-white cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        {exporting === 'pdf' ? '생성 중...' : '최종본 PDF 저장'}
                      </button>
                    </div>
                    <p className="text-[10px] text-amber-100/80">
                      생성·첨부된 이미지({projectImages.length}장)가 최종 PPTX/PDF에 자동 삽입됩니다. (날것 RFP 텍스트 제외)
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        자동 정합성 진단 (진행률 {diagnostics.completionRate}%)
                      </span>
                      <span className="text-[11px] text-sky-300 font-bold">
                        규격 {diagnostics.specMatches}건 ·{' '}
                        {diagnostics.totalChars.toLocaleString()}자
                      </span>
                    </div>
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between ${
                        diagnostics.dummyHits.length === 0
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-semibold">
                        {diagnostics.dummyHits.length === 0 ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        더미 텍스트(Lorem/TBD/미정)
                      </span>
                      <span>
                        {diagnostics.dummyHits.length === 0
                          ? '이상 없음'
                          : diagnostics.dummyHits.join(', ')}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>최종 QA 체크리스트</span>
                      <span className="text-emerald-400">
                        {checkedQaCount} / {QA_ITEMS.length}
                      </span>
                    </div>
                    {QA_ITEMS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={project.qaChecks[item.key]}
                          onChange={() => toggleQa(item.key)}
                          className="mt-0.5 accent-emerald-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-100">
                            {item.label}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {item.desc}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0d1322] p-4 flex flex-col">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-bold text-white">
                      통합 제안서 최종 원고 미리보기
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCopyPrompt}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <ClipboardCopy className="w-3.5 h-3.5" />
                        전문 복사
                      </button>
                      <button
                        type="button"
                        onClick={handleExportMd}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .md 저장
                      </button>
                    </div>
                  </div>
                  <pre className="flex-1 min-h-[460px] max-h-[640px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950/90 border border-slate-800 p-3.5 text-xs text-slate-300 font-mono leading-relaxed">
                    {activePrompt}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* OPTIONAL RIGHT PANE: Embedded Web AI Browser */}
        {showAiPane && (
          <section className="flex-1 h-full flex flex-col bg-[#0b101d] min-w-0">
            <div className="h-11 shrink-0 border-b border-slate-800 bg-[#0d1322] px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {AI_TABS.map((tab) => {
                  const active = activeAiTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => switchAiTab(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        active
                          ? tab.color
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => webviewRefs.current[activeAiTab]?.goBack()}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => webviewRefs.current[activeAiTab]?.goForward()}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => webviewRefs.current[activeAiTab]?.reload()}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tabUrl =
                      AI_TABS.find((t) => t.id === activeAiTab)?.url ||
                      'https://gemini.google.com/';
                    window.digilogDesktop?.openExternal(tabUrl);
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  외부
                </button>
              </div>
            </div>

            <div className="flex-1 relative bg-slate-950 overflow-hidden">
              {AI_TABS.filter((tab) => mountedAiTabs[tab.id]).map((tab) => (
                <webview
                  key={tab.id}
                  ref={(el: unknown) => {
                    webviewRefs.current[tab.id] = el as WebviewElement | null;
                  }}
                  src={tab.url}
                  partition="persist:digilog-ai"
                  className={`absolute inset-0 w-full h-full flex ${
                    activeAiTab === tab.id
                      ? 'z-10 opacity-100 pointer-events-auto'
                      : 'z-0 opacity-0 pointer-events-none'
                  }`}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Desktop AI App Handoff Modal (shown when API credit/quota is exhausted) */}
      {handoffModal && handoffModal.open && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-500/50 bg-[#0d1322] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 mb-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  API 충전금 소진 감지 → 데스크탑 AI 앱 자동 연동
                </div>
                <h2 className="text-sm font-bold text-white">
                  {handoffModal.provider === 'claude'
                    ? 'Claude'
                    : handoffModal.provider === 'chatgpt'
                    ? 'ChatGPT'
                    : 'Gemini'}{' '}
                  데스크탑 앱으로 작업 이어하기 ({handoffModal.label})
                </h2>
                <p className="text-[11px] text-slate-400 mt-1 break-all">
                  {handoffModal.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHandoffModal(null)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer shrink-0"
              >
                닫기
              </button>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 space-y-2">
              <div className="text-[11px] text-slate-300">
                1. 현재 단계의 프롬프트가 <strong>클립보드에 자동 복사</strong>되었습니다. 열린 데스크탑 AI 앱에 <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-200 font-mono text-[10px]">Ctrl+V</kbd> 로 붙여넣어 실행하세요.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.digilogDesktop) return;
                    const res = await window.digilogDesktop.handoffToDesktopAi({
                      provider: handoffModal.provider,
                      prompt: handoffModal.prompt,
                    });
                    showToast(
                      res.launched === 'desktop'
                        ? '프롬프트를 다시 복사하고 데스크탑 AI 앱을 열었습니다.'
                        : '프롬프트를 복사하고 공식 AI 앱 화면을 열었습니다.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  프롬프트 복사 + 데스크탑 AI 앱 다시 열기
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(handoffModal.prompt);
                    } catch {
                      // ignore
                    }
                    setActiveAiTab(handoffModal.provider);
                    setMountedAiTabs((prev) => ({ ...prev, [handoffModal.provider]: true }));
                    setShowAiPane(true);
                    showToast('프롬프트를 복사하고 스튜디오 우측 AI 창을 열었습니다.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-2 text-xs font-bold text-cyan-200 cursor-pointer"
                >
                  <PanelRightOpen className="w-3.5 h-3.5" />
                  스튜디오 우측 AI 창에서 열기
                </button>
              </div>
            </div>

            {handoffModal.stageNum >= 1 && handoffModal.stageNum <= 4 ? (
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-200 block">
                  2. 데스크탑 AI 앱에서 생성된 답변을 아래에 붙여넣으면 STEP {handoffModal.stageNum} 결과로 바로 반영됩니다.
                </label>
                <textarea
                  value={handoffModal.pasteText}
                  onChange={(e) =>
                    setHandoffModal((prev) =>
                      prev ? { ...prev, pasteText: e.target.value } : null
                    )
                  }
                  rows={8}
                  placeholder="데스크탑 AI 앱에서 복사한 결과를 여기에 붙여넣으세요 (Ctrl+V)..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setHandoffModal(null)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    나중에 반영
                  </button>
                  <button
                    type="button"
                    onClick={applyHandoffPaste}
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                  >
                    STEP {handoffModal.stageNum}에 결과 반영
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs text-cyan-100 space-y-2">
                <p>
                  2. Gemini 데스크탑/웹 앱에서 이미지를 생성한 뒤 파일로 저장하고, 스튜디오 이미지 뷰어 상단의 <strong>[이미지 추가]</strong> 버튼으로 불러오시면 최종 PPTX/PDF에 자동 포함됩니다.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* In-Studio Image Viewer Modal */}
      {showImagesModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-5xl h-[86vh] rounded-2xl border border-slate-700 bg-[#0d1322] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-cyan-300" />
                <span className="text-sm font-bold text-white">
                  스튜디오 이미지 뷰어 ({projectImages.length}장)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
                  className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-slate-300 w-12 text-center">
                  {Math.round(imageZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                  className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={generatingImages || editingImage}
                  onClick={() => handleGenerateConceptImages()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  {generatingImages ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  기획서 맞춤 AI 생성
                </button>
                <button
                  type="button"
                  onClick={handleAddImages}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  이미지 추가
                </button>
                <button
                  type="button"
                  onClick={() => setShowImagesModal(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  닫기
                </button>
              </div>
            </div>

            {(imageGenProgress || imageGenError) && (
              <div className="px-4 py-2 border-b border-slate-800 flex flex-wrap items-center gap-2 text-xs bg-slate-950/80">
                {imageGenProgress && (
                  <span className="inline-flex items-center gap-1.5 text-cyan-300 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {imageGenProgress}
                  </span>
                )}
                {imageGenError && (
                  <span className="text-rose-300 break-all">
                    ⚠ {imageGenError}
                  </span>
                )}
              </div>
            )}

            <div className="flex-1 min-h-0 flex">
              <div className="w-56 border-r border-slate-800 overflow-y-auto p-2.5 space-y-2 bg-slate-950/50">
                {projectImages.length === 0 ? (
                  <p className="text-[11px] text-slate-500 text-center py-6">
                    개념도·투시도·참고 이미지를 추가해 스튜디오 안에서 바로 확인하세요.
                  </p>
                ) : (
                  projectImages.map((img, idx) => (
                    <div
                      key={img.id}
                      className={`rounded-lg border p-1.5 transition ${
                        idx === activeImageIdx
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveImageIdx(idx);
                          setImageZoom(1);
                        }}
                        className="w-full text-left cursor-pointer"
                      >
                        {imageDataUrls[img.id] && (
                          <img
                            src={imageDataUrls[img.id]}
                            alt={img.name}
                            className="w-full h-24 object-cover rounded mb-1 bg-slate-950"
                          />
                        )}
                        <div className="text-[10px] text-slate-200 truncate font-medium">
                          {img.name}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteImage(img)}
                        className="mt-1 w-full text-[10px] text-rose-400 hover:text-rose-300 text-right cursor-pointer"
                      >
                        삭제
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="flex-1 relative bg-[#060912] overflow-auto flex items-center justify-center p-6">
                {activeImage && imageDataUrls[activeImage.id] ? (
                  <>
                    <img
                      src={imageDataUrls[activeImage.id]}
                      alt={activeImage.name}
                      style={{ transform: `scale(${imageZoom})` }}
                      className="max-w-full max-h-full object-contain transition-transform origin-center rounded shadow-2xl"
                    />
                    {projectImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveImageIdx(
                              (i) => (i - 1 + projectImages.length) % projectImages.length
                            );
                            setImageZoom(1);
                          }}
                          className="fixed left-[calc(50%-220px)] top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/90 text-white cursor-pointer"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveImageIdx((i) => (i + 1) % projectImages.length);
                            setImageZoom(1);
                          }}
                          className="fixed right-16 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/90 text-white cursor-pointer"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <div className="text-center space-y-3">
                    <ImageIcon className="w-12 h-12 text-slate-700 mx-auto" />
                    <p className="text-xs text-slate-400">
                      우측 상단 <strong>[기획서 맞춤 AI 생성]</strong> 또는 <strong>[이미지 추가]</strong> 버튼을 눌러 투시도·아이소메트릭을 확인하세요.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* In-Viewer Gemini Image Edit Prompt Panel */}
            <div className="border-t border-slate-800 bg-slate-950/90 px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-cyan-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  선택한 이미지 Gemini 수정 요청 (원본 보존 · 새 버전 자동 저장)
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    '조명을 더 따뜻하고 고급스러운 박물관 간접조명으로 변경',
                    '관람객 수를 줄이고 공간 구도와 전시물이 더 잘 보이게 정리',
                    '벽면과 바닥 마감재를 목재 루버와 테라조 석재로 고급화',
                    '천고를 더 높이고 중앙에 대형 실감 LED 미디어월 추가',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={!activeImage || editingImage || generatingImages}
                      onClick={() => setImageEditPrompt(chip)}
                      className="rounded-full border border-slate-700 bg-slate-900 hover:border-cyan-500/60 hover:text-cyan-200 px-2.5 py-0.5 text-[10px] text-slate-300 transition cursor-pointer disabled:opacity-40"
                    >
                      + {chip.slice(0, 14)}…
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={imageEditPrompt}
                  onChange={(e) => setImageEditPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleEditActiveImage();
                    }
                  }}
                  disabled={!activeImage || editingImage || generatingImages}
                  placeholder={
                    activeImage
                      ? `예: "${activeImage.name}"에서 좌측 벽면 조명 톤을 낮추고 관람객 동선을 깔끔하게 정리해 줘`
                      : '먼저 이미지를 선택하거나 AI 생성하세요.'
                  }
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={!activeImage || !imageEditPrompt.trim() || editingImage || generatingImages}
                  onClick={handleEditActiveImage}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-amber-400 hover:brightness-110 disabled:opacity-50 px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer shrink-0"
                >
                  {editingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {editingImage ? '수정 중...' : 'Gemini로 수정'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sample Proposal Templates Modal */}
      {showTemplatesModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0d1322] p-5 shadow-2xl space-y-4 select-text">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <LayoutTemplate className="w-4 h-4 text-fuchsia-300" />
                  편집 샘플 제안서 관리 · 폼 적용
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  기존 제안서(.pptx/.pdf/.docx/.md)를 등록해 적용하면 그 샘플의 목차·장표 폼·톤이 3-AI 프롬프트에 그대로 반영됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplatesModal(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                닫기
              </button>
            </div>

            <div className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-fuchsia-100">
                현재 적용된 샘플:{' '}
                <strong>{project.appliedTemplateName || '없음 (기본 전시관 스킬 사용)'}</strong>
              </div>
              <div className="flex gap-2">
                {project.appliedTemplateName && (
                  <button
                    type="button"
                    onClick={handleClearTemplate}
                    className="rounded-lg border border-slate-600 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    해제
                  </button>
                )}
                <button
                  type="button"
                  disabled={parsing}
                  onClick={handlePickTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {parsing ? '등록 중...' : '샘플 제안서 등록'}
                </button>
              </div>
            </div>

            {templates.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                등록된 편집 샘플 제안서가 없습니다. 위 <strong>[샘플 제안서 등록]</strong> 버튼으로 기존 PPTX/PDF/MD 파일을 추가하세요.
              </p>
            ) : (
              <div className="space-y-2">
                {templates.map((tpl) => {
                  const isApplied = project.appliedTemplateName === tpl.name;
                  return (
                    <div
                      key={tpl.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                        isApplied
                          ? 'border-fuchsia-400 bg-fuchsia-500/10'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">
                          [{tpl.ext}] {tpl.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {tpl.fileName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => window.digilogDesktop?.openTemplate(tpl.filePath)}
                          className="rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                        >
                          원본 열기
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="rounded-md bg-fuchsia-500 hover:bg-fuchsia-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                        >
                          {isApplied ? '적용됨' : '폼 적용'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* API Settings Modal */}
      {showApiModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-[#0d1322] p-5 shadow-2xl space-y-4 select-text">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  3-AI API 키 설정 (내 PC에만 안전하게 저장)
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  기본 모델: Gemini `gemini-3.8-flash` · Claude `claude-sonnet-5-6` · OpenAI `gpt-4o`
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowApiModal(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                닫기
              </button>
            </div>

            {/* Gemini */}
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-sky-300">
                  1. Google Gemini API (STEP 1 · STEP 4)
                </span>
                <button
                  type="button"
                  disabled={testingProvider === 'gemini'}
                  onClick={() => handleTestProvider('gemini')}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2 py-0.5 text-[11px] font-semibold text-sky-200 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  {testingProvider === 'gemini' ? '테스트중...' : '연결 테스트'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="password"
                  value={apiSettings.geminiApiKey}
                  onChange={(e) =>
                    setApiSettings((s) => ({ ...s, geminiApiKey: e.target.value }))
                  }
                  placeholder="AIzaSy..."
                  className="col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={apiSettings.geminiModel}
                  onChange={(e) =>
                    setApiSettings((s) => ({ ...s, geminiModel: e.target.value }))
                  }
                  placeholder="gemini-3.8-flash"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                />
              </div>
              {testResults.gemini && (
                <p
                  className={`text-[11px] ${
                    testResults.gemini.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {testResults.gemini.msg}
                </p>
              )}
            </div>

            {/* OpenAI / ChatGPT */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-300">
                  2. OpenAI ChatGPT API (STEP 2 전략 · 모의심사)
                </span>
                <button
                  type="button"
                  disabled={testingProvider === 'chatgpt'}
                  onClick={() => handleTestProvider('chatgpt')}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  {testingProvider === 'chatgpt' ? '테스트중...' : '연결 테스트'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="password"
                  value={apiSettings.openaiApiKey}
                  onChange={(e) =>
                    setApiSettings((s) => ({ ...s, openaiApiKey: e.target.value }))
                  }
                  placeholder="sk-..."
                  className="col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={apiSettings.openaiModel}
                  onChange={(e) =>
                    setApiSettings((s) => ({ ...s, openaiModel: e.target.value }))
                  }
                  placeholder="gpt-4o"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                />
              </div>
              {testResults.chatgpt && (
                <p
                  className={`text-[11px] ${
                    testResults.chatgpt.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {testResults.chatgpt.msg}
                </p>
              )}
            </div>

            {/* Anthropic / Claude */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300">
                  3. Anthropic Claude API (STEP 3 서사 · 카피 · 시나리오)
                </span>
                <button
                  type="button"
                  disabled={testingProvider === 'claude'}
                  onClick={() => handleTestProvider('claude')}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-0.5 text-[11px] font-semibold text-amber-200 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  {testingProvider === 'claude' ? '테스트중...' : '연결 테스트'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="password"
                  value={apiSettings.anthropicApiKey}
                  onChange={(e) =>
                    setApiSettings((s) => ({
                      ...s,
                      anthropicApiKey: e.target.value,
                    }))
                  }
                  placeholder="sk-ant-..."
                  className="col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={apiSettings.anthropicModel}
                  onChange={(e) =>
                    setApiSettings((s) => ({
                      ...s,
                      anthropicModel: e.target.value,
                    }))
                  }
                  placeholder="claude-sonnet-5-6"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                />
              </div>
              {testResults.claude && (
                <p
                  className={`text-[11px] ${
                    testResults.claude.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {testResults.claude.msg}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  await handleSaveApiSettings();
                  setShowApiModal(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                API 설정 저장
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Skills Manager Modal */}
      {showSkillsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0d1322] p-5 shadow-2xl space-y-4 select-text">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">
                  커스텀 스킬 추가 · 관리
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  SKILL.md 파일을 불러오거나 새 전시관 유형을 직접 등록하세요.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSkillsModal(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                닫기
              </button>
            </div>

            <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-indigo-200">
                SKILL.md / 가이드 문서(.md, .txt) 바로 불러오기
              </div>
              <button
                type="button"
                onClick={handleImportSkillMd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                SKILL.md 불러오기
              </button>
            </div>

            {customSkills.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {customSkills.map((sk) => (
                  <div
                    key={sk.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        handleHallTypeChange(sk.id);
                        setShowSkillsModal(false);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-indigo-300 truncate">
                        ★ {sk.shortLabel}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {sk.reference}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomSkill(sk.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
              <p className="text-xs font-bold text-white">+ 새 커스텀 스킬 만들기</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={skillDraft.shortLabel}
                  onChange={(e) =>
                    setSkillDraft((d) => ({ ...d, shortLabel: e.target.value }))
                  }
                  placeholder="버튼 이름 (예: 기획전)"
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={skillDraft.formatSpec}
                  onChange={(e) =>
                    setSkillDraft((d) => ({ ...d, formatSpec: e.target.value }))
                  }
                  placeholder="판형·분량"
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <input
                type="text"
                value={skillDraft.label}
                onChange={(e) =>
                  setSkillDraft((d) => ({ ...d, label: e.target.value }))
                }
                placeholder="상세 스킬명"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <textarea
                rows={3}
                value={skillDraft.rulesText}
                onChange={(e) =>
                  setSkillDraft((d) => ({ ...d, rulesText: e.target.value }))
                }
                placeholder="핵심 설계 규칙 (한 줄에 하나씩)"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white resize-y"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveCustomSkill}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  스킬 저장
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved Projects Modal */}
      {showProjectsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0d1322] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-white">
                내 PC 저장 프로젝트 ({savedProjects.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setProject(createEmptyProject(project.hallType));
                    setDirty(false);
                    setShowProjectsModal(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  새 프로젝트
                </button>
                <button
                  type="button"
                  onClick={() => setShowProjectsModal(false)}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  닫기
                </button>
              </div>
            </div>

            {savedProjects.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                저장된 프로젝트가 없습니다.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {savedProjects.map((item) => {
                  const itemPreset = allPresets.find((p) => p.id === item.hallType);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setProject(item);
                          setDirty(false);
                          setShowProjectsModal(false);
                        }}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {itemPreset?.shortLabel || item.hallType} ·{' '}
                          {item.clientOrg || '발주처 미입력'} · {item.activeStage}단계
                        </div>
                      </button>
                      {item.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(item.id!)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 left-4 z-50 rounded-xl border border-amber-400/40 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-amber-200 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
