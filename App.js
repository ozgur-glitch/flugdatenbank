import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  ScrollView,
  Switch,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  LayoutAnimation,
  UIManager,
  Image,
  ImageBackground,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const STORAGE_KEYS = {
  FLIGHTS: '@flugdatenbank_v14_flights',
  THEME: '@flugdatenbank_v14_theme',
};

const EXCEL_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const JSON_MIME_TYPE = 'application/json';

const AIRLINE_LOGOS = {
  // logo_4y.png -> 4Y (Dateiname beginnt mit Buchstaben wegen Android-Ressourcenregel)
  '4y': require('./logo_4y.png'),
  eurowings: require('./logo_4y.png'),
  'eurowings discover': require('./logo_4y.png'),
  discover: require('./logo_4y.png'),
  'discover airlines': require('./logo_4y.png'),

  // dhl.png -> QY
  qy: require('./dhl.png'),
  dhl: require('./dhl.png'),
  'dhl aviation': require('./dhl.png'),
  'european air transport': require('./dhl.png'),

  // et.png -> ET
  et: require('./et.png'),
  ethiopian: require('./et.png'),
  'ethiopian airlines': require('./et.png'),

  // ah.png -> AH
  ah: require('./ah.png'),
  'air algerie': require('./ah.png'),
  'air algérie': require('./ah.png'),

  // ac.png -> AC
  ac: require('./ac.png'),
  'air canada': require('./ac.png'),

  // uc.png -> UC
  uc: require('./uc.png'),
  'latam cargo chile': require('./uc.png'),
  'lan cargo': require('./uc.png'),

  // la.png -> LA
  la: require('./la.png'),
  latam: require('./la.png'),
  'latam airlines': require('./la.png'),
  'latam cargo': require('./la.png'),

  // lh.png -> LH
  lh: require('./lh.png'),
  lufthansa: require('./lh.png'),
  'deutsche lufthansa': require('./lh.png'),
  'lufthansa cargo': require('./lh.png'),

  // sq.png -> SQ
  sq: require('./sq.png'),
  'singapore airlines': require('./sq.png'),
  singapore: require('./sq.png'),
  'singapore airlines cargo': require('./sq.png'),

  // kn.png -> K+N
  'k+n': require('./kn.png'),
  kn: require('./kn.png'),
  kuehne: require('./kn.png'),
  kühne: require('./kn.png'),
  'kuehne+nagel': require('./kn.png'),
  'kühne+nagel': require('./kn.png'),
  'kuehne + nagel': require('./kn.png'),
  'kühne + nagel': require('./kn.png'),
};

function getAirlineLogoSource(airlineName, flightNumber) {
  const airlineLower = (airlineName || '').trim().toLowerCase();
  if (airlineLower && AIRLINE_LOGOS[airlineLower]) {
    return AIRLINE_LOGOS[airlineLower];
  }

  const flightLower = (flightNumber || '').trim().toLowerCase();
  if (flightLower === 'k+n' || flightLower.startsWith('k+n')) {
    return AIRLINE_LOGOS['k+n'];
  }

  const flightPrefixMatch = flightLower.match(/^([a-z0-9]{2})/);
  if (flightPrefixMatch && AIRLINE_LOGOS[flightPrefixMatch[1]]) {
    return AIRLINE_LOGOS[flightPrefixMatch[1]];
  }

  const combined = `${airlineName || ''} ${flightNumber || ''}`
    .trim()
    .toLowerCase();
  if (!combined) return null;

  const matchedKey = Object.keys(AIRLINE_LOGOS).find((key) => {
    if (key.length <= 3) {
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const tokenRegex = new RegExp(
        `(^|[^a-z0-9+])${escapedKey}([^a-z0-9+]|$)`,
        'i'
      );
      return tokenRegex.test(combined);
    }
    return combined.includes(key);
  });

  return matchedKey ? AIRLINE_LOGOS[matchedKey] : null;
}

const THEMES = {
  light: {
    mode: 'light',
    bg: '#F1F5F9',
    card: '#FFFFFF',
    headerBg: '#0B1F3A',
    headerText: '#FFFFFF',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#94A3B8',
    primary: '#0284C7',
    primarySoft: '#E0F2FE',
    accent: '#0F766E',
    accentSoft: '#CCFBF1',
    warnBg: '#FEF3C7',
    warnBorder: '#F59E0B',
    warnText: '#92400E',
    border: '#CBD5E1',
    danger: '#DC2626',
    inputBg: '#F8FAFC',
  },
  dark: {
    mode: 'dark',
    bg: '#080D16',
    card: '#111A2E',
    headerBg: '#05080F',
    headerText: '#F8FAFC',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#64748B',
    primary: '#38BDF8',
    primarySoft: '#0C4A6E',
    accent: '#2DD4BF',
    accentSoft: '#134E4A',
    warnBg: '#3B2808',
    warnBorder: '#F59E0B',
    warnText: '#FDE68A',
    border: '#1E293B',
    danger: '#F87171',
    inputBg: '#0B1220',
  },
};

function sanitizeDateDigits(raw) {
  return (raw || '').replace(/\D/g, '').slice(0, 8);
}

function sanitizeTimeDigits(raw) {
  return (raw || '').replace(/\D/g, '').slice(0, 4);
}

function formatDateField(digits) {
  const clean = sanitizeDateDigits(digits);
  if (!clean) return '';
  if (clean.length <= 2) return clean;
  if (clean.length <= 4) return `${clean.slice(0, 2)}.${clean.slice(2, 4)}`;
  return `${clean.slice(0, 2)}.${clean.slice(2, 4)}.${clean.slice(4, 8)}`;
}

function formatTimeField(digits) {
  const clean = sanitizeTimeDigits(digits);
  if (!clean) return '';
  if (clean.length <= 2) return clean;
  return `${clean.slice(0, 2)}:${clean.slice(2, 4)}`;
}

function displayDate(digits) {
  const formatted = formatDateField(digits);
  return formatted || '—';
}

function displayTime(digits) {
  const formatted = formatTimeField(digits);
  return formatted || '—';
}

function formatDateTimeRow(dateDigits, timeDigits) {
  const d = displayDate(dateDigits);
  const t = displayTime(timeDigits);
  if (d === '—' && t === '—') return '—';
  return `${d} ${t}`.trim();
}

