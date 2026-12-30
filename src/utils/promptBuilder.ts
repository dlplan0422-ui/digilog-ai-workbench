import { HALL_PRESETS } from '../data/hallPresets';
import {
  COMMON_STAGE1_RULES,
  COMMON_STAGE2_RULES,
  COMMON_STAGE3_RULES,
  COMMON_STAGE4_RULES,
} from '../data/commonSkill';
import { getPageBlueprint } from '../data/pageBlueprints';
import type { HallPreset, ProposalProject } from '../types';

function resolvePreset(project: ProposalProject, preset?: HallPreset): HallPreset {
  return preset || HALL_PRESETS[project.hallType as keyof typeof HALL_PRESETS] || HALL_PRESETS.museum;
}

export function buildStep1Prompt(project: ProposalProject, customPreset?: HallPreset): string {
  const preset = resolvePreset(project, customPreset);
  const tocText = preset.toc
    .map((t) => `- ${t.chapter} (${t.ratio}): ${t.items}`)
    .join('\n');
  const rulesText = preset.signatureRules.map((r, i) => `${i + 1}. ${r}`).join('\n');
  const rawSkillBlock = preset.rawSkillMarkdown
    ? `\n## 추가 커스텀 스킬 지침 (SKILL.md 전문)\n${preset.rawSkillMarkdown.slice(0, 6000)}\n`
    : '';
  const templateBlock = project.appliedTemplateGuide
    ? `\n## 적용할 편집 샘플 제안서 폼 (${project.appliedTemplateName || '선택된 샘플'})\n반드시 아래 샘플 제안서의 목차 구성·장표 전개·표 컬럼·편집 톤을 그대로 적용하여 작성하세요.\n${project.appliedTemplateGuide.slice(0, 4000)}\n`
    : '';

  return `[역할] 너는 주식회사 디지로그플랜의 공공입찰 전시제안서 PM이자 RFP 정밀 분석가(Gemini/Antigravity)다.
아래 전시관 유형 표준 구조와 RFP 요약을 바탕으로 **1단계: RFP 분석 · 페이지맵 · 연출총괄표 기준서**를 작성해 줘.

## 1. 사업 기본 정보
- 사업명: ${project.title || '(미입력)'}
- 발주처: ${project.clientOrg || '(미입력)'}
- 사업예산: ${project.budget || '(미입력)'}
- 판형 및 분량 제한: ${project.pageLimit || preset.formatSpec}
- 적용 스킬 유형: ${preset.label} (기준: ${preset.reference})

## 2. 적용할 표준 대목차
${tocText}

## 3. 이 유형의 필수 설계 규칙
${rulesText}

${getPageBlueprint(project.hallType)}

${COMMON_STAGE1_RULES}
${rawSkillBlock}${templateBlock}
## 4. RFP · 과업지시서 핵심 내용
${project.rfpSummary || '(여기에 RFP 핵심 내용을 입력해 주세요)'}

## 5. 요청 산출물 (마크다운 표와 개조식으로 출력)
1. **RFP 핵심 요구사항 및 제약조건 요약** (공간·천고·채광·동선·필수 콘텐츠·BF/보존환경)
2. **전체 페이지맵 (Page Map)** — 분량 제한(${project.pageLimit || preset.formatSpec})에 맞춘 페이지별 배정표
3. **연출총괄표 초안 (Single Source of Truth)** — 컬럼: \`${preset.masterTableColumns}\`
   - 모든 아이템에 고유 번호(예: 1-1, 2-1)를 부여하고, 모형 치수(W×D m) 및 주요 HW 규격(인치·피치·센서·음향)을 초기 반영할 것.`;
}

