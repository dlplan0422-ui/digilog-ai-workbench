import type { BuiltinHallType, HallPreset, HallType, ProposalProject } from '../types';
import { DEFAULT_QA_CHECKS } from '../types';

export const HALL_PRESETS: Record<BuiltinHallType, HallPreset> = {
  museum: {
    id: 'museum',
    label: '박물관 (역사관·시립·국공립)',
    shortLabel: '박물관',
    reference: '이천시립박물관 + 박물관 아카이브 7건 표준',
    formatSpec: 'A3 가로 · 권장 30~36p',
    accentClass: 'from-amber-500/20 to-orange-500/10 border-amber-500/40',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    summary:
      '유물·지역사 중심 상설전(투시도+대각선 아이소 페어), 가변형 기획전시실, 가족/사회교육실, 수장고 계획, 배리어프리(BF) 환경계획을 아우르는 정통 박물관 구조.',
    toc: [
      { chapter: 'Ⅰ. 제안개요', ratio: '5p', items: '사업이해 · 지역/현황분석 · 타깃 · 사례분석(역사박물관/복합문화공간)' },
      { chapter: 'Ⅱ. 전시기본계획', ratio: '2~3p', items: '전시주제/스토리라인 · 특성화방안(지역 상징 키워드+공간디자인)' },
      { chapter: 'Ⅲ. 공간구성계획', ratio: '4p', items: '완성예상도 · 평면계획 · 층별 동선/조닝 · 연출총괄표' },
      { chapter: 'Ⅳ. 세부연출계획', ratio: '13~15p', items: '로비 · 상설전시실(2p 페어) · 가변형 기획실 · 교육실 · 영상실 · 앱 · 수장고' },
      { chapter: 'Ⅴ. 사업관리·환경', ratio: '4p', items: '추진일정/TFT · 교육/유지보수 · MI/사인 · 전시환경/BF 계획' },
    ],
    masterTableColumns: '공간구분(층/실) | Zone | No.(2단/3단) | Item | 특화여부 | 연출내용 | 연출매체(치수·규격)',
    signatureRules: [
      '전시실 1실 = 2페이지 페어(홀수장: 풀블리드 투시도 / 짝수장: 대각선 대형 아이소 컷어웨이 + 원형 확대 콜아웃)',
      '연출내용 4단 서사: 2줄 헤드라인 → 번호·제목 → 압축 실행본문(2~4줄) → 전시자료(유물·국보/보물 번호)·STEP 1~3',
      '연출매체 표기: 모형/디오라마 실측 크기(W×D m) + 디지털 HW 핵심 규격(인치·피치·센서·음향) 병기',
      '박물관 4대 필수 모듈: 상설 유물전시실, 가변형 기획전시실, 가족/사회교육실, 항온항습 수장고',
    ],
    claudeToneGuide:
      '격조 있고 신뢰감 있는 박물관 학예 서사체. 각 코너 본문은 2~4줄 압축 실행형으로 쓰고, 역사적 고증 사료·유물 지정번호·인물 인용구를 별도 근거 박스로 분리하세요.',
    chatgptCritiqueFocus:
      '유물 보존환경(조도·항온항습·수장고), 학술 고증 근거, 배리어프리(촉각모형·점자·수어), 총괄표-세부페이지 번호 정합성 관점에서 감점 요인을 집중 점검하세요.',
    diagramGuide:
      '홀수장: 어두운 톤 눈높이 풀블리드 3D 투시도 + 우상단 적층형 KEYMAP + 하단 반투명 바(단위 플로팅 아이소). 짝수장: 밝은 배경 대각선 아이소메트릭 컷어웨이 + 총괄표 일치 번호 핀 + 설비 지시선 + 원형 확대 루페 2~3개.',
  },
  experience: {
    id: 'experience',
    label: '체험관 (실감미디어·어린이·XR)',
    shortLabel: '체험관',
    reference: '친환경첨단그린스마트센터 기술제안서',
    formatSpec: 'A3 가로 · 권장 40~55p',
    accentClass: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/40',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    summary:
      '3대 테마존(몰입 미디어·1인칭 미션 체험·XR/메타버스 확장), 존별 RFP→제안방향 1:1 대응 박스, Ambience Design, 다중지능이론, TCP/IP 통합제어 중심 구조.',
    toc: [
      { chapter: 'Ⅰ. 사업의 이해', ratio: '4~5p', items: '거점 위상 · 타깃/관광트렌드 · 사례분석 · 지역자원→3대 키워드 도출' },
      { chapter: 'Ⅱ. 전시기획', ratio: '4~5p', items: '전시주제/스토리라인 · 특화전략(Space/Contents) · 연출총괄표' },
      { chapter: 'Ⅲ. 전시연출·콘텐츠', ratio: '25~32p', items: '완성예상도 · 평면/동선 · 3대 테마존(Wonder/Water/World) · MI' },
      { chapter: 'Ⅳ. 사업관리·운영', ratio: '7~8p', items: '운영/안전 · 홍보/상권연계 · TCP/IP 통합제어 · 품질/A/S(48h) · TFT/일정' },
    ],
    masterTableColumns: 'Space | Zone | Corner | NO | Item | Contents(연출내용) | Media/Tech(연출매체)',
    signatureRules: [
      '3단 체험 스펙트럼: ① 몰입·감각존(아나몰픽 LED/4면 프로젝션) → ② 참여·미션존(캐릭터/다중지능이론) → ③ 확장존(XR/메타버스)',
      '핵심 존 좌측 상단에 [제안요청서(면적·천고·요구)] → [제안방향] 대응 박스 고정 배치',
      'Ambience Design(소리·바람·물·빛·온도·파티클·버츄얼리티) 및 물리 기반 인터랙션 시나리오 명시',
      '어린이·가족 안전인증, 동시 수용인원·회전율, TCP/IP 통합제어 및 48시간 내 장애대응 수치화',
    ],
    claudeToneGuide:
      '생동감 있고 몰입도 높은 1인칭 체험 서사. 관람객의 발걸음·손짓·동작에 따라 공간이 어떻게 반응하는지 감각 동사 중심으로 STEP 1~3 / Scene #1~#4를 구체화하세요.',
    chatgptCritiqueFocus:
      '공간 천고/면적 대비 투사거리·트래킹 실현 가능성, 어린이 안전·회전율 병목, 개관 후 미디어 유지보수·콘텐츠 교체 용이성 관점에서 날카롭게 검증하세요.',
    diagramGuide:
      '존별 인트로 풀블리드 미디어아트 투시도 + 좌측 상단 [RFP→제안방향] 박스 + 우상단 KEYMAP + 다음 장에 인터랙션 반응 시퀀스 및 오프라인↔XR/메타버스 연계 아키텍처 도식.',
  },
  contents: {
    id: 'contents',
    label: '콘텐츠 (실감·ICT·앱·통합운영)',
    shortLabel: '콘텐츠',
    reference: '정림사지박물관 백제불교콘텐츠 구축 제안서',
    formatSpec: 'A4 세로 · 권장 80~160p (컨소시엄형)',
    accentClass: 'from-sky-500/20 to-indigo-500/10 border-sky-500/40',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    summary:
      '대규모 ICT·실감콘텐츠 구축용 A4 세로 고밀도 구조. 컨소시엄 역량, [내용/기법/매체] 3줄 스펙, 제안필수사항 확인표, 기술주안점, 통합운영관리시스템 포함.',
    toc: [
      { chapter: 'Ⅰ. 제안사업자 현황', ratio: '15~25p', items: '컨소시엄 참여사별 일반·조직·재무·보유기술·실적 · 컨소시엄 역량' },
      { chapter: 'Ⅱ. 제안개요', ratio: '15~20p', items: '사업·시설 이해 · 사례(인근/유사/첨단매체 3종) · 전략 · 주제/스토리 · 특장점' },
      { chapter: 'Ⅲ. 기술부문', ratio: '70~90p', items: '평면(수용인원/관람시간) · 총괄표 · 공간별 콘텐츠 상세 · 앱 · 통합운영관리 · 제안필수사항 확인표' },
      { chapter: 'Ⅳ. 사업수행·관리', ratio: '15~20p', items: '추진체계 · 업무분장 · 일정 · 산출물 관리 · 시범운영/QA · 리스크' },
      { chapter: 'Ⅴ. 기타부문', ratio: '5~10p', items: '교육훈련 · 하자보수 · 기타 지원사항(추가제안)' },
    ],
    masterTableColumns: '구분(공간) | 번호 | 콘텐츠명 | [내용] | [기법] | [매체/HW규격] | RFP요구코드',
    signatureRules: [
      '아이템당 A4 세로 1~2p 고밀도 구성: 상단 [내용]/[기법]/[매체] 3줄 요약 → 중앙 아이소(HW 지시선) → 하단 전시자료/고증도해',
      'RFP 요구코드(INT-01, CNT-01 등) 1:1 매핑 [제안필수사항 확인표]를 존별 및 기술부문 말미에 필수 수록',
      '핵심 존마다 [기술적 주안점](엣지블렌딩·인터랙티브 센서·지향성 스피커·4K 60fps) 카드 정리',
      '통합운영 관리 시스템(디바이스 제어·상태/CCTV 모니터링·Rule·로그·피플카운팅) 및 모바일 앱 연동 필수',
    ],
    claudeToneGuide:
      '논리적이고 기술 신뢰도가 높은 엔지니어링·학술 복합 문체. 추상적 미사여구를 줄이고 [내용]/[기법]/[매체]가 명확히 구분되도록 작성하세요.',
    chatgptCritiqueFocus:
      'RFP 요구코드 누락 여부, HW/SW 호환성 및 네트워크 부하, 엣지블렌딩/음향 간섭 해결책, 산출물·시범운영·하자보수 범위의 빈틈을 점검하세요.',
    diagramGuide:
      'A4 세로 중앙에 단위 코너 아이소메트릭 + 프로젝터/미디어PC/센서/스피커 지시선, 문화재 조형·비례 도해, 그리고 시스템 아키텍처(CMS·디바이스·피플카운팅) 다이어그램.',
  },
  culture: {
    id: 'culture',
    label: '문화관 (문학관·인문복합공간)',
    shortLabel: '문화관',
    reference: '강경산 문화공간 조성사업 제안서',
    formatSpec: 'A3 가로 · 권장 28~32p',
    accentClass: 'from-rose-500/20 to-pink-500/10 border-rose-500/40',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    summary:
      '과거 vs 현재 감성 프롤로그, 단일 인문 메타포(예: 창), 문학 구절 간지, 복층 건축환경 제약 진단, 1인칭 시점 감성연출, 개관 특별전, IoT Smart Solution 구조.',
    toc: [
      { chapter: 'PROLOGUE · 목차', ratio: '3p', items: '표지 · 과거vs현재 대비 프롤로그(1p) · 목차' },
      { chapter: 'Ⅰ. 제안개요', ratio: '4p', items: '사업이해 · 현황/복층 건축환경 제약 분석 · 타깃/사례 · 지역 인문자산 분석' },
      { chapter: 'Ⅱ. 전시기본계획', ratio: '9p', items: '간지 · 단일 메타포 스토리라인 · 핵심전략 3p(컨셉/1인칭공간/IoT) · 완성예상도 · 동선(일반/BF) · 평면 · 총괄표' },
      { chapter: 'Ⅲ. 세부연출계획', ratio: '11p', items: '간지 · 층별 전개(B1F→1F→2F) · 1인칭 세트 아이소 · 가변 기획실(개관특별전) · MI/색채/UD/IoT 환경계획' },
      { chapter: 'Ⅳ. 관리운영계획', ratio: '3p', items: '간지 · 수행조직/공정/일정(1p) · 유지관리/하자보수/장애대응/기술이전(1p)' },
    ],
    masterTableColumns: '층/존(메타포) | 코너명 | No. | 아이템명 | 연출내용 | 연출매체 | 비고',
    signatureRules: [
      '단일 인문 메타포(예: 자연의 창·작가의 창·거리의 창·소통의 창)로 전 층과 모든 코너명을 일관 관통',
      '대단원 간지(Divider)에 지역 문학 구절/인용문을 배치해 도록 같은 서정적 리듬 형성',
      '복층·협소공간·채광 등 건축환경 제약을 층별 3D 아이소로 진단하고 1인칭 시점 공간연출로 해결',
      '가변형 기획전시실에 지역 대표 인물 개관 특별전 기획안 예시 + 배후 IoT Smart Solution 결합',
    ],
    claudeToneGuide:
      '인문학적 울림과 품격이 살아 있는 서정적 에세이·큐레이션 문체. 1인칭 시점(“작가의 창 너머로 마주하는…”)과 지역 인물·작품 인용을 자연스럽게 녹여내세요.',
    chatgptCritiqueFocus:
      '단일 메타포가 억지스럽지 않고 전 층 동선에 녹아드는지, 협소·복층 건축 제약(채광·동선 병목·유모차/휠체어)이 실질적으로 해결되었는지 검증하세요.',
    diagramGuide:
      '과거vs현재 대비 일러스트 프롤로그 + 층별 건축제약 분석 아이소 + 감성 3D 투시도 + 작가의 작업실/거리 1인칭 시퀀스 아이소메트릭 + IoT 통합제어 다이어그램.',
  },
  pr: {
    id: 'pr',
    label: '홍보관 (인물기념·기관·브랜드)',
    shortLabel: '홍보관',
    reference: '엄홍길전시관 내부 전시 연출 제안서',
    formatSpec: 'A3 가로 · 초압축 16~22p',
    accentClass: 'from-violet-500/20 to-purple-500/10 border-violet-500/40',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    summary:
      '15~25p 분량 제한 입찰에 최적화된 초고밀도 고임팩트 구조. Q&A·명언 슬로건, 3대 핵심전략 수직 3단 비교, 평면·총괄표 1장 통합, 시그니처 매체 단독 특화장 + 외부 조형물.',
    toc: [
      { chapter: '표지 · 목차', ratio: '2~3p', items: '제출용 표지 · 인물/기관 대표 비주얼+목차 통합장' },
      { chapter: 'Ⅰ. 사업의 이해', ratio: '4p', items: '사업분석(3대 가치) · 사례(Multi-Showcase/Gallery) · Q&A 브랜드 슬로건 · 3대 특화전략 수직 3단' },
      { chapter: 'Ⅱ. 공간구성계획', ratio: '2p', items: '풀블리드 전체 아이소 완성예상도(1p) · 평면+동선+총괄표+수용인원 통합장(1p)' },
      { chapter: 'Ⅲ. 전시연출계획', ratio: '6~8p', items: 'Zone 1~4 투시도(명언 헤드라인+하단 4~5카드) · 시그니처 매체 단독 특화(1p) · 외부 상징조형물(1p)' },
      { chapter: 'Ⅳ. 관리·운영계획', ratio: '2p', items: '사업수행·유지관리·하자보수(1p) · 기술이전·교육·시험운영·홍보(1p)' },
    ],
    masterTableColumns: 'Zone | No. | 아이템명 | 핵심 연출내용(1~2줄) | 연출매체 | 특화',
    signatureRules: [
      '분량 제한(15~25p) 준수: 서론 4p + 공간개요 2p + 관리 2p로 압축하고 세부연출에 지면 45%+ 집중',
      'Q&A 브랜드 슬로건 + 각 Zone 상단에 인물/기관의 실제 명언·철학 문구 대형 타이포 배치',
      '3대 핵심전략(예: 영감·실감·공감)을 수직 3단 컬럼으로 킬러 매체와 1:1 매칭',
      '가장 강력한 시그니처 체험물 1종 단독 특화장(1p) + 외부 랜드마크 조형물(1p)로 완결',
    ],
    claudeToneGuide:
      '짧고 강렬한 브랜드 카피라이팅 문체. 군더더기 없는 1~2줄 압축 문장과 심금을 울리는 Q&A 슬로건, Zone별 핵심 명언 헤드라인을 만드세요.',
    chatgptCritiqueFocus:
      '분량 제한 내 핵심 배점 항목 누락 여부, 3대 특화전략의 임팩트와 차별성, 연간 수용인원·관람코스(30분/1시간) 산출의 타당성을 점검하세요.',
    diagramGuide:
      '풀블리드 전체 아이소 완성예상도 + 4분할 통합 평면장 + Zone별 압도적 투시도(하단 4~5카드) + 시그니처 매체 단독 해부도(모형+AR UI) + 외부 조형물 주/야간 투시도.',
  },
  science: {
    id: 'science',
    label: '과학관 (기후·환경·생태교육원)',
    shortLabel: '과학관',
    reference: '충남기후환경교육원 기술능력제안서',
    formatSpec: 'A3 가로 · 권장 38~46p',
    accentClass: 'from-cyan-500/20 to-blue-500/10 border-cyan-500/40',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    summary:
      '과학 통계·공신력 출처의 세부페이지 직접 탑재, 시간표(13:10 #2.2) + 게이미피케이션(체험밴드·화폐·APP), 작동전시물(개요/체험 2단), BALT, 생애주기별 커리큘럼 구조.',
    toc: [
      { chapter: '프롤로그 · 목차', ratio: '3p', items: '표지 · 과학/사회 이론 프롤로그(예: 3.5% 법칙) · 목차' },
      { chapter: 'Ⅰ. 제안개요', ratio: '7p', items: '사업이해(방문통계) · 생애주기/BALT/APP · 사례분석 · 설문기반 방향성' },
      { chapter: 'Ⅱ. 사업계획', ratio: '9p', items: '단지조닝 · 1박2일/당일 시나리오 · 게이미피케이션(밴드/화폐) · 동선 · 총괄표 · 작동전시물 계획' },
      { chapter: 'Ⅲ. 전시·체험·기타', ratio: '20p', items: '시간표 기반 세부연출(위기→대응→BALT→메이커스→생활→퇴소) · 생애주기 커리큘럼 · ICT(밴드+APP) · MI' },
      { chapter: 'Ⅳ~Ⅴ. 관리·일정', ratio: '3~4p', items: '하자보수(2년/SW 1년) · 건축/전시/교육 협업 · 안전관리 · 추진일정/예산' },
    ],
    masterTableColumns: '시간표/번호 | 존명 | 아이템명 | 과학원리(개요) | 조작·체감(체험) | 점수/화폐 | 연출매체',
    signatureRules: [
      '세부연출페이지마다 공신력 있는 과학 통계·지도·출처(기상청·국립해양조사원·IUCN 등) 인포그래픽 직접 탑재',
      '시간표(#2.2 13:10) 기반 교육 타임라인 + 체험밴드(RFID)·포인트/화폐·APP 게이미피케이션 엔진 통합',
      '작동전시물(인간동력·압전발판·워밍시스템 등)은 [개요(원리)] + [체험(조작·반응)] 2단 구조로 명확히 서술',
      'BALT(교육도구로서의 건축물: Active/Passive 설비) 및 유아~성인 생애주기별 교육 커리큘럼 매트릭스 필수',
    ],
    claudeToneGuide:
      '명쾌하고 과학적 근거가 탄탄한 교육·탐구 문체. 모든 체험 아이템을 [개요(과학적 원리/문제)]와 [체험(관람객의 신체 조작과 변화)] 2단으로 구조화하세요.',
    chatgptCritiqueFocus:
      '과학적 사실 오류·출처 누락 여부, 작동전시물 내구성·안전성, 체험밴드/APP 게이미피케이션의 현장 운영 병목, 생애주기별 교육과정 적합성을 집중 검증하세요.',
    diagramGuide:
      '상단 타임라인 시계 아이콘(#2.2 13:10) + 좌상단 점수/화폐 배지 + 공신력 출처 지도/통계 인포그래픽 + 컬러풀한 존 아이소메트릭 + 체험밴드↔APP↔통합컨트롤 ICT 구성도.',
  },
};

