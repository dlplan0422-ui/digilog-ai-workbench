const fs = require('node:fs');
const path = require('node:path');
const { BrowserWindow } = require('electron');
const PptxGenJS = require('pptxgenjs');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanInlineMd(str) {
  return String(str || '')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/^\s*>\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/(^|[^*])\*([^*\n]+)\*([^*]|$)/g, '$1$2$3')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/, '• ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatInlineHtml(str) {
  const normalized = String(str || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/^\s*>\s+/, '');
  return escapeHtml(normalized)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*([^*]|$)/g, '$1<em>$2</em>$3')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
}

function isSeparatorRow(line) {
  return /^\|?[\s:|-]+\|[\s:|-]*$/.test(line.trim()) && line.includes('-');
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseMarkdownSections(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let current = { heading: '핵심 내용', level: 2, blocks: [] };

  const pushCurrent = () => {
    if (current.blocks.length > 0) sections.push(current);
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed === '---' || trimmed === '***') {
      i += 1;
      continue;
    }
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      pushCurrent();
      current = {
        heading: cleanInlineMd(headingMatch[2]),
        level: headingMatch[1].length,
        blocks: [],
      };
      i += 1;
      continue;
    }
    if (trimmed.startsWith('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const header = splitTableRow(trimmed).map(cleanInlineMd);
      const rows = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine.startsWith('|')) break;
        rows.push(splitTableRow(rowLine).map(cleanInlineMd));
        i += 1;
      }
      current.blocks.push({ type: 'table', header, rows });
      continue;
    }
    if (/^[-*]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) {
      current.blocks.push({
        type: 'bullet',
        text: trimmed.replace(/^[-*]\s+/, ''),
      });
      i += 1;
      continue;
    }
    current.blocks.push({ type: 'paragraph', text: trimmed });
    i += 1;
  }

  pushCurrent();
  return sections;
}

function isA4Portrait(formatSpec) {
  const s = String(formatSpec || '');
  if (/A3/i.test(s)) return false;
  if (/A4/i.test(s) && /가로|횡|landscape/i.test(s)) return false;
  return /A4/i.test(s);
}

function stripInternalMemoLines(md) {
  const lines = String(md || '').split('\n');
  const blocked = /^\s*(?:[-*•]\s*)?(?:\*\*)?(?:3D\s*개념도\s*발주\s*지시|KEYMAP\s*위치|Pin\s*\d+|루페\s*[①②③④1-9]|설비\s*지시선|조명\/마감\s*톤\s*:|시점\s*:)/i;
  return lines.filter((ln) => !blocked.test(ln)).join('\n');
}

function cleanImageTitle(name) {
  return String(name || '')
    .replace(/^\d+_/, '')
    .replace(/\.(png|jpg|jpeg|webp|gif)$/i, '')
    .replace(/_/g, ' ')
    .trim();
}

function partitionAndMatchImages(loadedImages) {
  let isoImage = null;
  const zoneImages = [];
  for (const img of loadedImages || []) {
    const label = cleanImageTitle(img.name);
    if (!isoImage && /전체|아이소|isometric|완성예상도/i.test(label)) {
      isoImage = img;
    } else {
      zoneImages.push(img);
    }
  }
  return { isoImage, zoneImages };
}

function findMatchingImage(heading, pool, usedSet) {
  const h = String(heading || '').toLowerCase().replace(/\s+/g, '');
  let best = null;
  let bestScore = 0;

  for (const img of pool) {
    if (usedSet.has(img.path)) continue;
    const raw = cleanImageTitle(img.name)
      .replace(/투시도|개념도|시안|수정|아이소메트릭/g, '')
      .trim();
    const tokens = raw
      .split(/\s+/)
      .map((t) => t.toLowerCase())
      .filter((t) => t.length >= 2);

    let score = 0;
    for (const tok of tokens) {
      if (h.includes(tok)) score += tok.length >= 3 ? 3 : 2;
    }
    // Zone number matching: 존1 <-> Zone 1
    const zMatch = raw.match(/(?:존|zone)\s*(\d+)/i);
    if (zMatch) {
      const n = zMatch[1];
      if (new RegExp(`(?:zone|존)\\s*${n}(?!\\d)`, 'i').test(heading)) {
        score += 5;
      }
    }
    // Part number matching: 제1부 <-> 1부
    const pMatch = raw.match(/제?\s*(\d+)\s*부/);
    if (pMatch) {
      const n = pMatch[1];
      if (new RegExp(`제?\\s*${n}\\s*부`).test(heading)) {
        score += 4;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = img;
    }
  }

  if (best && bestScore >= 2) {
    usedSet.add(best.path);
    return best;
  }
  return null;
}

function loadExistingImages(images) {
  const out = [];
  for (const img of images || []) {
    try {
      if (!img || !img.path || !fs.existsSync(img.path)) continue;
      const ext = path.extname(img.path).toLowerCase();
      const mimeMap = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
      };
      const mime = mimeMap[ext] || 'image/png';
      const buf = fs.readFileSync(img.path);
      out.push({
        name: img.name || path.basename(img.path),
        path: img.path,
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      });
    } catch {
      // skip
    }
  }
  return out;
}

