#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_ALLOWLIST = join(ROOT, 'scripts/pet-medical-sources/public-sources.json');
const ALLOWED_PUBLIC_FIELDS = new Set([
  'display_name',
  'official_url',
  'record_count',
  'record_type_counts',
  'last_observed_at',
]);
const HOSTNAME = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const SOURCE_ID = /^[a-z0-9][a-z0-9._-]{0,79}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseArguments(argv) {
  const result = { input: '', output: '', allowlist: DEFAULT_ALLOWLIST, report: '' };
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (!['--input-dir', '--output', '--allowlist', '--report'].includes(name)) {
      throw new Error(`Unknown argument: ${name}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${name}`);
    const key = {
      '--input-dir': 'input',
      '--output': 'output',
      '--allowlist': 'allowlist',
      '--report': 'report',
    }[name];
    result[key] = resolve(value);
    index += 1;
  }
  if (!result.input || !result.output) {
    throw new Error('Usage: node build-medical-source-data.mjs --input-dir <cleaned-data> --output <directory> [--allowlist <json>] [--report <json>]');
  }
  return result;
}

function validHttpUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function publicUrl(value) {
  if (!validHttpUrl(value)) return '';
  const url = new URL(value);
  const host = normalizedHost(url.hostname);
  if (host === 'localhost' || !host.includes('.') || /^(?:127\.|10\.|192\.168\.|0\.)/i.test(host)) return '';
  url.search = '';
  url.hash = '';
  return url.href;
}

function normalizedHost(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/^www\./, '');
}

function assertAllowlist(document) {
  if (document?.schemaVersion !== 1 || !Array.isArray(document.sources)) {
    throw new Error('Allowlist must use schemaVersion 1 and contain a sources array');
  }

  const keys = new Map();
  const sources = document.sources.map((entry, index) => {
    const sourceId = String(entry?.source_id ?? '').trim();
    const sourceSite = String(entry?.source_site ?? '').trim().toLowerCase();
    const hostnames = Array.isArray(entry?.hostnames)
      ? entry.hostnames.map(normalizedHost).filter(Boolean)
      : [];
    const evidence = entry?.evidence ?? {};
    const publicFields = Array.isArray(entry?.public_fields) ? entry.public_fields : [];
    const permissions = Array.isArray(evidence?.permissions) ? evidence.permissions : [];

    if (!SOURCE_ID.test(sourceId)) throw new Error(`Invalid source_id at allowlist entry ${index + 1}`);
    if (!HOSTNAME.test(sourceSite) || sourceSite.length > 200) throw new Error(`Invalid source_site for ${sourceId}`);
    if (hostnames.length === 0 || hostnames.some(host => !HOSTNAME.test(host))) {
      throw new Error(`At least one valid hostname is required for ${sourceId}`);
    }
    if (typeof evidence.name !== 'string' || !evidence.name.trim()) {
      throw new Error(`License name is required for ${sourceId}`);
    }
    if (!publicUrl(evidence.url)) throw new Error(`A valid license evidence URL is required for ${sourceId}`);
    if (!DATE.test(evidence.verified_at ?? '') || Number.isNaN(Date.parse(`${evidence.verified_at}T00:00:00Z`))) {
      throw new Error(`A valid license verification date is required for ${sourceId}`);
    }
    if (!permissions.includes('public_display') || !permissions.includes('redistribution')) {
      throw new Error(`Public display and redistribution permissions are required for ${sourceId}`);
    }
    if (publicFields.some(field => !ALLOWED_PUBLIC_FIELDS.has(field))) {
      throw new Error(`Unsupported public field in allowlist entry ${sourceId}`);
    }
    if (new Set(publicFields).size !== publicFields.length) {
      throw new Error(`Duplicate public field in allowlist entry ${sourceId}`);
    }
    if (entry?.official_url && !publicUrl(entry.official_url)) {
      throw new Error(`Invalid official_url for ${sourceId}`);
    }

    const identifiers = new Set([sourceId, sourceSite, ...hostnames.map(normalizedHost)]);
    for (const identifier of identifiers) {
      const key = identifier.toLowerCase();
      const existing = keys.get(key);
      if (existing && existing !== sourceId) throw new Error(`Allowlist identifier is duplicated: ${identifier}`);
      keys.set(key, sourceId);
    }

    return {
      sourceId,
      sourceSite,
      hostnames: [...new Set(hostnames)],
      displayName: typeof entry.display_name === 'string' ? entry.display_name.trim() : '',
      officialUrl: entry.official_url ? publicUrl(entry.official_url) : '',
      publicFields: new Set(publicFields),
      evidence: {
        name: evidence.name.trim(),
        url: publicUrl(evidence.url),
        verifiedAt: evidence.verified_at,
        permissions: [...new Set(permissions)],
        restrictions: Array.isArray(evidence.restrictions)
          ? evidence.restrictions.filter(value => typeof value === 'string').map(value => value.trim()).filter(Boolean)
          : [],
      },
    };
  });

  return sources;
}

function recordIdentifiers(row) {
  const identifiers = new Set();
  const sourceIds = Array.isArray(row?.source_ids) ? row.source_ids : [];
  for (const value of sourceIds) if (typeof value === 'string') identifiers.add(value.toLowerCase());
  if (typeof row?.source_id === 'string') identifiers.add(row.source_id.toLowerCase());
  if (typeof row?.source_site === 'string') identifiers.add(row.source_site.trim().toLowerCase());
  if (typeof row?.source_url === 'string') {
    try {
      identifiers.add(normalizedHost(new URL(row.source_url).hostname));
    } catch {
      // Invalid URLs are ignored as identifiers and will be counted separately when required.
    }
  }
  return identifiers;
}

