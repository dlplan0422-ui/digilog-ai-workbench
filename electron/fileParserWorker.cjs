const path = require('node:path');
const fs = require('node:fs');

async function parseFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const fileName = path.basename(filePath);
  const stat = fs.statSync(filePath);
  const sizeMb = stat.size / (1024 * 1024);

  if (ext === '.txt' || ext === '.md' || ext === '.csv' || ext === '.json') {
    const text = fs.readFileSync(filePath, 'utf-8').slice(0, 30000);
    return { fileName, text: text.trim() };
  }

  if (ext === '.pdf') {
    if (sizeMb > 45) {
      return {
        fileName,
        text: `[대용량 PDF: ${fileName} (${sizeMb.toFixed(1)}MB)] 용량이 커서 자동 텍스트 추출을 건너뛰었습니다. 우측 Gemini/ChatGPT/Claude 창에 이 PDF 파일을 직접 첨부해 분석해 주세요.`,
      };
    }
    // Load internal lib directly to avoid pdf-parse index.js test-file bug
    const pdfParse = require('pdf-parse/lib/pdf-parse.js');
    const buf = fs.readFileSync(filePath);
    const data = await pdfParse(buf, { max: 60 });
    const cleaned = (data.text || '').replace(/\n{3,}/g, '\n\n').trim();
    if (!cleaned) {
      return {
        fileName,
        text: `[이미지/스캔 PDF: ${fileName}] 추출 가능한 텍스트가 없는 스캔본 PDF입니다. 우측 Gemini/ChatGPT/Claude 창에 직접 첨부해 주세요.`,
      };
    }
    return { fileName, text: cleaned.slice(0, 30000) };
  }

  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ path: filePath });
    return { fileName, text: (result.value || '').trim().slice(0, 30000) };
  }

  if (ext === '.hwpx') {
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(filePath);
    const entries = zip
      .getEntries()
      .filter((e) => /^Contents\/section\d+\.xml$/i.test(e.entryName))
      .sort((a, b) => a.entryName.localeCompare(b.entryName));
    const chunks = entries.map((e) => {
      const xml = e.getData().toString('utf-8');
      return xml
        .replace(/<\/hp:p>/g, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n+/g, '\n')
        .trim();
    });
    return { fileName, text: chunks.join('\n\n').trim().slice(0, 30000) };
  }

  return {
    fileName,
    text: `[참고 첨부파일: ${fileName}] (이 형식은 자동 텍스트 추출을 지원하지 않습니다. 우측 AI 탭에 파일을 직접 첨부해 주세요.)`,
  };
}

async function handleFileMessage(msg, reply) {
  const filePath = msg && msg.filePath;
  try {
    const result = await parseFile(filePath);
    reply({ ok: true, result });
  } catch (err) {
    reply({
      ok: false,
      fileName: path.basename(filePath || 'unknown'),
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    process.exit(0);
  }
}

if (process.parentPort) {
  process.parentPort.on('message', (event) => {
    handleFileMessage(event.data, (payload) =>
      process.parentPort.postMessage(payload)
    );
  });
} else {
  process.on('message', (msg) => {
    handleFileMessage(msg, (payload) => {
      if (process.send) process.send(payload);
    });
  });
}