/**
 * Map internal stages to formal public-bidding proposal chapters (never exposing internal STEP labels).
 */
function buildProposalChapters(payload) {
  const hasStructured =
    (payload.step1 && payload.step1.trim()) ||
    (payload.step2 && payload.step2.trim()) ||
    (payload.step3 && payload.step3.trim()) ||
    (payload.step4 && payload.step4.trim());

  if (hasStructured && payload.stageLabel === '최종 통합본') {
    const chapters = [];
    if (payload.step1 && payload.step1.trim()) {
      chapters.push({
        num: 'Ⅰ',
        title: '제안개요 및 연출총괄표',
        subtitle: '사업의 이해 · 공간 분석 · 페이지맵 · 연출총괄표',
        markdown: stripInternalMemoLines(payload.step1),
      });
    }
    if (payload.step2 && payload.step2.trim()) {
      chapters.push({
        num: 'Ⅱ',
        title: '전시기본계획 및 특화전략',
        subtitle: '차별화 핵심전략 · 시그니처 제안 · 평가 대응 방향',
        markdown: stripInternalMemoLines(payload.step2),
      });
    }
    if (payload.step3 && payload.step3.trim()) {
      chapters.push({
        num: 'Ⅲ',
        title: '세부연출계획',
        subtitle: '전시주제 · 완성예상도 · Zone별 투시도 · 코너별 연출',
        markdown: stripInternalMemoLines(payload.step3),
        isDetailChapter: true,
      });
    }
    if (payload.step4 && payload.step4.trim()) {
      chapters.push({
        num: 'Ⅳ',
        title: '공간·운영·유지관리 계획',
        subtitle: '세부 공간 구성 · 추진일정 · 유지보수 · 배리어프리(BF)',
        markdown: stripInternalMemoLines(payload.step4),
      });
    }
    return chapters;
  }

  return [
    {
      num: '01',
      title: payload.stageLabel || '제안서 내용',
      subtitle: `${payload.hallLabel || '전시제안서'} 검토본`,
      markdown: stripInternalMemoLines(payload.content || ''),
      isDetailChapter: true,
    },
  ];
}

function addStyledHeaderFooter(pptx, slide, { W, H, MARGIN, FONT, title, sectionTag, heading, pageNo }) {
  slide.background = { color: 'F8FAFC' };
  // Top thin accent bar (blind-safe: no company name)
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.1, fill: { color: '0F172A' }, line: { color: '0F172A' } });
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 2.8, h: 0.1, fill: { color: 'B45309' }, line: { color: 'B45309' } });

  // Section badge
  slide.addText(sectionTag, {
    x: MARGIN,
    y: 0.24,
    w: W - MARGIN * 2 - 2.6,
    h: 0.24,
    fontFace: FONT,
    fontSize: 9.5,
    bold: true,
    color: 'B45309',
  });
  // Heading
  slide.addText(heading, {
    x: MARGIN,
    y: 0.48,
    w: W - MARGIN * 2 - 2.6,
    h: 0.48,
    fontFace: FONT,
    fontSize: W > 10 ? 20 : 15.5,
    bold: true,
    color: '0F172A',
  });
  // Right project title tag (blind-safe: no DIGILOGPLAN watermark)
  slide.addText(title || '', {
    x: W - MARGIN - 2.5,
    y: 0.3,
    w: 2.5,
    h: 0.36,
    fontFace: FONT,
    fontSize: 7.5,
    color: '94A3B8',
    align: 'right',
    valign: 'top',
  });
  slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y: 1.04, w: W - MARGIN * 2, h: 0.018, fill: { color: 'CBD5E1' }, line: { color: 'CBD5E1' } });

  // Footer (centered - pageNo - matching standard public-bid style)
  slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y: H - 0.56, w: W - MARGIN * 2, h: 0.01, fill: { color: 'E2E8F0' }, line: { color: 'E2E8F0' } });
  slide.addText(`- ${pageNo} -`, {
    x: 0,
    y: H - 0.48,
    w: W,
    h: 0.3,
    fontFace: FONT,
    fontSize: 8.5,
    color: '64748B',
    align: 'center',
  });
  slide.addText(String(pageNo), {
    x: W - MARGIN - 0.9,
    y: H - 0.5,
    w: 0.9,
    h: 0.3,
    fontFace: FONT,
    fontSize: 9.5,
    bold: true,
    color: '0F172A',
    align: 'right',
  });
}

