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
  return /A4/i.test(s) && /세로|portrait/i.test(s);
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
 * Strip raw RFP dump from final export chapters; organize into clean proposal chapters.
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
        title: '사업 분석 및 연출총괄표',
        subtitle: 'RFP 핵심 요구사항 · 페이지맵 · 공간별 연출총괄표',
        markdown: payload.step1,
      });
    }
    if (payload.step2 && payload.step2.trim()) {
      chapters.push({
        num: 'Ⅱ',
        title: '핵심 수주 전략 (Win Theme)',
        subtitle: '차별화 3축 전략 · 킬러 아이템 · 평가 대응 포인트',
        markdown: payload.step2,
      });
    }
    if (payload.step3 && payload.step3.trim()) {
      chapters.push({
        num: 'Ⅲ',
        title: '전시 서사 및 세부연출 원고',
        subtitle: '메인 슬로건 · 존별 헤드라인 · 4단 서사 · 체험 시나리오',
        markdown: payload.step3,
      });
    }
    if (payload.step4 && payload.step4.trim()) {
      chapters.push({
        num: 'Ⅳ',
        title: '세부연출 스토리보드 및 개념도 계획',
        subtitle: '페이지별 조판 구성 · 투시도/아이소메트릭 발주 기준 · QA 검증',
        markdown: payload.step4,
      });
    }
    return chapters;
  }

  return [
    {
      num: '01',
      title: payload.stageLabel || '제안서 내용',
      subtitle: `${payload.hallLabel || '전시제안서'} 검토본`,
      markdown: payload.content || '',
    },
  ];
}

