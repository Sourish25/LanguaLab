import { formatDurationLabel } from './time';
import type { UnifiedSkillCardReport } from './levels';
import type { StudentTeacherMessage, TestAttempt } from '../types/domain';

export interface StudentExcelExportRow {
  studentId: string;
  displayName: string;
  attempts: TestAttempt[];
  totalQuestions: number;
  totalCorrect: number;
  accuracyPercent: number | null;
  totalDurationMs: number;
  avgQuestionMs: number | null;
  unresolvedMistakes: number;
  clearedMistakes: number;
  integrityBlockedCount: number;
  focusLossCount: number;
  flaggedExpressiveCount: number;
  skillLevels: UnifiedSkillCardReport[];
  messages: StudentTeacherMessage[];
}

export function formatStudentPerformanceSummaryText(student: StudentExcelExportRow): string {
  const overallCompletion =
    student.skillLevels.length > 0
      ? Math.round(
          student.skillLevels.reduce((sum, s) => sum + s.completionPercent, 0) /
            student.skillLevels.length,
        )
      : 0;
  const finalResult =
    student.accuracyPercent !== null
      ? `${student.accuracyPercent}% (${student.totalCorrect}/${student.totalQuestions})`
      : 'No assessments submitted yet';
  const skillLines = student.skillLevels.map(
    (sk) =>
      `${sk.label}: Level ${sk.level}/${sk.maxLevel} (${sk.tierName}, ${sk.levelCompletionPercent}% of Level ${sk.level}) | ${sk.completionPercent}% overall | ${sk.statusNote}`,
  );
  return [
    `Performance Report for ${student.displayName} (${student.studentId})`,
    `Final Result: ${finalResult} | Overall Completion: ${overallCompletion}% | Pending Mistakes: ${student.unresolvedMistakes}`,
    ...skillLines,
  ].join('\n');
}

// --- Zero-dependency OOXML (.xlsx) Generator ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const utf8Encoder = new TextEncoder();

interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

