export interface ExtractedRfpMetadata {
  title?: string;
  clientOrg?: string;
  budget?: string;
  pageLimit?: string;
}

function cleanValue(raw: string): string {
  return raw
    .replace(/^[\s:：·\-•|]+/, '')
    .replace(/\s+/g, ' ')
    .replace(/[\r\n]+.*$/, '')
    .trim()
    .slice(0, 120);
}

/**
 * Extract Korean public-bid RFP metadata (사업명, 발주처, 사업비, 제안서 규격)
 * using fast local regex heuristics before optional AI refinement.
 */
export function extractRfpMetadata(text: string): ExtractedRfpMetadata {
  const result: ExtractedRfpMetadata = {};
  const src = String(text || '').replace(/\r\n/g, '\n');

  // 사업명 / 과업명 / 용역명
  const titleMatch = src.match(
    /(?:^|\n)\s*(?:\d+[.)]\s*|[○●■□▶▷\-•]\s*)?(?:사\s*업\s*명|과\s*업\s*명|용\s*역\s*명|공\s*사\s*명)\s*[:：\-]?\s*([^\n]{3,100})/
  );
  if (titleMatch) {
    result.title = cleanValue(titleMatch[1]);
  }

  // 발주처 / 발주기관 / 수요기관 / 시행기관
  const orgMatch = src.match(
    /(?:^|\n)\s*(?:\d+[.)]\s*|[○●■□▶▷\-•]\s*)?(?:발\s*주\s*처|발\s*주\s*기\s*관|수\s*요\s*기\s*관|주\s*관\s*기\s*관|시\s*행\s*기\s*관)\s*[:：\-]?\s*([^\n]{2,80})/
  );
  if (orgMatch) {
    result.clientOrg = cleanValue(orgMatch[1]);
  }

  // 사업비 / 추정금액 / 소요예산 / 기초금액 / 총사업비 / 예산액
  const budgetMatch = src.match(
    /(?:^|\n)\s*(?:\d+[.)]\s*|[○●■□▶▷\-•]\s*)?(?:총\s*사\s*업\s*비|사\s*업\s*비|소\s*요\s*예\s*산|사\s*업\s*예\s*산|추\s*정\s*가\s*격|기\s*초\s*금\s*액|배\s*정\s*예\s*산|예\s*산\s*액|금\s*액)\s*[:：\-]?\s*([^\n]{3,60})/
  );
  if (budgetMatch) {
    result.budget = cleanValue(budgetMatch[1]);
  } else {
    const inlineBudget = src.match(/금\s*[\d,]{4,}\s*원(?:\s*\([^)]*\))?|\d[\d.,]*\s*(?:억|천만)\s*원(?:\s*\([^)]*\))?/);
    if (inlineBudget) {
      result.budget = cleanValue(inlineBudget[0]);
    }
  }

  // 제안서 규격 / 판형 / 작성분량 / 쪽수 제한
  const specLineMatch = src.match(
    /(?:^|\n)\s*(?:\d+[.)]\s*|[○●■□▶▷\-•]\s*)?(?:제\s*안\s*서\s*규\s*격|작\s*성\s*규\s*격|제\s*출\s*규\s*격|규\s*격\s*및\s*분\s*량|제\s*안\s*서\s*분\s*량|분\s*량\s*제\s*한|쪽\s*수)\s*[:：\-]?\s*([^\n]{2,60})/
  );
  if (specLineMatch) {
    result.pageLimit = cleanValue(specLineMatch[1]);
  } else {
    const sizeMatch = src.match(/(A[34])\s*(가로|세로|횡|종)?[^\n]{0,20}?(\d{1,3}\s*(?:p|P|쪽|매|페이지)(?:\s*(?:이내|내외|이상|이하))?)?/);
    if (sizeMatch) {
      const dir =
        sizeMatch[2] === '횡'
          ? '가로'
          : sizeMatch[2] === '종'
            ? '세로'
            : sizeMatch[2] || '';
      result.pageLimit = [sizeMatch[1], dir, sizeMatch[3]]
        .filter(Boolean)
        .join(' ')
        .trim();
    }
  }

  return result;
}