export function buildStep2Prompt(
  project: ProposalProject,
  mode: 'strategy' | 'critique',
  customPreset?: HallPreset
): string {
  const preset = resolvePreset(project, customPreset);

  if (mode === 'strategy') {
    return `[역할] 너는 공공입찰 전시 분야 수주 전략 참모(ChatGPT)다.
아래 1단계 분석 및 연출총괄표를 검토하고, 경쟁사를 압도할 **수주 차별화 전략(Win Theme 3축)**과 **킬러 체험/매체 아이디어**를 제안해 줘.

## 사업 정보
- 사업명: ${project.title || '(미입력)'} (${preset.label})
- 발주처: ${project.clientOrg || '(미입력)'} | 예산: ${project.budget || '(미입력)'}

## 1단계 분석 및 연출총괄표
${project.step1Analysis || '(1단계 결과를 먼저 붙여넣어 주세요)'}

${COMMON_STAGE2_RULES}

## 요청 산출물
1. **수주 핵심 전략(Win Theme) 3축** — 각 축을 [감성/가치 키워드 + 공간/콘텐츠 구현 솔루션 + 평가위원 설득 논리]로 정리
2. **시그니처 킬러 아이템 2~3종 제안** — 최신 전시 트렌드(아날로그 트리거 + 디지털 인터랙션, AR/AI/촉각 BF 등) 반영
3. **연출총괄표 보강 제안** — 빠진 필수 과업이나 배점이 높아질 추가 제안 포인트 3가지`;
  }

  return `[역할] 너는 공공입찰 기술능력평가의 까다로운 심사위원장(ChatGPT 모의심사관)이다.
아래 1단계 연출총괄표와 현재 전략을 보고 **감점 요인, 실현 가능성 리스크, 예상 질의응답(PT Q&A)**을 냉정하게 짚어줘.

## 사업 정보 & 중점 심사 관점
- 사업명: ${project.title || '(미입력)'} (${preset.label})
- 유형별 핵심 심사 포인트: ${preset.chatgptCritiqueFocus}

${COMMON_STAGE2_RULES}

## 검토 대상 (1단계 기준서 및 현재 전략)
${project.step1Analysis || '(1단계 결과 없음)'}

${project.step2Strategy ? `--- 현재 전략 ---\n${project.step2Strategy}` : ''}

## 요청 산출물
1. **예상 감점 요인 Top 5** (심각도: 상/중/하 + 구체적 보완 처방)
2. **예산·공정·유지보수 리스크 체크**
3. **발표 평가(PT) 예상 압박 질문 5개 및 모범 답변 키워드**`;
}

export function buildStep3Prompt(project: ProposalProject, customPreset?: HallPreset): string {
  const preset = resolvePreset(project, customPreset);
  const rawSkillNote = preset.rawSkillMarkdown
    ? `\n## 참고 커스텀 스킬 지침\n${preset.rawSkillMarkdown.slice(0, 4000)}\n`
    : '';
  const templateNote = project.appliedTemplateGuide
    ? `\n## 적용할 편집 샘플 제안서 폼 (${project.appliedTemplateName || '선택된 샘플'})\n${project.appliedTemplateGuide.slice(0, 3500)}\n`
    : '';

  return `[역할] 너는 공공입찰 전시제안서 전문 수석 카피라이터 겸 스토리텔러(Claude)다.
아래 1단계 연출총괄표(번호·아이템명 절대 변경 금지)와 2단계 수주 전략을 바탕으로, **실제 제안서 본문에 바로 넣을 수 있는 완성도 높은 한국어 서사·카피·세부연출 원고**를 집필해 줘.

## 사업 정보 및 문체 가이드
- 사업명: ${project.title || '(미입력)'} | 발주처: ${project.clientOrg || '(미입력)'}
- 전시관 유형: ${preset.label} (${preset.formatSpec})
- 문체·서사 지침: ${preset.claudeToneGuide}

${COMMON_STAGE3_RULES}
${rawSkillNote}${templateNote}
## 1단계 기준서 (번호·아이템명 100% 유지)
${project.step1Analysis || '(1단계 결과를 먼저 붙여넣어 주세요)'}

## 2단계 수주 전략 및 보완 포인트
${project.step2Strategy || '(2단계 전략이 있다면 여기에 반영됩니다)'}

## 요청 산출물
1. **제안서 전체 메인 슬로건 & 스토리라인 (기-승-전-결)**
2. **존(Zone)별 2줄 감성 헤드라인**
3. **코너별 세부연출 원고** (총괄표 번호 그대로 유지):
   - \`[No.] 아이템명\`
   - \`연출내용\`: 2~4줄 압축 실행형(대상 + 공간·매체 구현 + 관람객 행동·경험)
   - \`연출매체\`: 실측 치수(W×D m) 및 핵심 HW 규격 유지·구체화
   - \`전시자료 / 근거\`: 실제 유물·사료·통계·모티브 출처 제안
   - \`체험 프로세스(STEP 1~3)\` 또는 \`영상 시나리오(Scene #1~#4)\`: 디지털·영상·체험 코너 필수 작성
4. **페이지별 차별화 특화 박스 카피** (\`연출 특화\` / \`체험 특화\` / \`UX Point\`)`;
}