function createStoredZip(entries: ZipEntryInput[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Encoder.encode(entry.path);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (STORE)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory file header signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetter(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let res = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    res = String.fromCharCode(65 + rem) + res;
    n = Math.floor((n - 1) / 26);
  }
  return res;
}

type CellValue = string | number | null | undefined;

function buildWorksheetXml(rows: CellValue[][], colWidths?: number[]): string {
  const colsXml =
    colWidths && colWidths.length > 0
      ? `<cols>${colWidths
          .map(
            (w, idx) =>
              `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`,
          )
          .join('')}</cols>`
      : '';

  const rowsXml = rows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const styleAttr = rowIdx === 0 ? ' s="1"' : '';
      const cellsXml = row
        .map((val, colIdx) => {
          const ref = `${columnLetter(colIdx)}${rNum}`;
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}" t="n"${styleAttr}><v>${val}</v></c>`;
          }
          const strVal = val === null || val === undefined ? '' : String(val);
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(strVal)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    colsXml +
    `<sheetData>${rowsXml}</sheetData>` +
    `</worksheet>`;
}

export function buildStudentPerformanceWorkbook(
  students: readonly StudentExcelExportRow[],
): Uint8Array {
  const summaryRows: CellValue[][] = [
    [
      'Student ID',
      'Student Name',
      'Final Result',
      'Final Accuracy %',
      'Overall Skill Completion %',
      'Assessments Taken',
      'Correct Answers',
      'Total Questions',
      'Pending Mistakes',
      'Cleared Mistakes',
      'Total Time Spent',
      'Grammar Card',
      'Vocabulary Card',
      'Listening Card',
      'Reading Card',
      'Writing Card',
      'Speaking Card',
      'Remarks & Warnings Count',
    ],
  ];

  const skillCardRows: CellValue[][] = [
    [
      'Student ID',
      'Student Name',
      'Skill',
      'Format',
      'Level (out of 3)',
      'Tier',
      'Level Completion %',
      'Overall Completion %',
      'Completed / Total',
      'Key Metrics',
      'Pending Mistakes',
      'Status Note',
    ],
  ];

  const attemptRows: CellValue[][] = [
    [
      'Student ID',
      'Student Name',
      'Assignment Title',
      'Submitted At',
      'Correct',
      'Total Questions',
      'Score %',
      'Time Spent',
      'Integrity Flags',
    ],
  ];

  const skillOrder = ['grammar', 'vocabulary', 'listening', 'reading', 'writing', 'speaking'] as const;

  for (const stu of students) {
    const overallCompletion =
      stu.skillLevels.length > 0
        ? Math.round(
            stu.skillLevels.reduce((sum, sk) => sum + sk.completionPercent, 0) /
              stu.skillLevels.length,
          )
        : 0;
    const finalResultLabel =
      stu.accuracyPercent !== null
        ? `${stu.accuracyPercent}% (${stu.totalCorrect}/${stu.totalQuestions})`
        : 'No assessments yet';

    const cardSummaryBySkill = new Map<string, string>();
    for (const sk of stu.skillLevels) {
      const cardText = `Level ${sk.level}/${sk.maxLevel} (${sk.tierName}) · ${sk.levelCompletionPercent}% of Level ${sk.level} (${sk.completionPercent}% overall) · ${sk.statusNote}`;
      cardSummaryBySkill.set(sk.skill, cardText);

      skillCardRows.push([
        stu.studentId,
        stu.displayName,
        sk.label,
        sk.formatLabel,
        `${sk.level}/${sk.maxLevel}`,
        sk.tierName,
        sk.levelCompletionPercent,
        sk.completionPercent,
        `${sk.completedCount}/${sk.totalCount}`,
        sk.metrics.join(' | '),
        sk.unresolvedMistakes,
        sk.statusNote,
      ]);
    }

    summaryRows.push([
      stu.studentId,
      stu.displayName,
      finalResultLabel,
      stu.accuracyPercent ?? 'N/A',
      overallCompletion,
      stu.attempts.length,
      stu.totalCorrect,
      stu.totalQuestions,
      stu.unresolvedMistakes,
      stu.clearedMistakes,
      stu.attempts.length > 0 ? formatDurationLabel(stu.totalDurationMs) : '0s',
      ...skillOrder.map((k) => cardSummaryBySkill.get(k) ?? 'Not started'),
      stu.messages.length,
    ]);

    for (const att of stu.attempts) {
      const pct = Math.round((att.correctCount / Math.max(1, att.totalQuestions)) * 100);
      attemptRows.push([
        stu.studentId,
        stu.displayName,
        att.assignmentTitle,
        new Date(att.completedAt).toLocaleString(),
        att.correctCount,
        att.totalQuestions,
        pct,
        formatDurationLabel(att.totalDurationMs),
        (att.integrityFlags ?? []).join('; ') || 'None',
      ]);
    }
  }

  const sheet1Xml = buildWorksheetXml(
    summaryRows,
    [18, 22, 20, 16, 22, 16, 14, 14, 16, 16, 16, 42, 42, 42, 42, 42, 42, 20],
  );
  const sheet2Xml = buildWorksheetXml(
    skillCardRows,
    [18, 22, 16, 20, 14, 16, 18, 18, 18, 32, 16, 44],
  );
  const sheet3Xml = buildWorksheetXml(
    attemptRows,
    [18, 22, 34, 24, 12, 16, 12, 14, 30],
  );

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>` +
    `<sheet name="Final Results &amp; Summary" sheetId="1" r:id="rId1"/>` +
    `<sheet name="6-Skill Performance Cards" sheetId="2" r:id="rId2"/>` +
    `<sheet name="Assessment Attempts" sheetId="3" r:id="rId3"/>` +
    `</sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>` +
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>` +
    `<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2">` +
    `<font><sz val="11"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FF111111"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFB8F25A"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  return createStoredZip([
    { path: '[Content_Types].xml', data: utf8Encoder.encode(contentTypesXml) },
    { path: '_rels/.rels', data: utf8Encoder.encode(rootRelsXml) },
    { path: 'xl/workbook.xml', data: utf8Encoder.encode(workbookXml) },
    { path: 'xl/_rels/workbook.xml.rels', data: utf8Encoder.encode(workbookRelsXml) },
    { path: 'xl/styles.xml', data: utf8Encoder.encode(stylesXml) },
    { path: 'xl/worksheets/sheet1.xml', data: utf8Encoder.encode(sheet1Xml) },
    { path: 'xl/worksheets/sheet2.xml', data: utf8Encoder.encode(sheet2Xml) },
    { path: 'xl/worksheets/sheet3.xml', data: utf8Encoder.encode(sheet3Xml) },
  ]);
}

export function downloadExcelWorkbook(filename: string, workbookBytes: Uint8Array): void {
  const safeBytes = new Uint8Array(workbookBytes);
  const blob = new Blob([safeBytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }, 1000);
}