function formatAirlineAndFlight(airline, flightNumber) {
  const parts = [airline, flightNumber]
    .map((s) => (s || '').trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : '—';
}

function formatExtraInfoForExport(extraFields) {
  if (!Array.isArray(extraFields) || extraFields.length === 0) return '';
  return extraFields
    .map((ex) => {
      const label = (ex.label || '').trim();
      const val = (ex.value || '').trim();
      if (label && val) return `${label}: ${val}`;
      return label || val;
    })
    .filter(Boolean)
    .join(' | ');
}

function parseValidDateOnly(dateDigits) {
  const d = sanitizeDateDigits(dateDigits);
  if (d.length !== 8) return null;

  const day = parseInt(d.slice(0, 2), 10);
  const month = parseInt(d.slice(2, 4), 10) - 1;
  const year = parseInt(d.slice(4, 8), 10);

  if (month < 0 || month > 11 || day < 1 || day > 31 || year < 1900 || year > 2999) {
    return null;
  }

  const dt = new Date(year, month, day, 0, 0, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function isValidTimeDigits(timeDigits) {
  const t = sanitizeTimeDigits(timeDigits);
  if (t.length !== 4) return false;
  const hour = parseInt(t.slice(0, 2), 10);
  const minute = parseInt(t.slice(2, 4), 10);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function buildDateTime(dateDigits, timeDigits) {
  const d = sanitizeDateDigits(dateDigits);
  const t = sanitizeTimeDigits(timeDigits);
  if (d.length !== 8 || t.length !== 4) return null;
  if (!isValidTimeDigits(t)) return null;

  const day = parseInt(d.slice(0, 2), 10);
  const month = parseInt(d.slice(2, 4), 10) - 1;
  const year = parseInt(d.slice(4, 8), 10);
  const hour = parseInt(t.slice(0, 2), 10);
  const minute = parseInt(t.slice(2, 4), 10);

  if (month < 0 || month > 11 || day < 1 || day > 31) {
    return null;
  }

  const dt = new Date(year, month, day, hour, minute, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function getFormValidationWarnings({
  flightDate,
  emailDate,
  emailTime,
  arrivalDate,
  arrivalTime,
  departureDate,
  departureTime,
}) {
  const warnings = [];

  const checkDate = (digits, label) => {
    const clean = sanitizeDateDigits(digits);
    if (clean.length === 8 && !parseValidDateOnly(clean)) {
      warnings.push(`${label}: Ungültiges Datum (${formatDateField(clean)}).`);
    }
  };

  const checkTime = (digits, label) => {
    const clean = sanitizeTimeDigits(digits);
    if (clean.length === 4 && !isValidTimeDigits(clean)) {
      warnings.push(`${label}: Ungültige Uhrzeit (${formatTimeField(clean)}).`);
    }
  };

  checkDate(flightDate, 'Datum');
  checkDate(emailDate, 'E-Mail-Datum');
  checkTime(emailTime, 'E-Mail-Uhrzeit');
  checkDate(arrivalDate, 'Ankunftsdatum');
  checkTime(arrivalTime, 'Ankunftszeit');
  checkDate(departureDate, 'Abflugsdatum');
  checkTime(departureTime, 'Abflugszeit');

  const emailDt = buildDateTime(emailDate, emailTime);
  const arrivalDt = buildDateTime(arrivalDate, arrivalTime);

  if (emailDt && arrivalDt && arrivalDt.getTime() < emailDt.getTime()) {
    warnings.push(
      'Hinweis: Die Ankunft liegt zeitlich vor dem E-Mail-Empfang (negative Differenz).'
    );
  }

  return warnings;
}

function getEntryReferenceDate(item) {
  const candidates = [
    item.flightDate,
    item.arrivalDate,
    item.departureDate,
    item.emailDate,
  ];
  for (const raw of candidates) {
    const dt = parseValidDateOnly(raw);
    if (dt) return dt;
  }
  return null;
}

function getEntrySortTimestamp(item) {
  const d = sanitizeDateDigits(
    item.flightDate || item.departureDate || item.arrivalDate || item.emailDate
  );
  if (d.length === 8) {
    const day = parseInt(d.slice(0, 2), 10);
    const month = parseInt(d.slice(2, 4), 10) - 1;
    const year = parseInt(d.slice(4, 8), 10);
    const t = sanitizeTimeDigits(
      item.departureTime || item.arrivalTime || item.emailTime || '0000'
    );
    const hour = isValidTimeDigits(t) ? parseInt(t.slice(0, 2), 10) : 0;
    const minute = isValidTimeDigits(t) ? parseInt(t.slice(2, 4), 10) : 0;
    const dt = new Date(year, month, day, hour, minute, 0, 0);
    if (!Number.isNaN(dt.getTime())) {
      return dt.getTime();
    }
  }
  return Number(item.id) || 0;
}

function sortFlightsDescending(list) {
  return [...list].sort((a, b) => {
    const diff = getEntrySortTimestamp(b) - getEntrySortTimestamp(a);
    if (diff !== 0) return diff;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
}

function pad2(num) {
  return String(Math.abs(num)).padStart(2, '0');
}

function calculateDiffArrivalMinusEmail(
  emailDateDigits,
  emailTimeDigits,
  arrivalDateDigits,
  arrivalTimeDigits
) {
  const emailDt = buildDateTime(emailDateDigits, emailTimeDigits);
  const arrivalDt = buildDateTime(arrivalDateDigits, arrivalTimeDigits);

  if (!emailDt || !arrivalDt) {
    return { valid: false, label: '—', totalMinutes: null };
  }

  const totalMinutes = Math.round(
    (arrivalDt.getTime() - emailDt.getTime()) / 60000
  );
  const sign = totalMinutes < 0 ? '-' : '';
  const absMin = Math.abs(totalMinutes);
  const hours = Math.floor(absMin / 60);
  const minutes = absMin % 60;

  return {
    valid: true,
    label: `${sign}${pad2(hours)}:${pad2(minutes)}`,
    totalMinutes,
  };
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnIndexToLetter(colIdx) {
  let temp = colIdx;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createStoredZipBase64(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  files.forEach((file) => {
    const nameBytes = encoder.encode(file.name);
    const dataBytes =
      typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
    const crc = crc32Bytes(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts = [...localParts, ...centralParts, eocd];
  const totalLen = allParts.reduce((acc, p) => acc + p.length, 0);
  const zipBytes = new Uint8Array(totalLen);
  let cursor = 0;
  allParts.forEach((p) => {
    zipBytes.set(p, cursor);
    cursor += p.length;
  });

  let binary = '';
  for (let i = 0; i < zipBytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(
      null,
      zipBytes.subarray(i, i + 0x8000)
    );
  }
  return btoa(binary);
}

function buildWorkbookBase64(entries) {
  const headers = [
    'Datum',
    'Airline',
    'Flugnummer',
    'Empfang der E-Mail',
    'Ankunftszeit und Datum',
    'Abflugszeit und Datum',
    'Differenz (HH:MM)',
    'Zusatzinfo',
  ];

  const colWidths = [14, 20, 14, 22, 22, 22, 18, 48];

  const dataRows = entries.map((item) => {
    const diffInfo = calculateDiffArrivalMinusEmail(
      item.emailDate,
      item.emailTime,
      item.arrivalDate,
      item.arrivalTime
    );

    return [
      displayDate(item.flightDate),
      item.airline || '',
      item.flightNumber || '',
      formatDateTimeRow(item.emailDate, item.emailTime),
      formatDateTimeRow(item.arrivalDate, item.arrivalTime),
      formatDateTimeRow(item.departureDate, item.departureTime),
      diffInfo.label,
      formatExtraInfoForExport(item.extraFields),
    ];
  });

  const sharedStrings = [];
  const stringIndexMap = new Map();
  const getStringIdx = (val) => {
    const str = String(val ?? '');
    if (stringIndexMap.has(str)) return stringIndexMap.get(str);
    const idx = sharedStrings.length;
    sharedStrings.push(str);
    stringIndexMap.set(str, idx);
    return idx;
  };

  headers.forEach((h) => getStringIdx(h));
  dataRows.forEach((r) => r.forEach((cell) => getStringIdx(cell)));

  const getCellStyle = (rowIdx, colIdx, isEvenDataRow) => {
    if (rowIdx === 1) return 1;
    if (colIdx === 6) return 3;
    if (colIdx === 7) return 4;
    return isEvenDataRow ? 2 : 0;
  };

  const colsXml = colWidths
    .map(
      (width, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`
    )
    .join('');

  const buildRowXml = (rowNumber, values, isHeader, isEvenDataRow) => {
    const height = isHeader ? 28 : 22;
    const cellsXml = values
      .map((val, cIdx) => {
        const ref = `${columnIndexToLetter(cIdx)}${rowNumber}`;
        const sIdx = getCellStyle(rowNumber, cIdx, isEvenDataRow);
        const tIdx = getStringIdx(val);
        return `<c r="${ref}" s="${sIdx}" t="s"><v>${tIdx}</v></c>`;
      })
      .join('');
    return `<row r="${rowNumber}" ht="${height}" customHeight="1">${cellsXml}</row>`;
  };

  const rowsXml = [
    buildRowXml(1, headers, true, false),
    ...dataRows.map((r, idx) => buildRowXml(idx + 2, r, false, idx % 2 === 1)),
  ].join('');

  const lastColLetter = columnIndexToLetter(headers.length - 1);
  const lastRowNumber = Math.max(1, dataRows.length + 1);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Flüge" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font>
      <sz val="11"/>
      <color rgb="FF0F172A"/>
      <name val="Calibri"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <color rgb="FFFFFFFF"/>
      <name val="Calibri"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <color rgb="FF0F766E"/>
      <name val="Calibri"/>
    </font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0B1F3A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFCCFBF1"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border/>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;

  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">
  ${sharedStrings.map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`).join('')}
</sst>`;

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView showGridLines="1" workbookViewId="0"/>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  <autoFilter ref="A1:${lastColLetter}${lastRowNumber}"/>
</worksheet>`;

  return createStoredZipBase64([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/sharedStrings.xml', data: sharedStringsXml },
    { name: 'xl/worksheets/sheet1.xml', data: worksheetXml },
  ]);
}

function extractFlightsFromBackupPayload(rawText) {
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed)) {
    return { flights: parsed, theme: null };
  }
  if (parsed && Array.isArray(parsed.flights)) {
    return {
      flights: parsed.flights,
      theme:
        parsed.theme === 'dark' || parsed.theme === 'light'
          ? parsed.theme
          : null,
    };
  }
  throw new Error('Ungültiges Backup-Format');
}

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [flights, setFlights] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [manualExpanded, setManualExpanded] = useState(false);

  const [exportFromDate, setExportFromDate] = useState('');
  const [exportToDate, setExportToDate] = useState('');

  const [formModalVisible, setFormModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isAirlineFocused, setIsAirlineFocused] = useState(false);

  const dateRef = useRef(null);
  const airlineRef = useRef(null);
  const flightNumberRef = useRef(null);
  const emailDateRef = useRef(null);
  const emailTimeRef = useRef(null);
  const arrivalDateRef = useRef(null);
  const arrivalTimeRef = useRef(null);
  const departureDateRef = useRef(null);
  const departureTimeRef = useRef(null);
  const extraInputRefs = useRef({});
  const exportFromRef = useRef(null);
  const exportToRef = useRef(null);

  const [flightDate, setFlightDate] = useState('');
  const [airline, setAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [emailDate, setEmailDate] = useState('');
  const [emailTime, setEmailTime] = useState('');
  const [arrivalDate, setArrivalDate] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [extraFields, setExtraFields] = useState([]);

  const theme = isDarkMode ? THEMES.dark : THEMES.light;

  const liveDiff = useMemo(
    () =>
      calculateDiffArrivalMinusEmail(
        emailDate,
        emailTime,
        arrivalDate,
        arrivalTime
      ),
    [emailDate, emailTime, arrivalDate, arrivalTime]
  );

  const formWarnings = useMemo(
    () =>
      getFormValidationWarnings({
        flightDate,
        emailDate,
        emailTime,
        arrivalDate,
        arrivalTime,
        departureDate,
        departureTime,
      }),
    [
      flightDate,
      emailDate,
      emailTime,
      arrivalDate,
      arrivalTime,
      departureDate,
      departureTime,
    ]
  );

  const exportRangeStatus = useMemo(() => {
    const fromDigits = sanitizeDateDigits(exportFromDate);
    const toDigits = sanitizeDateDigits(exportToDate);

    const hasFrom = fromDigits.length > 0;
    const hasTo = toDigits.length > 0;

    if (!hasFrom && !hasTo) {
      return {
        active: false,
        invalid: false,
        message: 'Alle Einträge werden exportiert.',
        entries: sortFlightsDescending(flights),
      };
    }

    if (fromDigits.length === 8 && !parseValidDateOnly(fromDigits)) {
      return {
        active: true,
        invalid: true,
        message: '„Von“-Datum ist ungültig.',
        entries: [],
      };
    }

    if (toDigits.length === 8 && !parseValidDateOnly(toDigits)) {
      return {
        active: true,
        invalid: true,
        message: '„Bis“-Datum ist ungültig.',
        entries: [],
      };
    }

    const fromDt = fromDigits.length === 8 ? parseValidDateOnly(fromDigits) : null;
    const toDt = toDigits.length === 8 ? parseValidDateOnly(toDigits) : null;

    if (fromDt && toDt && fromDt.getTime() > toDt.getTime()) {
      return {
        active: true,
        invalid: true,
        message: '„Von“-Datum liegt nach dem „Bis“-Datum.',
        entries: [],
      };
    }

    const filtered = sortFlightsDescending(flights).filter((item) => {
      const refDt = getEntryReferenceDate(item);
      if (!refDt) return false;
      if (fromDt && refDt.getTime() < fromDt.getTime()) return false;
      if (toDt && refDt.getTime() > toDt.getTime()) return false;
      return true;
    });

    const partialHint =
      (hasFrom && fromDigits.length < 8) || (hasTo && toDigits.length < 8)
        ? ' (Datum noch unvollständig)'
        : '';

    return {
      active: true,
      invalid: false,
      message: `${filtered.length} von ${flights.length} Einträgen${partialHint}.`,
      entries: filtered,
    };
  }, [flights, exportFromDate, exportToDate]);

  const savedAirlines = useMemo(() => {
    const map = new Map();
    flights.forEach((f) => {
      const trimmed = (f.airline || '').trim();
      if (trimmed) {
        const key = trimmed.toLowerCase();
        if (!map.has(key)) {
          map.set(key, trimmed);
        }
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, 'de', { sensitivity: 'base' })
    );
  }, [flights]);

  const airlineSuggestions = useMemo(() => {
    if (!isAirlineFocused || savedAirlines.length === 0) return [];
    const q = airline.trim().toLowerCase();
    return savedAirlines.filter((item) => {
      const lower = item.toLowerCase();
      if (!q) return true;
      return lower.includes(q) && lower !== q;
    });
  }, [isAirlineFocused, savedAirlines, airline]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(STORAGE_KEYS.THEME);
        if (savedTheme !== null) {
          setIsDarkMode(savedTheme === 'dark');
        }
        const savedFlights = await AsyncStorage.getItem(STORAGE_KEYS.FLIGHTS);
        if (savedFlights !== null) {
          setFlights(sortFlightsDescending(JSON.parse(savedFlights)));
        } else {
          setFlights([]);
        }
      } catch (e) {
        Alert.alert('Fehler', 'Daten konnten nicht geladen werden.');
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  const toggleExpandCard = (id) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleManualSection = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setManualExpanded((prev) => !prev);
  };

  const handleToggleTheme = async (value) => {
    setIsDarkMode(value);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.THEME, value ? 'dark' : 'light');
    } catch (e) {
      console.error(e);
    }
  };

  const persistFlights = async (nextList) => {
    const sorted = sortFlightsDescending(nextList);
    setFlights(sorted);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.FLIGHTS, JSON.stringify(sorted));
    } catch (e) {
      Alert.alert('Speicherfehler', 'Daten konnten nicht gespeichert werden.');
    }
  };

  const handleCreateBackup = async () => {
    const sorted = sortFlightsDescending(flights);
    setIsBackupBusy(true);
    try {
      const payload = JSON.stringify(
        {
          app: 'flugdatenbank',
          exportedAt: new Date().toISOString(),
          theme: isDarkMode ? 'dark' : 'light',
          flights: sorted,
        },
        null,
        2
      );
      const stamp = new Date().toISOString().slice(0, 10);
      const fileName = `Flugdatenbank_Backup_${stamp}.json`;

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([payload], { type: JSON_MIME_TYPE });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        return;
      }

      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const permissions =
          await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permissions.granted) {
          return;
        }

        const targetUri =
          await FileSystem.StorageAccessFramework.createFileAsync(
            permissions.directoryUri,
            fileName.replace(/\.json$/i, ''),
            JSON_MIME_TYPE
          );

        await FileSystem.writeAsStringAsync(targetUri, payload, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        Alert.alert(
          'Backup gespeichert',
          `Das Backup „${fileName}“ wurde gespeichert.`
        );
        return;
      }

      const localUri = `${FileSystem.documentDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(localUri, payload, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(localUri, {
          mimeType: JSON_MIME_TYPE,
          dialogTitle: 'Backup speichern oder teilen',
        });
      }
    } catch (e) {
      Alert.alert(
        'Backup-Fehler',
        'Das Backup konnte nicht erstellt oder gespeichert werden.'
      );
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleRestoreBackup = async () => {
    setIsBackupBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json', '*/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const pickedAsset = result.assets[0];
      let contentText = '';

      if (Platform.OS === 'web' && pickedAsset.file && pickedAsset.file.text) {
        contentText = await pickedAsset.file.text();
      } else {
        contentText = await FileSystem.readAsStringAsync(pickedAsset.uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      }

      const { flights: restoredFlights, theme: restoredTheme } =
        extractFlightsFromBackupPayload(contentText);

      Alert.alert(
        'Backup wiederherstellen',
        `${restoredFlights.length} Einträge aus dem Backup laden? Bestehende Einträge werden ersetzt.`,
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Wiederherstellen',
            onPress: async () => {
              await persistFlights(restoredFlights);
              if (restoredTheme === 'dark' || restoredTheme === 'light') {
                await handleToggleTheme(restoredTheme === 'dark');
              }
              Alert.alert(
                'Wiederhergestellt',
                `${restoredFlights.length} Einträge wurden erfolgreich geladen.`
              );
            },
          },
        ]
      );
    } catch (e) {
      Alert.alert(
        'Wiederherstellungsfehler',
        'Die ausgewählte Datei ist kein gültiges Backup.'
      );
    } finally {
      setIsBackupBusy(false);
    }
  };

  const prepareExcelExportEntries = () => {
    if (flights.length === 0) {
      Alert.alert('Hinweis', 'Es sind keine Einträge zum Exportieren vorhanden.');
      return null;
    }

    if (exportRangeStatus.invalid) {
      Alert.alert('Ungültiger Zeitraum', exportRangeStatus.message);
      return null;
    }

    if (exportRangeStatus.entries.length === 0) {
      Alert.alert(
        'Keine Treffer im Zeitraum',
        'Für den gewählten Datumsbereich wurden keine Einträge gefunden.'
      );
      return null;
    }

    return exportRangeStatus.entries;
  };

  const createTempExcelFile = async (entriesToExport) => {
    const base64 = buildWorkbookBase64(entriesToExport);
    const stamp = new Date().toISOString().slice(0, 10);
    const fromClean = sanitizeDateDigits(exportFromDate);
    const toClean = sanitizeDateDigits(exportToDate);
    const suffix =
      fromClean.length === 8 || toClean.length === 8
        ? `_${fromClean || 'Anfang'}_bis_${toClean || 'Ende'}`
        : '';
    const fileName = `Flugdatenbank${suffix}_${stamp}.xlsx`;
    const localUri = `${FileSystem.documentDirectory}${fileName}`;

    await FileSystem.writeAsStringAsync(localUri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });

    return { base64, fileName, localUri };
  };

  const handleSaveExcelDirectly = async () => {
    const entriesToExport = prepareExcelExportEntries();
    if (!entriesToExport) return;

    setIsExporting(true);
    try {
      const { base64, fileName, localUri } = await createTempExcelFile(
        entriesToExport
      );

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const byteCharacters = atob(base64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: EXCEL_MIME_TYPE });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        return;
      }

      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const permissions =
          await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permissions.granted) {
          return;
        }

        const targetUri =
          await FileSystem.StorageAccessFramework.createFileAsync(
            permissions.directoryUri,
            fileName.replace(/\.xlsx$/i, ''),
            EXCEL_MIME_TYPE
          );

        await FileSystem.writeAsStringAsync(targetUri, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });

        Alert.alert(
          'Gespeichert',
          `Die Datei „${fileName}“ (${entriesToExport.length} Einträge) wurde direkt im gewählten Ordner gespeichert.`
        );
        return;
      }

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(localUri, {
          mimeType: EXCEL_MIME_TYPE,
          dialogTitle: 'Excel-Datei sichern',
          UTI: 'org.openxmlformats.spreadsheetml.sheet',
        });
      }
    } catch (e) {
      Alert.alert(
        'Speicherfehler',
        'Die Excel-Datei konnte nicht direkt auf dem Gerät gespeichert werden.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareExcel = async () => {
    const entriesToExport = prepareExcelExportEntries();
    if (!entriesToExport) return;

    setIsExporting(true);
    try {
      const { base64, fileName, localUri } = await createTempExcelFile(
        entriesToExport
      );

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const byteCharacters = atob(base64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: EXCEL_MIME_TYPE });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        return;
      }

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(localUri, {
          mimeType: EXCEL_MIME_TYPE,
          dialogTitle: 'Excel-Datei teilen',
          UTI: 'org.openxmlformats.spreadsheetml.sheet',
        });
      } else {
        Alert.alert(
          'Teilen nicht verfügbar',
          'Auf diesem Gerät steht kein Teilen-Dialog zur Verfügung.'
        );
      }
    } catch (e) {
      Alert.alert(
        'Exportfehler',
        'Die Excel-Datei konnte nicht geteilt werden.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setIsAirlineFocused(false);
    setFlightDate('');
    setAirline('');
    setFlightNumber('');
    setEmailDate('');
    setEmailTime('');
    setArrivalDate('');
    setArrivalTime('');
    setDepartureDate('');
    setDepartureTime('');
    setExtraFields([]);
  };

  const openNewForm = () => {
    resetForm();
    setFormModalVisible(true);
    setTimeout(() => {
      dateRef.current?.focus();
    }, 150);
  };

  const openEditForm = (item) => {
    setEditingId(item.id);
    setIsAirlineFocused(false);
    setFlightDate(item.flightDate || '');
    setAirline(item.airline || '');
    setFlightNumber(item.flightNumber || '');
    setEmailDate(item.emailDate || '');
    setEmailTime(item.emailTime || '');
    setArrivalDate(item.arrivalDate || '');
    setArrivalTime(item.arrivalTime || '');
    setDepartureDate(item.departureDate || '');
    setDepartureTime(item.departureTime || '');
    setExtraFields(Array.isArray(item.extraFields) ? item.extraFields : []);
    setFormModalVisible(true);
  };

  const openDuplicateForm = (item) => {
    setEditingId(null);
    setIsAirlineFocused(false);
    setFlightDate(item.flightDate || '');
    setAirline(item.airline || '');
    setFlightNumber(item.flightNumber || '');
    setEmailDate(item.emailDate || '');
    setEmailTime(item.emailTime || '');
    setArrivalDate(item.arrivalDate || '');
    setArrivalTime(item.arrivalTime || '');
    setDepartureDate(item.departureDate || '');
    setDepartureTime(item.departureTime || '');
    setExtraFields(
      Array.isArray(item.extraFields)
        ? item.extraFields.map((ex, idx) => ({
            id: `${Date.now()}_dup_${idx}`,
            label: ex.label || '',
            value: ex.value || '',
          }))
        : []
    );
    setFormModalVisible(true);
    setTimeout(() => {
      dateRef.current?.focus();
    }, 150);
  };

  const handleSelectAirlineSuggestion = (selectedName) => {
    setAirline(selectedName);
    setIsAirlineFocused(false);
    flightNumberRef.current?.focus();
  };

  const addExtraField = () => {
    const newId = `${Date.now()}_${extraFields.length}`;
    setExtraFields((prev) => [...prev, { id: newId, label: '', value: '' }]);
    setTimeout(() => {
      extraInputRefs.current[`${newId}_label`]?.focus();
    }, 80);
  };

  const updateExtraField = (id, key, text) => {
    setExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: text } : f))
    );
  };

  const removeExtraField = (id) => {
    setExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSave = async () => {
    if (!flightNumber.trim() && !airline.trim() && !flightDate.trim()) {
      Alert.alert(
        'Hinweis',
        'Bitte gib mindestens Datum, Airline oder Flugnummer ein.'
      );
      return;
    }

    const cleanedExtras = extraFields
      .map((f) => ({
        id: f.id,
        label: f.label.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.label || f.value);

    const diffCalc = calculateDiffArrivalMinusEmail(
      emailDate,
      emailTime,
      arrivalDate,
      arrivalTime
    );

    const record = {
      id: editingId || Date.now().toString(),
      flightDate: sanitizeDateDigits(flightDate),
      airline: airline.trim(),
      flightNumber: flightNumber.trim().toUpperCase(),
      emailDate: sanitizeDateDigits(emailDate),
      emailTime: sanitizeTimeDigits(emailTime),
      arrivalDate: sanitizeDateDigits(arrivalDate),
      arrivalTime: sanitizeTimeDigits(arrivalTime),
      departureDate: sanitizeDateDigits(departureDate),
      departureTime: sanitizeTimeDigits(departureTime),
      extraFields: cleanedExtras,
      diffLabel: diffCalc.label,
      diffMinutes: diffCalc.totalMinutes,
    };

    const updated = editingId
      ? flights.map((f) => (f.id === editingId ? record : f))
      : [record, ...flights];

    await persistFlights(updated);
    setFormModalVisible(false);
    resetForm();
  };

  const handleDateChange = (rawText, setter, nextRef) => {
    const clean = sanitizeDateDigits(rawText);
    setter(clean);
    if (clean.length === 8 && nextRef?.current) {
      nextRef.current.focus();
    }
  };

  const handleTimeChange = (rawText, setter, nextRef) => {
    const clean = sanitizeTimeDigits(rawText);
    setter(clean);
    if (clean.length === 4 && nextRef?.current) {
      nextRef.current.focus();
    }
  };

  const handleDelete = (id) => {
    Alert.alert('Eintrag löschen', 'Diesen Eintrag wirklich löschen?', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: async () => {
          const updated = flights.filter((f) => f.id !== id);
          await persistFlights(updated);
        },
      },
    ]);
  };

  const handleResetDatabase = () => {
    Alert.alert(
      'Datenbank zurücksetzen',
      'Alle gespeicherten Einträge unwiderruflich löschen?',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Alles löschen',
          style: 'destructive',
          onPress: async () => {
            await persistFlights([]);
            setSettingsModalVisible(false);
          },
        },
      ]
    );
  };

  const filteredFlights = useMemo(() => {
    const sorted = sortFlightsDescending(flights);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((f) => {
      const extrasText = (f.extraFields || [])
        .map((x) => `${x.label} ${x.value}`)
        .join(' ');
      return [
        displayDate(f.flightDate),
        formatAirlineAndFlight(f.airline, f.flightNumber),
        f.airline,
        f.flightNumber,
        formatDateTimeRow(f.emailDate, f.emailTime),
        formatDateTimeRow(f.arrivalDate, f.arrivalTime),
        formatDateTimeRow(f.departureDate, f.departureTime),
        f.diffLabel,
        extrasText,
      ]
        .filter(Boolean)
        .some((val) => val.toLowerCase().includes(q));
    });
  }, [flights, searchQuery]);

  const renderItem = ({ item }) => {
    const isExpanded = !!expandedIds[item.id];
    const diffInfo = calculateDiffArrivalMinusEmail(
      item.emailDate,
      item.emailTime,
      item.arrivalDate,
      item.arrivalTime
    );
    const logoSource = getAirlineLogoSource(item.airline, item.flightNumber);

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => toggleExpandCard(item.id)}
        style={[
          styles.card,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <View style={styles.oneLineRow}>
          <View style={styles.logoBadge}>
            {logoSource ? (
              <Image
                source={logoSource}
                style={styles.airlineLogo}
                resizeMode="contain"
              />
            ) : (
              <Text style={[styles.fallbackPlaneIcon, { color: theme.primary }]}>
                ✈️
              </Text>
            )}
          </View>

          <Text
            numberOfLines={2}
            style={[styles.oneLineTitle, { color: theme.primary }]}
          >
            {formatAirlineAndFlight(item.airline, item.flightNumber)}
          </Text>

          <Text style={[styles.oneLineDate, { color: theme.text }]}>
            {displayDate(item.flightDate)}
          </Text>

          <View
            style={[
              styles.oneLineDiffBadge,
              { backgroundColor: theme.accentSoft },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[styles.oneLineDiffText, { color: theme.accent }]}
            >
              {diffInfo.label}
            </Text>
          </View>

          <Text style={[styles.expandChevron, { color: theme.textSecondary }]}>
            {isExpanded ? '▲' : '▼'}
          </Text>
        </View>

        {isExpanded ? (
          <View style={styles.expandedSection}>
            <View style={[styles.divider, { borderColor: theme.border }]} />

            <View style={styles.metaBlock}>
              <View style={styles.alignedRow}>
                <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>
                  Empfang der E-Mail:
                </Text>
                <Text style={[styles.rowValue, { color: theme.text }]}>
                  {formatDateTimeRow(item.emailDate, item.emailTime)}
                </Text>
              </View>

              <View style={styles.alignedRow}>
                <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>
                  Ankunftszeit und Datum:
                </Text>
                <Text style={[styles.rowValue, { color: theme.text }]}>
                  {formatDateTimeRow(item.arrivalDate, item.arrivalTime)}
                </Text>
              </View>

              <View style={styles.alignedRow}>
                <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>
                  Abflugszeit und Datum:
                </Text>
                <Text style={[styles.rowValue, { color: theme.text }]}>
                  {formatDateTimeRow(item.departureDate, item.departureTime)}
                </Text>
              </View>
            </View>

            {Array.isArray(item.extraFields) && item.extraFields.length > 0 ? (
              <View
                style={[
                  styles.subBox,
                  { backgroundColor: theme.inputBg, borderColor: theme.border },
                ]}
              >
                <Text
                  style={[styles.subText, styles.bold, { color: theme.text }]}
                >
                  Zusatzinfo
                </Text>
                {item.extraFields.map((ex) => (
                  <View key={ex.id} style={styles.extraDetailRow}>
                    <Text
                      style={[styles.rowLabel, { color: theme.textSecondary }]}
                    >
                      {ex.label || 'Zusatzinfo'}:
                    </Text>
                    <Text style={[styles.extraDetailValue, { color: theme.text }]}>
                      {ex.value || '—'}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.cardActions}>
              <TouchableOpacity
                onPress={() => openEditForm(item)}
                style={[styles.actionBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.actionBtnText}>Bearbeiten</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => openDuplicateForm(item)}
                style={[styles.actionBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={styles.actionBtnText}>Duplizieren</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleDelete(item.id)}
                style={[styles.actionBtn, { backgroundColor: theme.danger }]}
              >
                <Text style={styles.actionBtnText}>Löschen</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.bg }]}
        edges={['top', 'left', 'right']}
      >
        <StatusBar barStyle="light-content" backgroundColor={theme.headerBg} />

        <View style={[styles.header, { backgroundColor: theme.headerBg }]}>
          <View style={styles.bannerSlot}>
            <ImageBackground
              source={require('./header_bg.png')}
              style={styles.headerBanner}
              imageStyle={styles.headerBgImage}
              resizeMode="cover"
            >
              <View
                style={[
                  styles.headerOverlay,
                  {
                    backgroundColor: isDarkMode
                      ? 'rgba(5, 8, 15, 0.25)'
                      : 'rgba(11, 31, 58, 0.25)',
                  },
                ]}
              />
            </ImageBackground>
          </View>
        </View>

        <View style={styles.topBar}>
          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchWrapper,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.searchIcon, { color: theme.textMuted }]}>
                🔍
              </Text>
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                placeholder="Suchen..."
                placeholderTextColor={theme.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
              />
              {searchQuery.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  style={[
                    styles.clearSearchBtn,
                    { backgroundColor: theme.primarySoft },
                  ]}
                  accessibilityLabel="Suchfeld leeren"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text
                    style={[styles.clearSearchText, { color: theme.primary }]}
                  >
                    ✕
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              onPress={() => setSettingsModalVisible(true)}
              style={[
                styles.gearBtn,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
              accessibilityLabel="Einstellungen"
            >
              <Text style={styles.gearIcon}>⚙️</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.countText, { color: theme.textSecondary }]}>
            Einträge: {filteredFlights.length}
          </Text>
        </View>

        {isLoading ? (
          <View style={styles.centerBox}>
            <Text style={{ color: theme.textSecondary }}>Lade Daten...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredFlights}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  Keine Einträge vorhanden
                </Text>
                <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                  Tippe unten rechts auf „+“, um einen Eintrag anzulegen.
                </Text>
              </View>
            }
          />
        )}

        <TouchableOpacity
          onPress={openNewForm}
          activeOpacity={0.85}
          style={[styles.fab, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.fabPlus}>+</Text>
        </TouchableOpacity>

        {/* ======================================================
            MODAL: EINGABEFELDER
        ====================================================== */}
        <Modal
          visible={formModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setFormModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalBackdrop}
          >
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.modalHead}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  {editingId ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}
                </Text>
                <TouchableOpacity onPress={() => setFormModalVisible(false)}>
                  <Text style={[styles.cancelText, { color: theme.primary }]}>
                    Schließen
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {formWarnings.length > 0 ? (
                  <View
                    style={[
                      styles.warningBox,
                      {
                        backgroundColor: theme.warnBg,
                        borderColor: theme.warnBorder,
                      },
                    ]}
                  >
                    {formWarnings.map((warn, idx) => (
                      <Text
                        key={idx}
                        style={[styles.warningText, { color: theme.warnText }]}
                      >
                        {warn}
                      </Text>
                    ))}
                  </View>
                ) : null}

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Datum
                </Text>
                <TextInput
                  ref={dateRef}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="DD.MM.JJJJ"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="numeric"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  maxLength={10}
                  value={formatDateField(flightDate)}
                  onChangeText={(t) =>
                    handleDateChange(t, setFlightDate, airlineRef)
                  }
                  onSubmitEditing={() => airlineRef.current?.focus()}
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Airline
                </Text>
                <TextInput
                  ref={airlineRef}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="Airline"
                  placeholderTextColor={theme.textMuted}
                  returnKeyType="next"
                  blurOnSubmit={false}
                  value={airline}
                  onFocus={() => setIsAirlineFocused(true)}
                  onBlur={() => {
                    setTimeout(() => setIsAirlineFocused(false), 150);
                  }}
                  onChangeText={(t) => {
                    setAirline(t);
                    setIsAirlineFocused(true);
                  }}
                  onSubmitEditing={() => {
                    setIsAirlineFocused(false);
                    flightNumberRef.current?.focus();
                  }}
                />

                {airlineSuggestions.length > 0 ? (
                  <View
                    style={[
                      styles.suggestionBox,
                      {
                        backgroundColor: theme.inputBg,
                        borderColor: theme.primary,
                      },
                    ]}
                  >
                    {airlineSuggestions.map((item, idx) => {
                      const suggestionLogo = getAirlineLogoSource(item, '');
                      return (
                        <TouchableOpacity
                          key={item}
                          onPress={() => handleSelectAirlineSuggestion(item)}
                          style={[
                            styles.suggestionItem,
                            idx < airlineSuggestions.length - 1 && {
                              borderBottomWidth: 1,
                              borderBottomColor: theme.border,
                            },
                          ]}
                        >
                          <View style={styles.suggestionLeft}>
                            {suggestionLogo ? (
                              <Image
                                source={suggestionLogo}
                                style={styles.suggestionLogo}
                                resizeMode="contain"
                              />
                            ) : (
                              <Text style={styles.suggestionEmoji}>✈️</Text>
                            )}
                            <Text
                              style={[
                                styles.suggestionText,
                                { color: theme.text },
                              ]}
                            >
                              {item}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.suggestionHint,
                              { color: theme.primary },
                            ]}
                          >
                            Übernehmen
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Flugnummer
                </Text>
                <TextInput
                  ref={flightNumberRef}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                  placeholder="Flugnummer"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="characters"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  value={flightNumber}
                  onChangeText={setFlightNumber}
                  onSubmitEditing={() => emailDateRef.current?.focus()}
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Empfang der E-Mail mit Datum und Uhrzeit
                </Text>
                <View style={styles.twoCol}>
                  <TextInput
                    ref={emailDateRef}
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="DD.MM.JJJJ"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    maxLength={10}
                    value={formatDateField(emailDate)}
                    onChangeText={(t) =>
                      handleDateChange(t, setEmailDate, emailTimeRef)
                    }
                    onSubmitEditing={() => emailTimeRef.current?.focus()}
                  />
                  <TextInput
                    ref={emailTimeRef}
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="HH:MM"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    maxLength={5}
                    value={formatTimeField(emailTime)}
                    onChangeText={(t) =>
                      handleTimeChange(t, setEmailTime, arrivalDateRef)
                    }
                    onSubmitEditing={() => arrivalDateRef.current?.focus()}
                  />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Ankunftszeit und Datum
                </Text>
                <View style={styles.twoCol}>
                  <TextInput
                    ref={arrivalDateRef}
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="DD.MM.JJJJ"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    maxLength={10}
                    value={formatDateField(arrivalDate)}
                    onChangeText={(t) =>
                      handleDateChange(t, setArrivalDate, arrivalTimeRef)
                    }
                    onSubmitEditing={() => arrivalTimeRef.current?.focus()}
                  />
                  <TextInput
                    ref={arrivalTimeRef}
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="HH:MM"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    maxLength={5}
                    value={formatTimeField(arrivalTime)}
                    onChangeText={(t) =>
                      handleTimeChange(t, setArrivalTime, departureDateRef)
                    }
                    onSubmitEditing={() => departureDateRef.current?.focus()}
                  />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Abflugszeit und Datum
                </Text>
                <View style={styles.twoCol}>
                  <TextInput
                    ref={departureDateRef}
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="DD.MM.JJJJ"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    maxLength={10}
                    value={formatDateField(departureDate)}
                    onChangeText={(t) =>
                      handleDateChange(t, setDepartureDate, departureTimeRef)
                    }
                    onSubmitEditing={() => departureTimeRef.current?.focus()}
                  />
                  <TextInput
                    ref={departureTimeRef}
                    style={[
                      styles.input,
                      styles.halfInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                    placeholder="HH:MM"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                    returnKeyType={extraFields.length > 0 ? 'next' : 'done'}
                    blurOnSubmit={extraFields.length === 0}
                    maxLength={5}
                    value={formatTimeField(departureTime)}
                    onChangeText={(t) => {
                      const clean = sanitizeTimeDigits(t);
                      setDepartureTime(clean);
                      if (clean.length === 4 && extraFields.length > 0) {
                        extraInputRefs.current[
                          `${extraFields[0].id}_label`
                        ]?.focus();
                      }
                    }}
                    onSubmitEditing={() => {
                      if (extraFields.length > 0) {
                        extraInputRefs.current[
                          `${extraFields[0].id}_label`
                        ]?.focus();
                      } else {
                        handleSave();
                      }
                    }}
                  />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Differenz (HH:MM) zwischen Ankunft und E-Mail-Empfang
                </Text>
                <View
                  style={[
                    styles.calcBox,
                    {
                      backgroundColor: theme.accentSoft,
                      borderColor: theme.accent,
                    },
                  ]}
                >
                  <Text style={[styles.calcValue, { color: theme.accent }]}>
                    {liveDiff.label}
                  </Text>
                </View>

                <View style={styles.extraHeaderRow}>
                  <Text
                    style={[
                      styles.label,
                      {
                        color: theme.textSecondary,
                        marginTop: 0,
                        marginBottom: 0,
                      },
                    ]}
                  >
                    Zusatzinfo
                  </Text>
                  <TouchableOpacity
                    onPress={addExtraField}
                    style={[
                      styles.addExtraBtn,
                      { backgroundColor: theme.primarySoft },
                    ]}
                  >
                    <Text
                      style={[styles.addExtraBtnText, { color: theme.primary }]}
                    >
                      + Feld hinzufügen
                    </Text>
                  </TouchableOpacity>
                </View>

                {extraFields.map((field, index) => {
                  const isLastExtra = index === extraFields.length - 1;
                  return (
                    <View
                      key={field.id}
                      style={[
                        styles.extraRowCard,
                        {
                          backgroundColor: theme.inputBg,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View style={styles.extraTopRow}>
                        <TextInput
                          ref={(el) => {
                            extraInputRefs.current[`${field.id}_label`] = el;
                          }}
                          style={[
                            styles.input,
                            styles.extraLabelInput,
                            {
                              backgroundColor: theme.card,
                              color: theme.text,
                              borderColor: theme.border,
                            },
                          ]}
                          placeholder="Bezeichnung"
                          placeholderTextColor={theme.textMuted}
                          returnKeyType="next"
                          blurOnSubmit={false}
                          value={field.label}
                          onChangeText={(t) =>
                            updateExtraField(field.id, 'label', t)
                          }
                          onSubmitEditing={() =>
                            extraInputRefs.current[`${field.id}_value`]?.focus()
                          }
                        />
                        <TouchableOpacity
                          onPress={() => removeExtraField(field.id)}
                          style={[
                            styles.removeBtn,
                            { backgroundColor: theme.danger },
                          ]}
                        >
                          <Text style={styles.removeBtnText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                      <TextInput
                        ref={(el) => {
                          extraInputRefs.current[`${field.id}_value`] = el;
                        }}
                        multiline
                        style={[
                          styles.multilineInput,
                          {
                            backgroundColor: theme.card,
                            color: theme.text,
                            borderColor: theme.border,
                            marginBottom: 0,
                          },
                        ]}
                        placeholder="Inhalt"
                        placeholderTextColor={theme.textMuted}
                        returnKeyType={isLastExtra ? 'done' : 'next'}
                        blurOnSubmit={isLastExtra}
                        value={field.value}
                        onChangeText={(t) =>
                          updateExtraField(field.id, 'value', t)
                        }
                        onSubmitEditing={() => {
                          if (!isLastExtra) {
                            const nextField = extraFields[index + 1];
                            extraInputRefs.current[
                              `${nextField.id}_label`
                            ]?.focus();
                          } else {
                            handleSave();
                          }
                        }}
                      />
                    </View>
                  );
                })}

                <TouchableOpacity
                  onPress={handleSave}
                  style={[styles.saveBtn, { backgroundColor: theme.primary }]}
                >
                  <Text style={styles.saveBtnText}>
                    {editingId ? 'Änderungen speichern' : 'Eintrag speichern'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ======================================================
            MODAL: EINSTELLUNGEN (AUFGERÄUMT & KOMPAKT)
        ====================================================== */}
        <Modal
          visible={settingsModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setSettingsModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.modalHead}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  Einstellungen
                </Text>
                <TouchableOpacity onPress={() => setSettingsModalVisible(false)}>
                  <Text style={[styles.cancelText, { color: theme.primary }]}>
                    Fertig
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.settingsScrollContent}
              >
                {/* 1. DESIGN */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    DESIGN
                  </Text>
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.switchLabel, { color: theme.text }]}>
                        Dunkelmodus
                      </Text>
                      <Text style={[styles.compactHint, { color: theme.textSecondary }]}>
                        {isDarkMode ? 'Aktiviert' : 'Deaktiviert'}
                      </Text>
                    </View>
                    <Switch
                      value={isDarkMode}
                      onValueChange={handleToggleTheme}
                      trackColor={{ false: '#CBD5E1', true: theme.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>

                {/* 2. EXCEL-EXPORT */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    EXCEL-EXPORT (.XLSX)
                  </Text>

                  <View style={styles.rangeHeaderRow}>
                    <Text
                      style={[
                        styles.miniLabel,
                        { color: theme.textSecondary, marginBottom: 0 },
                      ]}
                    >
                      Zeitraum (optional)
                    </Text>
                    {exportRangeStatus.active ? (
                      <TouchableOpacity
                        onPress={() => {
                          setExportFromDate('');
                          setExportToDate('');
                        }}
                      >
                        <Text
                          style={[
                            styles.clearRangeText,
                            { color: theme.primary },
                          ]}
                        >
                          Zurücksetzen
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  <View style={styles.twoCol}>
                    <View style={styles.halfInput}>
                      <TextInput
                        ref={exportFromRef}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.card,
                            color: theme.text,
                            borderColor: theme.border,
                            marginBottom: 4,
                          },
                        ]}
                        placeholder="Von TT.MM.JJJJ"
                        placeholderTextColor={theme.textMuted}
                        keyboardType="numeric"
                        returnKeyType="next"
                        blurOnSubmit={false}
                        maxLength={10}
                        value={formatDateField(exportFromDate)}
                        onChangeText={(t) =>
                          handleDateChange(t, setExportFromDate, exportToRef)
                        }
                        onSubmitEditing={() => exportToRef.current?.focus()}
                      />
                    </View>
                    <View style={styles.halfInput}>
                      <TextInput
                        ref={exportToRef}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.card,
                            color: theme.text,
                            borderColor: theme.border,
                            marginBottom: 4,
                          },
                        ]}
                        placeholder="Bis TT.MM.JJJJ"
                        placeholderTextColor={theme.textMuted}
                        keyboardType="numeric"
                        returnKeyType="done"
                        maxLength={10}
                        value={formatDateField(exportToDate)}
                        onChangeText={(t) =>
                          handleDateChange(t, setExportToDate, null)
                        }
                      />
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.rangeStatusText,
                      {
                        color: exportRangeStatus.invalid
                          ? theme.danger
                          : theme.textSecondary,
                      },
                    ]}
                  >
                    {exportRangeStatus.message}
                  </Text>

                  <View style={styles.actionPairRow}>
                    <TouchableOpacity
                      onPress={handleSaveExcelDirectly}
                      disabled={isExporting}
                      style={[
                        styles.compactBtn,
                        styles.flexBtn,
                        { backgroundColor: theme.accent },
                      ]}
                    >
                      <Text numberOfLines={1} style={styles.compactBtnText}>
                        {isExporting ? 'Speichere...' : 'Speichern'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleShareExcel}
                      disabled={isExporting}
                      style={[
                        styles.compactBtn,
                        styles.flexBtn,
                        { backgroundColor: theme.primary },
                      ]}
                    >
                      <Text numberOfLines={1} style={styles.compactBtnText}>
                        {isExporting ? 'Teile...' : 'Teilen'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* 3. BACKUP */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    BACKUP (.JSON)
                  </Text>
                  <View style={styles.actionPairRow}>
                    <TouchableOpacity
                      onPress={handleCreateBackup}
                      disabled={isBackupBusy}
                      style={[
                        styles.compactBtn,
                        styles.flexBtn,
                        { backgroundColor: theme.primary },
                      ]}
                    >
                      <Text numberOfLines={1} style={styles.compactBtnText}>
                        {isBackupBusy ? 'Sichere...' : 'Backup erstellen'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleRestoreBackup}
                      disabled={isBackupBusy}
                      style={[
                        styles.compactBtn,
                        styles.flexBtn,
                        { backgroundColor: theme.accent },
                      ]}
                    >
                      <Text numberOfLines={1} style={styles.compactBtnText}>
                        {isBackupBusy ? 'Lade...' : 'Wiederherstellen'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* 4. BENUTZERHANDBUCH (EINKLAPPBAR) */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <TouchableOpacity
                    onPress={toggleManualSection}
                    activeOpacity={0.75}
                    style={styles.accordionHeader}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.boxTitle,
                          { color: theme.primary, marginBottom: 2 },
                        ]}
                      >
                        BENUTZERHANDBUCH
                      </Text>
                      <Text
                        style={[
                          styles.compactHint,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {manualExpanded
                          ? 'Tippen zum Einklappen'
                          : 'Bedienung, Eingaben, Export & Backup anzeigen'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.expandChevron,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {manualExpanded ? '▲' : '▼'}
                    </Text>
                  </TouchableOpacity>

                  {manualExpanded ? (
                    <View style={styles.manualBody}>
                      <Text
                        style={[styles.guideSubHeading, { color: theme.text }]}
                      >
                        1. Liste, Suche & Details
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Einträge sind nach Datum absteigend sortiert. Jede Karte zeigt links Logo, Airline und Flugnummer, in der Mitte das Datum und rechts die Differenz (HH:MM) bzw. „—“ bei fehlenden Zeiten.
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Durch Tippen auf eine Karte klappen E-Mail-Empfang, Ankunft, Abflug sowie Zusatzinfos auf. Dort kannst du den Eintrag bearbeiten, duplizieren oder löschen.
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Die Suche oben filtert live nach allen Feldern und Zusatzinfos; mit „✕“ wird das Suchfeld geleert.
                      </Text>

                      <Text
                        style={[styles.guideSubHeading, { color: theme.text }]}
                      >
                        2. Einträge anlegen, duplizieren & bearbeiten
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Über „+“ unten rechts legst du neue Einträge an. Datum (8 Ziffern) und Uhrzeit (4 Ziffern) werden automatisch formatiert; bereits genutzte Airlines erscheinen als Vorschlag.
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Mit „Duplizieren“ übernimmst du vorhandene Angaben in einen neuen Eintrag, um z. B. nur Datum oder Zeiten anzupassen.
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Unter „Zusatzinfo“ lassen sich über „+ Feld hinzufügen“ beliebige Zusatzfelder ergänzen und über „✕“ entfernen. Ungültige Eingaben oder eine Ankunft vor dem E-Mail-Empfang werden oben im Formular als Hinweis angezeigt.
                      </Text>

                      <Text
                        style={[styles.guideSubHeading, { color: theme.text }]}
                      >
                        3. Excel-Export (.xlsx) & Zeitraumfilter
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Optional kannst du „Von“ und/oder „Bis“ angeben, um nur Einträge innerhalb eines Zeitraums zu exportieren.
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Mit „Speichern“ legst du die .xlsx-Datei im gewählten Ordner ab, mit „Teilen“ versendest oder öffnest du sie über andere Apps.
                      </Text>

                      <Text
                        style={[styles.guideSubHeading, { color: theme.text }]}
                      >
                        4. Backup (.json), Design & Datenbank
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • „Backup erstellen“ sichert Einträge und Design als JSON-Datei; „Wiederherstellen“ lädt ein Backup nach Bestätigung.
                      </Text>
                      <Text
                        style={[
                          styles.guideText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        • Der Dunkelmodus schaltet das Farbschema um. „Datenbank leeren“ löscht nach Sicherheitsabfrage alle Einträge.
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* 5. ENTWICKLER & DATENBANK LEEREN */}
                <View
                  style={[
                    styles.box,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.boxTitle, { color: theme.primary }]}>
                    ENTWICKLER
                  </Text>
                  <Text style={[styles.devText, { color: theme.text }]}>
                    Özgür Cetin · ozgur.cetin@web.de
                  </Text>

                  <TouchableOpacity
                    onPress={handleResetDatabase}
                    style={[styles.resetBtn, { borderColor: theme.danger }]}
                  >
                    <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 13.5 }}>
                      Datenbank leeren
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 76,
    width: '100%',
    overflow: 'hidden',
  },
  bannerSlot: {
    width: '100%',
    height: '100%',
  },
  headerBanner: {
    width: '100%',
    height: '100%',
  },
  headerBgImage: {
    width: '100%',
    height: '100%',
  },
  headerOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  topBar: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchWrapper: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  gearBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  gearIcon: { fontSize: 18 },
  searchIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 14,
  },
  clearSearchBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  clearSearchText: {
    fontSize: 13,
    fontWeight: '800',
  },
  countText: { fontSize: 12, fontWeight: '600', marginTop: 8 },
  listContent: { padding: 16, paddingBottom: 100 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  oneLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  logoBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  airlineLogo: {
    width: 22,
    height: 22,
  },
  fallbackPlaneIcon: {
    fontSize: 13,
  },
  oneLineTitle: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '800',
    flex: 1,
  },
  oneLineDate: {
    width: 78,
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  oneLineDiffBadge: {
    width: 56,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oneLineDiffText: {
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  expandChevron: { fontSize: 11, fontWeight: '800' },
  expandedSection: {
    marginTop: 6,
  },
  divider: { borderBottomWidth: 1, marginVertical: 10 },
  metaBlock: { gap: 6 },
  alignedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  extraDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  rowLabel: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  rowValue: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  extraDetailValue: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  bold: { fontWeight: '700' },
  subBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 6,
  },
  subText: { fontSize: 13 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12.5 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
  },
  fabPlus: { color: '#FFFFFF', fontSize: 30, lineHeight: 32 },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', marginBottom: 6 },
  emptySub: { fontSize: 13, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    height: '90%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  cancelText: { fontSize: 15, fontWeight: '700' },
  warningBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    gap: 4,
  },
  warningText: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 6,
  },
  miniLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  rangeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  clearRangeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  rangeStatusText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 6,
  },
  multilineInput: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 19,
    marginBottom: 6,
  },
  suggestionBox: {
    borderWidth: 1,
    borderRadius: 10,
    marginTop: 2,
    marginBottom: 6,
    overflow: 'hidden',
  },
  suggestionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  suggestionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  suggestionLogo: {
    width: 20,
    height: 20,
  },
  suggestionEmoji: {
    fontSize: 14,
  },
  suggestionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  suggestionHint: {
    fontSize: 12,
    fontWeight: '700',
  },
  twoCol: { flexDirection: 'row', gap: 8 },
  halfInput: { flex: 1 },
  calcBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 2,
  },
  calcValue: { fontSize: 18, fontWeight: '800' },
  extraHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 8,
  },
  addExtraBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addExtraBtnText: { fontSize: 12, fontWeight: '700' },
  extraRowCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  extraTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  extraLabelInput: { flex: 1, marginBottom: 0 },
  removeBtn: {
    width: 36,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  settingsScrollContent: {
    paddingBottom: 24,
  },
  actionPairRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  flexBtn: {
    flex: 1,
  },
  compactBtn: {
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  compactBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  saveBtn: {
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 32,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  box: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  boxTitle: { fontSize: 11.5, fontWeight: '800', marginBottom: 6 },
  compactHint: {
    fontSize: 12,
    lineHeight: 16,
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  manualBody: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.25)',
  },
  guideSubHeading: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 3,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  switchLabel: { fontSize: 14.5, fontWeight: '700' },
  guideText: { fontSize: 12.5, lineHeight: 18, marginBottom: 5 },
  devText: { fontSize: 13, marginBottom: 10 },
  resetBtn: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