function addStyledHeaderFooter(pptx, slide, { W, H, MARGIN, FONT, title, sectionTag, heading, pageNo }) {
  slide.background = { color: 'F8FAFC' };
  // Top brand strip
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.14, fill: { color: '0B1220' }, line: { color: '0B1220' } });
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 3.4, h: 0.14, fill: { color: 'F59E0B' }, line: { color: 'F59E0B' } });

  // Section badge
  slide.addText(sectionTag, {
    x: MARGIN,
    y: 0.28,
    w: W - MARGIN * 2 - 2.2,
    h: 0.26,
    fontFace: FONT,
    fontSize: 9.5,
    bold: true,
    color: 'D97706',
  });
  // Heading
  slide.addText(heading, {
    x: MARGIN,
    y: 0.52,
    w: W - MARGIN * 2 - 2.0,
    h: 0.52,
    fontFace: FONT,
    fontSize: W > 10 ? 22 : 16.5,
    bold: true,
    color: '0F172A',
  });
  // Right brand tag
  slide.addText('DIGILOGPLAN', {
    x: W - MARGIN - 1.8,
    y: 0.34,
    w: 1.8,
    h: 0.3,
    fontFace: FONT,
    fontSize: 8.5,
    bold: true,
    color: '94A3B8',
    align: 'right',
  });
  slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y: 1.12, w: W - MARGIN * 2, h: 0.02, fill: { color: 'CBD5E1' }, line: { color: 'CBD5E1' } });

  // Footer
  slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y: H - 0.58, w: W - MARGIN * 2, h: 0.012, fill: { color: 'E2E8F0' }, line: { color: 'E2E8F0' } });
  slide.addText(title || '공공입찰 전시제안서', {
    x: MARGIN,
    y: H - 0.5,
    w: W - MARGIN * 2 - 1.2,
    h: 0.3,
    fontFace: FONT,
    fontSize: 8.5,
    color: '64748B',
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

  pptx.author = '주식회사 디지로그플랜';
  pptx.title = `${payload.title || '전시제안서'} - ${payload.stageLabel || '최종 통합본'}`;

  let pageNo = 1;

  // 1. COVER SLIDE (with optional hero background image)
  const cover = pptx.addSlide();
  cover.background = { color: '0B1220' };
  if (loadedImages[0]) {
    cover.addImage({
      data: loadedImages[0].dataUrl,
      x: 0,
      y: 0,
      w: W,
      h: H,
      sizing: { type: 'cover', w: W, h: H },
    });
    cover.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: W,
      h: H,
      fill: { color: '0B1220', transparency: 28 },
      line: { color: '0B1220', transparency: 100 },
    });
  }
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.22, fill: { color: 'F59E0B' }, line: { color: 'F59E0B' } });
  cover.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN,
    y: portrait ? 2.1 : 2.15,
    w: 3.6,
    h: 0.46,
    fill: { color: 'F59E0B' },
    line: { color: 'F59E0B' },
  });
  cover.addText(`디지로그플랜  |  ${payload.stageLabel || '최종 통합본'}`, {
    x: MARGIN,
    y: portrait ? 2.12 : 2.17,
    w: 3.6,
    h: 0.42,
    fontFace: FONT,
    fontSize: 12,
    bold: true,
    color: '0B1220',
    align: 'center',
    valign: 'middle',
  });

  cover.addText(payload.title || '공공입찰 전시제안서', {
    x: MARGIN,
    y: portrait ? 3.0 : 3.0,
    w: W - MARGIN * 2,
    h: 2.1,
    fontFace: FONT,
    fontSize: portrait ? 28 : 42,
    bold: true,
    color: 'FFFFFF',
    valign: 'top',
  });

  // Meta cards row
  const metas = [
    { k: '발주처', v: payload.clientOrg || '-' },
    { k: '전시관 유형', v: payload.hallLabel || '-' },
    { k: '사업예산', v: payload.budget || '-' },
    { k: '판형 · 분량', v: payload.formatSpec || '-' },
  ];
  const cardGap = 0.25;
  const cardCols = portrait ? 2 : 4;
  const cardW = (W - MARGIN * 2 - cardGap * (cardCols - 1)) / cardCols;
  metas.forEach((m, idx) => {
    const r = Math.floor(idx / cardCols);
    const c = idx % cardCols;
    const x = MARGIN + c * (cardW + cardGap);
    const y = (portrait ? 6.0 : 7.6) + r * 1.25;
    cover.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: cardW,
      h: 1.0,
      fill: { color: '111827', transparency: 15 },
      line: { color: '334155', width: 1 },
    });
    cover.addText(m.k, { x: x + 0.18, y: y + 0.14, w: cardW - 0.36, h: 0.26, fontFace: FONT, fontSize: 10, bold: true, color: 'FBBF24' });
    cover.addText(m.v, { x: x + 0.18, y: y + 0.42, w: cardW - 0.36, h: 0.46, fontFace: FONT, fontSize: portrait ? 10 : 11.5, bold: true, color: 'FFFFFF', valign: 'middle' });
  });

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
      heading: '목차 · 제안서 전체 구성',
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
      const y = 1.65 + r * (ch + 0.35);
      tocSlide.addShape(pptx.ShapeType.roundRect, {
        x,
        y,
        w: cw,
        h: ch,
        fill: { color: 'FFFFFF' },
        line: { color: 'CBD5E1', width: 1 },
      });
      tocSlide.addShape(pptx.ShapeType.rect, { x, y, w: 0.16, h: ch, fill: { color: 'F59E0B' }, line: { color: 'F59E0B' } });
      tocSlide.addText(chap.num, { x: x + 0.4, y: y + 0.32, w: 1.2, h: 0.7, fontFace: FONT, fontSize: 32, bold: true, color: 'D97706' });
      tocSlide.addText(chap.title, { x: x + 0.4, y: y + 1.05, w: cw - 0.65, h: 0.55, fontFace: FONT, fontSize: portrait ? 16 : 20, bold: true, color: '0F172A' });
      tocSlide.addText(chap.subtitle, { x: x + 0.4, y: y + 1.62, w: cw - 0.65, h: 0.55, fontFace: FONT, fontSize: portrait ? 10 : 12, color: '475569' });
    });
  }

  // 3. VISUAL CONCEPT GALLERY (Isometric & Zone Perspective Spreads)
  if (loadedImages.length > 0) {
    loadedImages.forEach((img, idx) => {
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
      // Top translucent headline bar
      imgSlide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: W,
        h: 1.25,
        fill: { color: '0B1220', transparency: 25 },
        line: { color: '0B1220', transparency: 100 },
      });
      imgSlide.addText(`시각 시안 ${idx + 1} / ${loadedImages.length}`, {
        x: MARGIN,
        y: 0.22,
        w: 4.0,
        h: 0.26,
        fontFace: FONT,
        fontSize: 10,
        bold: true,
        color: 'FBBF24',
      });
      imgSlide.addText(img.name.replace(/^\d+_/, '').replace(/\.(png|jpg|jpeg|webp)$/i, '').replace(/_/g, ' '), {
        x: MARGIN,
        y: 0.48,
        w: W - MARGIN * 2,
        h: 0.58,
        fontFace: FONT,
        fontSize: portrait ? 18 : 24,
        bold: true,
        color: 'FFFFFF',
      });
      // Bottom page badge
      imgSlide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: H - 0.55,
        w: W,
        h: 0.55,
        fill: { color: '0B1220', transparency: 30 },
        line: { color: '0B1220', transparency: 100 },
      });
      imgSlide.addText(`${payload.title || '전시제안서'}  |  개념도 · 공간 투시도 시안`, {
        x: MARGIN,
        y: H - 0.43,
        w: W - MARGIN * 2 - 1.0,
        h: 0.3,
        fontFace: FONT,
        fontSize: 9,
        color: 'E2E8F0',
      });
      imgSlide.addText(String(pageNo), {
        x: W - MARGIN - 0.8,
        y: H - 0.43,
        w: 0.8,
        h: 0.3,
        fontFace: FONT,
        fontSize: 10,
        bold: true,
        color: 'FBBF24',
        align: 'right',
      });
    });
  }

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

    const sections = parseMarkdownSections(chap.markdown);
    for (const sec of sections) {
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
  }

  await pptx.writeFile({ fileName: outputPath });
  return { saved: true, filePath: outputPath };
}