export function buildStep4Prompt(project: ProposalProject, customPreset?: HallPreset): string {
  const preset = resolvePreset(project, customPreset);
  const templateNote = project.appliedTemplateGuide
    ? `\n## 적용할 편집 샘플 제안서 폼 (${project.appliedTemplateName || '선택된 샘플'})\n${project.appliedTemplateGuide.slice(0, 3500)}\n`
    : '';

  return `[역할] 너는 공공입찰 전시제안서 최종 편집 총괄이다.
아래 1~3단계 결과를 하나로 통합해 **발주처에 그대로 제출할 수 있는 완성형 세부연출페이지 본문**으로 정리해 줘.
⚠️ **중요 (블라인드·제출용 품질 원칙)**:
- 회사명(디지로그플랜 등)·로고·연락처 **절대 표기 금지** (무기명 블라인드 심사 기준).
- \`3D 개념도 발주 지시\`, \`Pin 6-1\`, \`루페 ①\`, \`KEYMAP 위치: ○○○●○\`, \`시점:\`, \`설비 지시선:\` 같은 **내부 제작 메모 문구는 절대 본문에 쓰지 말고**, 심사위원이 읽는 정식 제안서 문체로 작성할 것.

## 사업 정보 & 페이지별 표준 구조
- 사업명: ${project.title || '(미입력)'} (${preset.label} · ${project.pageLimit || preset.formatSpec})
- 개념도 설계 표준: ${preset.diagramGuide}

${getPageBlueprint(project.hallType)}

${COMMON_STAGE4_RULES}
${templateNote}
## 1단계 기준서 (연출총괄표)
${project.step1Analysis || '(없음)'}

## 3단계 Claude 집필 원고
${project.step3Narrative || '(3단계 원고를 먼저 붙여넣어 주세요)'}

## 요청 산출물
1. **발주처 제출용 존(Zone)별 세부연출 본문** (각 존을 아래 형식으로 깔끔하게 통일):
   - \`## Zone N. 존명 — 핵심 주제\`
   - 2줄 감성 헤드라인 / 한 문장 공간 개념
   - 코너별 카드(\`[No.] 아이템명\`: 연출내용 2~4줄 상세 설명 + 연출매체 실측 치수·HW 규격 + 전시자료/근거)
   - 해당 존의 체험 시나리오 또는 공간 특화 포인트 (간결한 표/불릿)
2. **운영·유지관리·BF 환경계획 요약** (사업추진일정 핵심 마일스톤, 통합제어·하자보수 기준, 배리어프리 핵심 반영사항)
3. **최종 정합성 검증 요약** (연출총괄표 번호·아이템명·연출매체 일치 여부, 단 5줄 이내 표로 간결 정리)`;
}

export function buildRevisionPrompt(
  stageLabel: string,
  currentOutput: string,
  instruction: string,
  project: ProposalProject
): string {
  return `[역할] 너는 주식회사 디지로그플랜 공공입찰 전시제안서 담당 AI다.
아래는 현재 작업 중인 **${stageLabel}** 결과물이다. 사용자의 **수정 지시**를 정확히 반영하여 **전체 수정본을 마크다운 형식으로 다시 출력**해 줘. (불필요한 인사말 없이 수정된 완성 본문만 출력)

## 사업 기본 정보
- 사업명: ${project.title || '(미입력)'}
- 발주처: ${project.clientOrg || '(미입력)'}
- 사업비: ${project.budget || '(미입력)'}
- 제안서 규격: ${project.pageLimit || '(미입력)'}
${project.appliedTemplateName ? `- 적용 편집 샘플 폼: ${project.appliedTemplateName}` : ''}

## 현재 결과물
${currentOutput || '(아직 작성된 초안이 없습니다. 아래 지시에 따라 새로 작성해 주세요.)'}

## 사용자 수정 지시사항
${instruction}`;
}