function matchSource(row, sources) {
  const identifiers = recordIdentifiers(row);
  const matches = sources.filter(source => {
    if (identifiers.has(source.sourceId.toLowerCase()) || identifiers.has(source.sourceSite.toLowerCase())) return true;
    return source.hostnames.some(host => [...identifiers].some(value => value === host || value.endsWith(`.${host}`)));
  });
  return matches.length === 1 ? matches[0] : null;
}

async function readJsonl(path, onRow) {
  const input = createReadStream(path, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    await onRow(line);
  }
}

function recordFiles(inputDirectory) {
  return [
    'records-data.jsonl',
    'records-structural.jsonl',
    'records-structural.jsonl.part-000001.jsonl',
  ].map(name => join(inputDirectory, name));
}

async function countSourceRows(inputDirectory, sources) {
  const counts = new Map(sources.map(source => [source.sourceId, {
    count: 0,
    types: new Map(),
    lastObservedAt: '',
  }]));
  const report = {
    inputRows: 0,
    acceptedRows: 0,
    excludedRows: 0,
    excludedByReason: {
      malformed_json: 0,
      missing_source_identity: 0,
      unallowlisted_or_ambiguous_source: 0,
    },
  };

  for (const path of recordFiles(inputDirectory)) {
    await readJsonl(path, line => {
      report.inputRows += 1;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        report.excludedRows += 1;
        report.excludedByReason.malformed_json += 1;
        return;
      }
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        report.excludedRows += 1;
        report.excludedByReason.malformed_json += 1;
        return;
      }

      const identifiers = recordIdentifiers(row);
      if (identifiers.size === 0) {
        report.excludedRows += 1;
        report.excludedByReason.missing_source_identity += 1;
        return;
      }
      const source = matchSource(row, sources);
      if (!source) {
        report.excludedRows += 1;
        report.excludedByReason.unallowlisted_or_ambiguous_source += 1;
        return;
      }

      report.acceptedRows += 1;
      const count = counts.get(source.sourceId);
      count.count += 1;
      const recordType = typeof row.record_type === 'string' ? row.record_type.trim() : '';
      if (/^[a-z0-9_.-]{1,80}$/i.test(recordType)) count.types.set(recordType, (count.types.get(recordType) ?? 0) + 1);
      const observedAt = typeof row.observed_at === 'string' ? row.observed_at : '';
      const observedTime = Date.parse(observedAt);
      if (observedAt && Number.isFinite(observedTime) && observedTime > Date.parse(count.lastObservedAt || '1970-01-01T00:00:00Z')) {
        count.lastObservedAt = new Date(observedTime).toISOString();
      }
    });
  }
  return { counts, report };
}

function sourceProjection(source, count) {
  const fields = source.publicFields;
  const projection = {
    sourceId: source.sourceId,
    sourceSite: source.sourceSite,
    license: source.evidence,
  };
  if (fields.has('display_name')) projection.displayName = source.displayName;
  if (fields.has('official_url') && source.officialUrl) projection.officialUrl = source.officialUrl;
  if (fields.has('record_count')) projection.recordCount = count.count;
  if (fields.has('record_type_counts')) {
    projection.recordTypeCounts = Object.fromEntries([...count.types.entries()].sort(([a], [b]) => a.localeCompare(b)));
  }
  if (fields.has('last_observed_at') && count.lastObservedAt) projection.lastObservedAt = count.lastObservedAt;
  return projection;
}

async function replaceFile(path, contents) {
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp-${process.pid}`;
  await writeFile(temporaryPath, contents, { encoding: 'utf8', mode: 0o600 });
  await rename(temporaryPath, path);
}

async function build({ input, output, allowlist, report: reportPath }) {
  const document = JSON.parse(await readFile(allowlist, 'utf8'));
  const sources = assertAllowlist(document);
  const { counts, report } = await countSourceRows(input, sources);
  const projectedSources = sources.map(source => sourceProjection(source, counts.get(source.sourceId)));
  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    inputRows: report.inputRows,
    acceptedRows: report.acceptedRows,
    excludedRows: report.excludedRows,
    sources: projectedSources.length,
  };
  const reportDocument = {
    ...report,
    allowlistSources: sources.length,
    publicSources: projectedSources.length,
    publishedRecordRows: 0,
    note: 'This export contains source-level metadata and explicitly permitted aggregates only. Record-level content is not exported.',
  };

  await mkdir(output, { recursive: true });
  await replaceFile(join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await replaceFile(join(output, 'sources.json'), `${JSON.stringify(projectedSources, null, 2)}\n`);
  if (reportPath) await replaceFile(reportPath, `${JSON.stringify(reportDocument, null, 2)}\n`);
  return reportDocument;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build(parseArguments(process.argv.slice(2)))
    .then(report => {
      console.log(JSON.stringify({
        inputRows: report.inputRows,
        acceptedRows: report.acceptedRows,
        excludedRows: report.excludedRows,
        allowlistSources: report.allowlistSources,
        publicSources: report.publicSources,
        publishedRecordRows: report.publishedRecordRows,
      }));
    })
    .catch(error => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}

export { assertAllowlist, build, countSourceRows, matchSource, sourceProjection };