function buildPdfHtml(payload) {
  const portrait = isA4Portrait(payload.formatSpec);
  const loadedImages = loadExistingImages(payload.images);
  const chapters = buildProposalChapters(payload);

  const tocHtml =
    chapters.length > 1
      ? `<div class="page toc-page">
          <div class="hdr"><span class="tag">CONTENTS</span><span class="brand">DIGILOGPLAN</span></div>
          <h1 class="page-title">목차 · 제안서 전체 구성</h1>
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

  const galleryHtml = loadedImages
    .map(
      (img, idx) => `<div class="page img-page">
        <img src="${img.dataUrl}" alt="${escapeHtml(img.name)}" />
        <div class="img-top">
          <div class="img-tag">시각 시안 ${idx + 1} / ${loadedImages.length}</div>
          <div class="img-title">${escapeHtml(img.name.replace(/^\d+_/, '').replace(/\.(png|jpg|jpeg|webp)$/i, '').replace(/_/g, ' '))}</div>
        </div>
        <div class="img-bot">${escapeHtml(payload.title || '전시제안서')} · 개념도 / 존별 투시도 시안</div>
      </div>`
    )
    .join('\n');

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

      const sections = parseMarkdownSections(chap.markdown);
      const body = sections
        .map((sec) => {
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
          return `<section class="card"><h2>${escapeHtml(sec.heading)}</h2>${inner}</section>`;
        })
        .join('\n');

      return `${divider}<div class="chapter-body">
        <div class="hdr"><span class="tag">${escapeHtml(chap.num)}. ${escapeHtml(chap.title)}</span><span class="brand">DIGILOGPLAN</span></div>
        ${body}
      </div>`;
    })
    .join('\n');

  const coverBg = loadedImages[0]
    ? `background-image: linear-gradient(135deg, rgba(11,18,32,0.88), rgba(11,18,32,0.68)), url('${loadedImages[0].dataUrl}'); background-size: cover; background-position: center;`
    : `background: linear-gradient(135deg, #0b1220 0%, #17233a 100%);`;

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(payload.title || '전시제안서')}</title>
<style>
  @page { size: ${portrait ? 'A4 portrait' : 'A3 landscape'}; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Malgun Gothic", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif;
    background: #f1f5f9;
    color: #0f172a;
    font-size: ${portrait ? '9.5pt' : '10.5pt'};
    line-height: 1.55;
  }
  .page {
    width: ${portrait ? '210mm' : '420mm'};
    height: ${portrait ? '297mm' : '297mm'};
    page-break-after: always;
    position: relative;
    overflow: hidden;
  }
  .cover {
    ${coverBg}
    color: #fff;
    border-top: 12px solid #f59e0b;
    padding: ${portrait ? '56px 40px' : '82px 76px'};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .cover-badge {
    display: inline-block;
    background: #f59e0b;
    color: #0b1220;
    font-weight: 800;
    font-size: 11pt;
    padding: 7px 16px;
    border-radius: 6px;
    margin-bottom: 24px;
  }
  .cover h1 {
    margin: 0;
    font-size: ${portrait ? '24pt' : '38pt'};
    line-height: 1.25;
    font-weight: 800;
    word-break: keep-all;
  }
  .meta-row {
    display: grid;
    grid-template-columns: repeat(${portrait ? 2 : 4}, 1fr);
    gap: 14px;
    margin-top: 32px;
  }
  .meta-card {
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid #334155;
    border-radius: 10px;
    padding: 14px 18px;
  }
  .meta-card .k { font-size: 9pt; color: #fbbf24; font-weight: 700; margin-bottom: 4px; }
  .meta-card .v { font-size: 11pt; color: #fff; font-weight: 700; word-break: keep-all; }
  .toc-page, .chapter-body {
    padding: ${portrait ? '14mm 12mm' : '14mm 18mm'};
    background: #f8fafc;
  }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 6px;
    margin-bottom: 14px;
  }
  .tag { font-size: 10pt; font-weight: 800; color: #d97706; }
  .brand { font-size: 9pt; font-weight: 700; color: #94a3b8; letter-spacing: 0.08em; }
  .page-title { font-size: ${portrait ? '18pt' : '24pt'}; margin: 0 0 20px; color: #0f172a; }
  .toc-grid {
    display: grid;
    grid-template-columns: repeat(${portrait ? 1 : 2}, 1fr);
    gap: 18px;
  }
  .toc-card {
    background: #fff;
    border: 1px solid #cbd5e1;
    border-left: 8px solid #f59e0b;
    border-radius: 10px;
    padding: 24px 28px;
  }
  .toc-num { font-size: 26pt; font-weight: 800; color: #d97706; }
  .toc-t { font-size: 16pt; font-weight: 800; color: #0f172a; margin-top: 6px; }
  .toc-s { font-size: 10.5pt; color: #475569; margin-top: 6px; }
  .img-page { background: #0b1220; }
  .img-page img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .img-top {
    position: absolute; top: 0; left: 0; right: 0;
    background: linear-gradient(180deg, rgba(11,18,32,0.88), rgba(11,18,32,0));
    padding: 24px 40px 48px;
    color: #fff;
  }
  .img-tag { font-size: 10pt; font-weight: 700; color: #fbbf24; }
  .img-title { font-size: 22pt; font-weight: 800; margin-top: 4px; }
  .img-bot {
    position: absolute; bottom: 0; left: 0; right: 0;
    background: rgba(11,18,32,0.72);
    color: #cbd5e1;
    padding: 10px 40px;
    font-size: 9pt;
  }
  .divider-page {
    background: #0f172a;
    color: #fff;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding-left: ${portrait ? '42px' : '90px'};
  }
  .div-bar { position: absolute; left: 0; top: 0; bottom: 0; width: 18px; background: #f59e0b; }
  .div-num { font-size: 56pt; font-weight: 800; color: #f59e0b; line-height: 1; }
  .div-title { font-size: ${portrait ? '24pt' : '36pt'}; font-weight: 800; margin-top: 14px; }
  .div-sub { font-size: 15pt; color: #94a3b8; margin-top: 10px; }
  .chapter-body { page-break-after: always; }
  .card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 14px 18px;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  h2 {
    margin: 0 0 8px 0;
    font-size: ${portrait ? '12.5pt' : '14pt'};
    color: #0f172a;
    border-left: 4px solid #f59e0b;
    padding-left: 9px;
  }
  p { margin: 4px 0; word-break: keep-all; }
  .bullet { margin: 3px 0 3px 8px; word-break: keep-all; }
  code { background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-family: Consolas, monospace; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: ${portrait ? '8pt' : '9pt'}; }
  th { background: #0f172a; color: #fff; padding: 6px 8px; border: 1px solid #cbd5e1; text-align: left; }
  td { padding: 5px 8px; border: 1px solid #cbd5e1; vertical-align: top; word-break: keep-all; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
</style>
</head>
<body>
  <div class="page cover">
    <div>
      <div class="cover-badge">디지로그플랜 · ${escapeHtml(payload.stageLabel || '최종 통합본')}</div>
      <h1>${escapeHtml(payload.title || '공공입찰 전시제안서')}</h1>
    </div>
    <div>
      <div class="meta-row">
        <div class="meta-card"><div class="k">발주처</div><div class="v">${escapeHtml(payload.clientOrg || '-')}</div></div>
        <div class="meta-card"><div class="k">전시관 유형</div><div class="v">${escapeHtml(payload.hallLabel || '-')}</div></div>
        <div class="meta-card"><div class="k">사업예산</div><div class="v">${escapeHtml(payload.budget || '-')}</div></div>
        <div class="meta-card"><div class="k">판형 · 분량</div><div class="v">${escapeHtml(payload.formatSpec || '-')}</div></div>
      </div>
    </div>
  </div>
  ${tocHtml}
  ${galleryHtml}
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