export interface DiagnosticResult {
  dummyHits: string[];
  specMatches: number;
  hasStepFlow: boolean;
  hasSceneStrip: boolean;
  hasKeymap: boolean;
  totalChars: number;
  completionRate: number;
}

export function runAutoDiagnostics(project: ProposalProject): DiagnosticResult {
  const combined = [
    project.step1Analysis,
    project.step2Strategy,
    project.step3Narrative,
    project.step4Final,
  ].join('\n');

  const dummyPatterns = [
    /lorem\s+ipsum/gi,
    /TBD/g,
    /추후\s*기입/g,
    /미정/g,
    /\[입력\]/g,
    /예시\s*텍스트/g,
  ];
  const dummyHits: string[] = [];
  for (const pat of dummyPatterns) {
    const matches = combined.match(pat);
    if (matches && matches.length > 0) {
      dummyHits.push(`${matches[0]} (${matches.length}건)`);
    }
  }

  const specRegex =
    /(\d+(?:\.\d+)?\s*[×xX*]\s*\d+(?:\.\d+)?\s*m|\d+(?:\.\d+)?\s*mm|\d+\s*인치|\d+"|pitch|OLED|LED|센서|프로젝터|프로젝션|서라운드|스피커|키오스크|촉각|점자)/gi;
  const specMatches = (combined.match(specRegex) || []).length;

  const hasStepFlow = /STEP\s*1|①.*②|체험\s*프로세스|체험\s*방법/i.test(combined);
  const hasSceneStrip = /Scene\s*#?1|#1\s*[^0-9]|시나리오/i.test(combined);
  const hasKeymap = /KEYMAP|키맵|keyplan/i.test(combined);

  const filledStages = [
    project.rfpSummary.trim().length > 20,
    project.step1Analysis.trim().length > 20,
    project.step2Strategy.trim().length > 20,
    project.step3Narrative.trim().length > 20,
    project.step4Final.trim().length > 20,
  ].filter(Boolean).length;

  return {
    dummyHits,
    specMatches,
    hasStepFlow,
    hasSceneStrip,
    hasKeymap,
    totalChars: combined.trim().length,
    completionRate: Math.round((filledStages / 5) * 100),
  };
}

export function buildExportMarkdown(
  project: ProposalProject,
  customPreset?: HallPreset
): string {
  const preset = resolvePreset(project, customPreset);
  return `# ${project.title || '무제 전시제안서 프로젝트'}

- **전시관 유형**: ${preset.label} (기준: ${preset.reference})
- **발주처**: ${project.clientOrg || '-'}
- **예산**: ${project.budget || '-'}
- **판형 / 분량 제한**: ${project.pageLimit || preset.formatSpec}
- **최종 수정일**: ${new Date(project.updatedAt).toLocaleString('ko-KR')}

---

## 0. RFP · 과업지시서 핵심 요약
${project.rfpSummary || '_미입력_'}

---

## 1단계 · RFP 분석 · 페이지맵 · 연출총괄표 (Gemini / Antigravity)
${project.step1Analysis || '_미입력_'}

---

## 2단계 · 수주 전략(Win Theme) 및 모의심사 피드백 (ChatGPT)
${project.step2Strategy || '_미입력_'}

---

## 3단계 · 전시 서사 · 카피 · 세부연출 원고 (Claude)
${project.step3Narrative || '_미입력_'}

---

## 4단계 · 최종 세부연출 스토리보드 및 3D 개념도 발주 지시서 (통합)
${project.step4Final || '_미입력_'}
`;
}