export const HALL_TYPE_LIST: HallPreset[] = [
  HALL_PRESETS.museum,
  HALL_PRESETS.experience,
  HALL_PRESETS.contents,
  HALL_PRESETS.culture,
  HALL_PRESETS.pr,
  HALL_PRESETS.science,
];

export const QA_ITEMS: { key: keyof typeof DEFAULT_QA_CHECKS; label: string; desc: string }[] = [
  {
    key: 'noDummyText',
    label: '더미 텍스트·타 사업 잔존물 제거',
    desc: '3D 투시도 내부 패널의 Lorem Ipsum, 이전 제안서 문구/뱃지, 무관한 예시 이미지 요소가 없는지 확인',
  },
  {
    key: 'pinSync',
    label: '총괄표 ↔ 세부페이지 ↔ 개념도 핀 100% 일치',
    desc: '번호(1-1 / 1.1.1), 아이템명, 연출매체 표기가 세 곳 모두 완전히 동일한지 대조',
  },
  {
    key: 'titleBodyMatch',
    label: '제목–본문–전시자료 정합성 및 오탈자 검수',
    desc: '코너 제목과 본문 주제의 일치, 지정문화유산 번호/출처 정확성, 중복 단어·오탈자 확인',
  },
  {
    key: 'mediaSpecs',
    label: '연출매체 실측 치수·HW 핵심 규격 병기',
    desc: '모형/디오라마 크기(W×D m) 및 디스플레이 인치·피치·센서·음향 규격이 누락되지 않았는지 확인',
  },
  {
    key: 'theaterMeta',
    label: '실감영상관·체험존 운영 메타 정보 명시',
    desc: '상영시간, 적정/최대 동시 수용인원, 구동·센서 방식, 회전율/안전 기준이 표기되었는지 확인',
  },
  {
    key: 'readability',
    label: '시각 가독성 및 레이어 정리',
    desc: '복잡한 투시도 위 텍스트 스크림(어두운 바) 적용, 불필요한 도형 중첩 제거 여부 확인',
  },
];