async function generatePptxFile(outputPath, payload) {
  const portrait = isA4Portrait(payload.formatSpec);
  const pptx = new PptxGenJS();

  if (portrait) {
    pptx.defineLayout({ name: 'A4_PORTRAIT', width: 8.27, height: 11.69 });
    pptx.layout = 'A4_PORTRAIT';
  } else {
    pptx.defineLayout({ name: 'A3_LANDSCAPE', width: 16.54, height: 11.69 });
    pptx.layout = 'A3_LANDSCAPE';
  }

  const W = portrait ? 8.27 : 16.54;
  const H = 11.69;
  const MARGIN = portrait ? 0.55 : 0.72;
  const FONT = 'Malgun Gothic';
  const loadedImages = loadExistingImages(payload.images);
  const chapters = buildProposalChapters(payload);

  pptx.author = '';
  pptx.title = `${payload.title || '전시제안서'} - 정성평가 제안서`;

  let pageNo = 1;
  const { isoImage, zoneImages } = partitionAndMatchImages(loadedImages);
  const usedZoneImages = new Set();

  // 1. BLIND RFP-STYLE WHITE COVER SLIDE (matches all 6 reference proposals)
  const cover = pptx.addSlide();
  cover.background = { color: 'FFFFFF' };

  const boxCellW = portrait ? 0.55 : 0.72;
  const boxY = portrait ? 0.95 : 1.0;
  const boxStartX = W - MARGIN - boxCellW * 3 - 0.1;
  for (let i = 0; i < 3; i += 1) {
    cover.addShape(pptx.ShapeType.rect, {
      x: boxStartX + i * boxCellW,
      y: boxY,
      w: boxCellW,
      h: portrait ? 0.36 : 0.44,
      fill: { color: 'FFFFFF' },
      line: { color: '0F172A', width: 1 },
    });
  }

  const titleBoxW = portrait ? 6.2 : 8.8;
  const titleBoxH = portrait ? 2.15 : 2.35;
  const titleBoxX = (W - titleBoxW) / 2;
  const titleBoxY = portrait ? 3.55 : 3.45;
  cover.addShape(pptx.ShapeType.rect, {
    x: titleBoxX,
    y: titleBoxY,
    w: titleBoxW,
    h: titleBoxH,
    fill: { color: 'FFFFFF' },
    line: { color: '0F172A', width: 1.5 },
  });
  cover.addText('정 성 평 가  제 안 서', {
    x: titleBoxX + 0.3,
    y: titleBoxY + 0.38,
    w: titleBoxW - 0.6,
    h: 0.72,
    fontFace: FONT,
    fontSize: portrait ? 26 : 36,
    bold: true,
    color: '0F172A',
    align: 'center',
    valign: 'middle',
  });
  cover.addShape(pptx.ShapeType.rect, {
    x: titleBoxX + 0.9,
    y: titleBoxY + 1.18,
    w: titleBoxW - 1.8,
    h: 0.015,
    fill: { color: 'CBD5E1' },
    line: { color: 'CBD5E1' },
  });
  cover.addText(payload.title || '공공입찰 전시제안서', {
    x: titleBoxX + 0.35,
    y: titleBoxY + 1.3,
    w: titleBoxW - 0.7,
    h: 0.78,
    fontFace: FONT,
    fontSize: portrait ? 13 : 16.5,
    bold: true,
    color: '1E293B',
    align: 'center',
    valign: 'middle',
  });

  const year = new Date().getFullYear();
  cover.addShape(pptx.ShapeType.rect, {
    x: (W - 3.0) / 2,
    y: 6.55,
    w: 3.0,
    h: 0.46,
    fill: { color: 'FFFFFF' },
    line: { color: '334155', width: 1 },
  });
  cover.addText(`${year}년     월     일`, {
    x: (W - 3.0) / 2,
    y: 6.57,
    w: 3.0,
    h: 0.42,
    fontFace: FONT,
    fontSize: 11.5,
    color: '0F172A',
    align: 'center',
    valign: 'middle',
  });

  const rxW = 3.2;
  const rxX = (W - rxW) / 2;
  const rxY = portrait ? 8.35 : 8.2;
  cover.addShape(pptx.ShapeType.rect, { x: rxX, y: rxY, w: 1.1, h: 0.56, fill: { color: 'F8FAFC' }, line: { color: '0F172A', width: 1 } });
  cover.addShape(pptx.ShapeType.rect, { x: rxX + 1.1, y: rxY, w: 2.1, h: 0.56, fill: { color: 'FFFFFF' }, line: { color: '0F172A', width: 1 } });
  cover.addText('접수번호', { x: rxX, y: rxY, w: 1.1, h: 0.56, fontFace: FONT, fontSize: 10.5, bold: true, color: '0F172A', align: 'center', valign: 'middle' });

  // 2. CONTENTS SLIDE (for final combined)
  if (chapters.length > 1) {
    pageNo += 1;
    const tocSlide = pptx.addSlide();
    addStyledHeaderFooter(pptx, tocSlide, {
      W,
      H,
      MARGIN,
      FONT,
      title: payload.title,
      sectionTag: 'CONTENTS',
      heading: '목차 · 제안서 구성',
      pageNo,
    });
    const cols = portrait ? 1 : 2;
    const gap = 0.35;
    const cw = (W - MARGIN * 2 - gap * (cols - 1)) / cols;
    const ch = portrait ? 1.8 : 2.35;
    chapters.forEach((chap, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = MARGIN + c * (cw + gap);
      const y = 1.6 + r * (ch + 0.35);
      tocSlide.addShape(pptx.ShapeType.roundRect, {
        x,
        y,
        w: cw,
        h: ch,
        fill: { color: 'FFFFFF' },
        line: { color: 'CBD5E1', width: 1 },
      });
      tocSlide.addShape(pptx.ShapeType.rect, { x, y, w: 0.14, h: ch, fill: { color: 'B45309' }, line: { color: 'B45309' } });
      tocSlide.addText(chap.num, { x: x + 0.4, y: y + 0.3, w: 1.2, h: 0.65, fontFace: FONT, fontSize: 30, bold: true, color: 'B45309' });
      tocSlide.addText(chap.title, { x: x + 0.4, y: y + 1.0, w: cw - 0.65, h: 0.55, fontFace: FONT, fontSize: portrait ? 16 : 20, bold: true, color: '0F172A' });
      tocSlide.addText(chap.subtitle, { x: x + 0.4, y: y + 1.58, w: cw - 0.65, h: 0.55, fontFace: FONT, fontSize: portrait ? 10 : 12, color: '475569' });
    });
  }

  // Helper: place isometric & Zone perspectives cleanly inside Chapter III (not dumped before Chapter I)
  const addImageSpreadSlide = (img, tag, headingLabel) => {
    pageNo += 1;
    const imgSlide = pptx.addSlide();
    imgSlide.background = { color: '0B1220' };
    imgSlide.addImage({
      data: img.dataUrl,
      x: 0,
      y: 0,
      w: W,
      h: H,
      sizing: { type: 'contain', w: W, h: H },
    });
    imgSlide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: W,
      h: 1.15,
      fill: { color: '0B1220', transparency: 28 },
      line: { color: '0B1220', transparency: 100 },
    });
    imgSlide.addText(tag, {
      x: MARGIN,
      y: 0.22,
      w: 5.0,
      h: 0.24,
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: 'FBBF24',
    });
    imgSlide.addText(headingLabel, {
      x: MARGIN,
      y: 0.46,
      w: W - MARGIN * 2,
      h: 0.54,
      fontFace: FONT,
      fontSize: portrait ? 16 : 22,
      bold: true,
      color: 'FFFFFF',
    });
    imgSlide.addText(`- ${pageNo} -`, {
      x: 0,
      y: H - 0.4,
      w: W,
      h: 0.26,
      fontFace: FONT,
      fontSize: 8.5,
      color: 'CBD5E1',
      align: 'center',
    });
  };

  // 4. CHAPTER DIVIDERS & EDITORIAL CONTENT SPREADS
  for (const chap of chapters) {
    // Divider slide
    if (chapters.length > 1) {
      pageNo += 1;
      const div = pptx.addSlide();
      div.background = { color: '0F172A' };
      div.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.28, h: H, fill: { color: 'F59E0B' }, line: { color: 'F59E0B' } });
      div.addText(chap.num, { x: MARGIN + 0.3, y: 3.4, w: 3.0, h: 1.3, fontFace: FONT, fontSize: 64, bold: true, color: 'F59E0B' });
      div.addText(chap.title, { x: MARGIN + 0.3, y: 4.85, w: W - MARGIN * 2 - 0.5, h: 1.0, fontFace: FONT, fontSize: portrait ? 24 : 36, bold: true, color: 'FFFFFF' });
      div.addText(chap.subtitle, { x: MARGIN + 0.3, y: 5.95, w: W - MARGIN * 2 - 0.5, h: 0.6, fontFace: FONT, fontSize: portrait ? 13 : 17, color: '94A3B8' });
    }

    // Insert overall isometric spread right at the start of Chapter III (세부연출계획)
    if (chap.isDetailChapter && isoImage) {
      addImageSpreadSlide(isoImage, `${chap.num}. ${chap.title} · 완성예상도`, cleanImageTitle(isoImage.name));
    }

    const sections = parseMarkdownSections(chap.markdown);
    for (const sec of sections) {
      if (chap.isDetailChapter && zoneImages.length > 0) {
        const matched = findMatchingImage(sec.heading, zoneImages, usedZoneImages);
        if (matched) {
          addImageSpreadSlide(matched, `${chap.num}. ${chap.title}`, sec.heading);
        }
      }
      const textChunkSize = portrait ? 16 : 12;
      let textBuffer = [];
      let textCount = 0;

      const flushText = () => {
        if (textBuffer.length === 0) return;
        pageNo += 1;
        const slide = pptx.addSlide();
        addStyledHeaderFooter(pptx, slide, {
          W,
          H,
          MARGIN,
          FONT,
          title: payload.title,
          sectionTag: `${chap.num}. ${chap.title}`,
          heading: textCount > 0 ? `${sec.heading} (계속)` : sec.heading,
          pageNo,
        });

        // Clean card container
        slide.addShape(pptx.ShapeType.roundRect, {
          x: MARGIN,
          y: 1.4,
          w: W - MARGIN * 2,
          h: H - 2.25,
          fill: { color: 'FFFFFF' },
          line: { color: 'E2E8F0', width: 1 },
        });
        slide.addText(textBuffer.join('\n\n'), {
          x: MARGIN + 0.35,
          y: 1.68,
          w: W - MARGIN * 2 - 0.7,
          h: H - 2.8,
          fontFace: FONT,
          fontSize: portrait ? 10 : 12.5,
          color: '1E293B',
          valign: 'top',
          lineSpacingMultiple: 1.32,
        });
        textBuffer = [];
        textCount += 1;
      };

      for (const blk of sec.blocks) {
        if (blk.type === 'table') {
          flushText();
          const maxRows = portrait ? 10 : 9;
          for (let r = 0; r < Math.max(1, blk.rows.length); r += maxRows) {
            pageNo += 1;
            const slide = pptx.addSlide();
            addStyledHeaderFooter(pptx, slide, {
              W,
              H,
              MARGIN,
              FONT,
              title: payload.title,
              sectionTag: `${chap.num}. ${chap.title}`,
              heading: r === 0 ? sec.heading : `${sec.heading} (표 계속)`,
              pageNo,
            });
            const sliceRows = blk.rows.slice(r, r + maxRows);
            const colCount = Math.max(1, blk.header.length);
            const colW = (W - MARGIN * 2) / colCount;
            const tableData = [
              blk.header.map((h) => ({
                text: h,
                options: {
                  bold: true,
                  fill: { color: '0F172A' },
                  color: 'FFFFFF',
                  fontFace: FONT,
                  fontSize: portrait ? 8.5 : 10,
                  align: 'center',
                  valign: 'middle',
                },
              })),
              ...sliceRows.map((row, idx) =>
                Array.from({ length: colCount }, (_, cIdx) => ({
                  text: row[cIdx] || '',
                  options: {
                    fill: { color: idx % 2 === 0 ? 'FFFFFF' : 'F1F5F9' },
                    color: '1E293B',
                    fontFace: FONT,
                    fontSize: portrait ? 8 : 9.5,
                    valign: 'middle',
                  },
                }))
              ),
            ];
            slide.addTable(tableData, {
              x: MARGIN,
              y: 1.48,
              w: W - MARGIN * 2,
              colW: Array(colCount).fill(colW),
              border: { type: 'solid', color: 'CBD5E1', pt: 0.5 },
              rowH: portrait ? 0.54 : 0.68,
            });
          }
        } else {
          textBuffer.push(
            blk.type === 'bullet' ? `• ${cleanInlineMd(blk.text)}` : cleanInlineMd(blk.text)
          );
          if (textBuffer.length >= textChunkSize) flushText();
        }
      }
      flushText();
    }

    // Place any remaining unmatched Zone images cleanly at the end of Chapter III
    if (chap.isDetailChapter && zoneImages.length > 0) {
      for (const img of zoneImages) {
        if (!usedZoneImages.has(img.path)) {
          addImageSpreadSlide(img, `${chap.num}. ${chap.title} · 공간 투시도`, cleanImageTitle(img.name));
        }
      }
    }
  }

  await pptx.writeFile({ fileName: outputPath });
  return { saved: true, filePath: outputPath };
}

function buildPdfHtml(payload) {
  const portrait = isA4Portrait(payload.formatSpec);
  const loadedImages = loadExistingImages(payload.images);
  const chapters = buildProposalChapters(payload);
  const { isoImage, zoneImages } = partitionAndMatchImages(loadedImages);
  const usedZoneImages = new Set();
  const year = new Date().getFullYear();

  const tocHtml =
    chapters.length > 1
      ? `<div class="page toc-page">
          <div class="hdr"><span class="tag">CONTENTS</span><span class="brand">${escapeHtml(payload.title || '')}</span></div>
          <h1 class="page-title">목차 · 제안서 구성</h1>
          <div class="toc-grid">
            ${chapters
              .map(
                (c) => `<div class="toc-card">
                  <div class="toc-num">${escapeHtml(c.num)}</div>
                  <div class="toc-t">${escapeHtml(c.title)}</div>
                  <div class="toc-s">${escapeHtml(c.subtitle)}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : '';

  const renderImgPage = (img, tag, headingLabel) => `<div class="page img-page">
    <img src="${img.dataUrl}" alt="${escapeHtml(img.name)}" />
    <div class="img-top">
      <div class="img-tag">${escapeHtml(tag)}</div>
      <div class="img-title">${escapeHtml(headingLabel)}</div>
    </div>
  </div>`;

  const chaptersHtml = chapters
    .map((chap) => {
      const divider =
        chapters.length > 1
          ? `<div class="page divider-page">
              <div class="div-bar"></div>
              <div class="div-num">${escapeHtml(chap.num)}</div>
              <div class="div-title">${escapeHtml(chap.title)}</div>
              <div class="div-sub">${escapeHtml(chap.subtitle)}</div>
            </div>`
          : '';

      const isoSpread =
        chap.isDetailChapter && isoImage
          ? renderImgPage(isoImage, `${chap.num}. ${chap.title} · 완성예상도`, cleanImageTitle(isoImage.name))
          : '';

      const sections = parseMarkdownSections(chap.markdown);
      const body = sections
        .map((sec) => {
          const matchedImg =
            chap.isDetailChapter && zoneImages.length > 0
              ? findMatchingImage(sec.heading, zoneImages, usedZoneImages)
              : null;

          const inner = sec.blocks
            .map((blk) => {
              if (blk.type === 'table') {
                const thead = blk.header.map((h) => `<th>${formatInlineHtml(h)}</th>`).join('');
                const tbody = blk.rows
                  .map((r) => `<tr>${r.map((c) => `<td>${formatInlineHtml(c)}</td>`).join('')}</tr>`)
                  .join('');
                return `<table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`;
              }
              if (blk.type === 'bullet') {
                return `<div class="bullet">• ${formatInlineHtml(blk.text)}</div>`;
              }
              return `<p>${formatInlineHtml(blk.text)}</p>`;
            })
            .join('\n');

          const inlineFigure = matchedImg
            ? `<div class="inline-fig"><img src="${matchedImg.dataUrl}" alt="${escapeHtml(matchedImg.name)}" /><div class="inline-cap">${escapeHtml(cleanImageTitle(matchedImg.name))}</div></div>`
            : '';

          return `<section class="card"><h2>${escapeHtml(sec.heading)}</h2>${inlineFigure}${inner}</section>`;
        })
        .join('\n');

      const extraSpreads =
        chap.isDetailChapter && zoneImages.length > 0
          ? zoneImages
              .filter((img) => !usedZoneImages.has(img.path))
              .map((img) => renderImgPage(img, `${chap.num}. ${chap.title} · 공간 투시도`, cleanImageTitle(img.name)))
              .join('\n')
          : '';

      return `${divider}${isoSpread}<div class="chapter-body">
        <div class="hdr"><span class="tag">${escapeHtml(chap.num)}. ${escapeHtml(chap.title)}</span><span class="brand">${escapeHtml(payload.title || '')}</span></div>
        ${body}
      </div>${extraSpreads}`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(payload.title || '정성평가 제안서')}</title>
<style>
  @page { size: ${portrait ? 'A4 portrait' : 'A3 landscape'}; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Malgun Gothic", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif;
    background: #f8fafc;
    color: #0f172a;
    font-size: ${portrait ? '9pt' : '10pt'};
    line-height: 1.52;
  }
  .page {
    width: ${portrait ? '210mm' : '420mm'};
    height: ${portrait ? '297mm' : '297mm'};
    page-break-after: always;
    position: relative;
    overflow: hidden;
  }
  /* Pure white RFP-standard blind cover */
  .cover {
    background: #ffffff;
    color: #0f172a;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: ${portrait ? '26mm 20mm' : '24mm 36mm'};
    position: relative;
  }
  .cover-idbox {
    position: absolute;
    top: ${portrait ? '22mm' : '22mm'};
    right: ${portrait ? '18mm' : '24mm'};
    display: flex;
  }
  .cover-idbox span {
    width: ${portrait ? '12mm' : '16mm'};
    height: ${portrait ? '9mm' : '11mm'};
    border: 1px solid #0f172a;
    margin-left: -1px;
    display: block;
  }
  .cover-titlebox {
    width: ${portrait ? '160mm' : '230mm'};
    border: 1.6px solid #0f172a;
    padding: ${portrait ? '16mm 12mm' : '18mm 20mm'};
    text-align: center;
  }
  .cover-kind {
    font-size: ${portrait ? '25pt' : '36pt'};
    font-weight: 800;
    letter-spacing: 0.22em;
    color: #0f172a;
    margin-bottom: 10mm;
  }
  .cover-project {
    font-size: ${portrait ? '12.5pt' : '16pt'};
    font-weight: 700;
    color: #1e293b;
    padding-top: 6mm;
    border-top: 1px solid #cbd5e1;
    word-break: keep-all;
    line-height: 1.45;
  }
  .cover-date {
    margin-top: 22mm;
    border: 1px solid #334155;
    padding: 3.5mm 18mm;
    font-size: 11.5pt;
    letter-spacing: 0.12em;
  }
  .cover-rx {
    margin-top: 28mm;
    display: flex;
    border: 1px solid #0f172a;
  }
  .cover-rx .rk {
    background: #f8fafc;
    border-right: 1px solid #0f172a;
    padding: 3.5mm 10mm;
    font-weight: 700;
    font-size: 10.5pt;
  }
  .cover-rx .rv { width: 48mm; }
  .toc-page, .chapter-body {
    padding: ${portrait ? '13mm 12mm' : '13mm 17mm'};
    background: #f8fafc;
  }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 5px;
    margin-bottom: 12px;
    gap: 12px;
  }
  .tag { font-size: 9.5pt; font-weight: 800; color: #b45309; white-space: nowrap; }
  .brand { font-size: 8pt; font-weight: 600; color: #64748b; text-align: right; word-break: keep-all; }
  .page-title { font-size: ${portrait ? '17pt' : '22pt'}; margin: 0 0 18px; color: #0f172a; }
  .toc-grid {
    display: grid;
    grid-template-columns: repeat(${portrait ? 1 : 2}, 1fr);
    gap: 16px;
  }
  .toc-card {
    background: #fff;
    border: 1px solid #cbd5e1;
    border-left: 7px solid #b45309;
    border-radius: 8px;
    padding: 20px 24px;
  }
  .toc-num { font-size: 24pt; font-weight: 800; color: #b45309; }
  .toc-t { font-size: 15pt; font-weight: 800; color: #0f172a; margin-top: 4px; }
  .toc-s { font-size: 10pt; color: #475569; margin-top: 5px; }
  .img-page { background: #0b1220; }
  .img-page img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .img-top {
    position: absolute; top: 0; left: 0; right: 0;
    background: linear-gradient(180deg, rgba(11,18,32,0.88), rgba(11,18,32,0));
    padding: 20px 36px 42px;
    color: #fff;
  }
  .img-tag { font-size: 9.5pt; font-weight: 700; color: #fbbf24; }
  .img-title { font-size: ${portrait ? '16pt' : '21pt'}; font-weight: 800; margin-top: 3px; }
  .divider-page {
    background: #0f172a;
    color: #fff;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding-left: ${portrait ? '36px' : '84px'};
  }
  .div-bar { position: absolute; left: 0; top: 0; bottom: 0; width: 16px; background: #b45309; }
  .div-num { font-size: 52pt; font-weight: 800; color: #fbbf24; line-height: 1; }
  .div-title { font-size: ${portrait ? '22pt' : '34pt'}; font-weight: 800; margin-top: 12px; }
  .div-sub { font-size: 14pt; color: #94a3b8; margin-top: 8px; }
  .chapter-body { page-break-after: always; }
  .card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 13px 16px;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  .inline-fig {
    margin: 8px 0 12px;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #cbd5e1;
    background: #0f172a;
  }
  .inline-fig img {
    width: 100%;
    max-height: ${portrait ? '110mm' : '128mm'};
    object-fit: cover;
    display: block;
  }
  .inline-cap {
    padding: 5px 10px;
    font-size: 8.5pt;
    color: #e2e8f0;
    background: #0f172a;
    font-weight: 600;
  }
  h2 {
    margin: 0 0 8px 0;
    font-size: ${portrait ? '12pt' : '13.5pt'};
    color: #0f172a;
    border-left: 4px solid #b45309;
    padding-left: 9px;
  }
  p { margin: 4px 0; word-break: keep-all; }
  .bullet { margin: 3px 0 3px 8px; word-break: keep-all; }
  code { background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-family: Consolas, monospace; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: ${portrait ? '7.5pt' : '8.5pt'}; }
  th { background: #0f172a; color: #fff; padding: 6px 7px; border: 1px solid #cbd5e1; text-align: left; }
  td { padding: 5px 7px; border: 1px solid #cbd5e1; vertical-align: top; word-break: keep-all; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
</style>
</head>
<body>
  <div class="page cover">
    <div class="cover-idbox"><span></span><span></span><span></span></div>
    <div class="cover-titlebox">
      <div class="cover-kind">정성평가 제안서</div>
      <div class="cover-project">${escapeHtml(payload.title || '공공입찰 전시제안서')}</div>
    </div>
    <div class="cover-date">${year}년 &nbsp;&nbsp; 월 &nbsp;&nbsp; 일</div>
    <div class="cover-rx"><div class="rk">접수번호</div><div class="rv"></div></div>
  </div>
  ${tocHtml}
  ${chaptersHtml}
</body>
</html>`;
}

async function generatePdfFile(outputPath, payload) {
  const portrait = isA4Portrait(payload.formatSpec);
  const html = buildPdfHtml(payload);
  const tmpHtml = path.join(path.dirname(outputPath), `.digilog_tmp_${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf-8');

  const win = new BrowserWindow({
    show: false,
    width: portrait ? 900 : 1400,
    height: 1000,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });

  try {
    await win.loadFile(tmpHtml);
    const pdfData = await win.webContents.printToPDF({
      printBackground: true,
      landscape: !portrait,
      pageSize: portrait ? 'A4' : 'A3',
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    fs.writeFileSync(outputPath, pdfData);
    return { saved: true, filePath: outputPath };
  } finally {
    win.destroy();
    try {
      if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
    } catch {
      // ignore
    }
  }
}

module.exports = {
  generatePptxFile,
  generatePdfFile,
};