export function createEmptyProject(hallType: HallType = 'museum'): ProposalProject {
  const preset =
    HALL_PRESETS[hallType as BuiltinHallType] || HALL_PRESETS.museum;
  const now = new Date().toISOString();
  return {
    ownerId: '',
    title: '',
    hallType,
    clientOrg: '',
    budget: '',
    pageLimit: preset.formatSpec,
    rfpSummary: '',
    step1Analysis: '',
    step2Strategy: '',
    step3Narrative: '',
    step4Final: '',
    qaChecks: { ...DEFAULT_QA_CHECKS },
    activeStage: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSampleGyeongjuProject(): ProposalProject {
  const now = new Date().toISOString();
  return {
    ownerId: '',
    title: '2027년 국립경주박물관 사로국 상설전시 개편 정성제안서',
    hallType: 'museum',
    clientOrg: '국립경주박물관',
    budget: '약 18억 원 (부가세 포함)',
    pageLimit: 'A3 가로 · 23p 이내',
    rfpSummary: `[사업 목적]
- 신라 건국 이전 '사로국(斯盧國)'의 형성과 성장 과정을 최신 고고학 발굴 성과(경주 월성·조양동·사라리 유적 등)와 유물 중심으로 재조명
- 관람객이 초기 철기·원삼국 시대 사로국의 대외교류와 제의·생활 문화를 입체적으로 체감하는 몰입형 전시환경 구축

[필수 과업 범위]
1. 프롤로그(V1): 사로국의 탄생을 알리는 대형 몰입 영상 및 상징 공간 연출
2. 상설전시 존: 사로국 6촌 형성 → 철기·토기 기술 혁신 → 대외교류(낙랑·왜·가야) → 왕권의 태동(마립간 전사)
3. 배리어프리(BF): 촉각 유물 복제품, 큰글자/점자 패널, 저상 진열장 및 음성·수어 해설 연동
4. 실측 CAD 기반 동선 계획 및 보존환경(조도·항온항습) 준수`,
    step1Analysis: `### 연출총괄표 초안 (1단계 기준서)
| 공간구분 | Zone | No. | Item | 특화 | 연출내용 | 연출매체 |
| :--- | :--- | :-: | :--- | :-: | :--- | :--- |
| 프롤로그 | 도입부 | 1-1 | 여명, 사로국의 탄생 | ★ | 경주 분지에 모인 6촌의 빛과 신라 건국 서사를 3면 실감 영상으로 압축 전달 | 3면 프로젝션 맵핑(빔페인트 마감), 서라운드 음향(5.1ch), 동작인식센서 |
| 1존 | 6촌의 만남 | 2-1 | 경주 분지 지형과 6촌 | - | 월성·알천 일대 지형 모형 위에 6촌 세력의 형성과 결합 과정을 맵핑 해설 | 지형 축소모형(3.2×2.0m), 상부 프로젝터, 그래픽패널 |
| 2존 | 철과 토기 | 3-1 | 사라리·조양동 철기 혁신 | ★ | 출토 판상철부·와질토기 실물 전시와 AR X-ray 제작공정 겹침 체험 | 벽부형 저반사 진열장, AR 태블릿 키오스크(11"), 촉각 복제모형 |`,
    step2Strategy: '',
    step3Narrative: '',
    step4Final: '',
    qaChecks: { ...DEFAULT_QA_CHECKS },
    activeStage: 1,
    createdAt: now,
    updatedAt: now,
  };
}
