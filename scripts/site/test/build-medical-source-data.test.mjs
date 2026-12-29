import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, assertAllowlist } from '../build-medical-source-data.mjs';

async function fixtureDirectory() {
  const root = await mkdtemp(join(tmpdir(), 'medical-source-publication-'));
  const input = join(root, 'input');
  const output = join(root, 'output');
  await mkdir(input);
  return { root, input, output };
}

const approvedSource = {
  source_id: 'fda',
  source_site: 'www.fda.gov',
  hostnames: ['fda.gov'],
  display_name: 'FDA',
  official_url: 'https://www.fda.gov/animal-veterinary?ref=discard-this',
  evidence: {
    name: 'Open government data license',
    url: 'https://www.fda.gov/about-fda/website-policies?ref=discard-this',
    verified_at: '2026-12-18',
    permissions: ['public_display', 'redistribution'],
    restrictions: ['Keep source attribution'],
  },
  public_fields: ['display_name', 'official_url', 'record_count', 'record_type_counts', 'last_observed_at'],
};

test('medical source publication exports only allowlisted source aggregates', async t => {
  const { root, input, output } = await fixtureDirectory();
  t.after(() => rm(root, { recursive: true, force: true }));
  const rows = [
    {
      clean_id: 'source-approved-1',
      record_type: 'guide',
      name: 'Private name should not be published',
      source_site: 'www.fda.gov',
      source_url: 'https://www.fda.gov/animal-veterinary/guidance?email=private@example.test',
      observed_at: '2026-12-17T10:00:00.000Z',
      fields: { contact: '555-555-5555' },
      excerpt: 'Record text should not be published',
    },
    {
      clean_id: 'source-unapproved-1',
      record_type: 'guide',
      source_site: 'private.example',
      source_url: 'https://private.example/page',
      observed_at: '2026-12-18T10:00:00.000Z',
    },
  ];
  await writeFile(join(input, 'records-data.jsonl'), rows.map(row => JSON.stringify(row)).join('\n') + '\n');
  await writeFile(join(input, 'records-structural.jsonl'), '');
  await writeFile(join(input, 'records-structural.jsonl.part-000001.jsonl'), '');
  const allowlist = join(root, 'allowlist.json');
  const reportPath = join(root, 'report.json');
  await writeFile(allowlist, JSON.stringify({ schemaVersion: 1, sources: [approvedSource] }));

  const report = await build({ input, output, allowlist, report: reportPath });
  const sources = JSON.parse(await readFile(join(output, 'sources.json'), 'utf8'));
  const exported = JSON.stringify(sources);

  assert.equal(report.inputRows, 2);
  assert.equal(report.acceptedRows, 1);
  assert.equal(report.excludedRows, 1);
  assert.equal(report.publishedRecordRows, 0);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].sourceId, 'fda');
  assert.equal(sources[0].recordCount, 1);
  assert.deepEqual(sources[0].recordTypeCounts, { guide: 1 });
  assert.equal(sources[0].officialUrl, 'https://www.fda.gov/animal-veterinary');
  assert.equal(sources[0].license.url, 'https://www.fda.gov/about-fda/website-policies');
  assert.equal(exported.includes('Private name'), false);
  assert.equal(exported.includes('private@example.test'), false);
  assert.equal(exported.includes('555-555-5555'), false);
  assert.equal(exported.includes('Record text should not be published'), false);
  assert.equal((JSON.parse(await readFile(reportPath, 'utf8'))).excludedByReason.unallowlisted_or_ambiguous_source, 1);
});

test('empty allowlist produces no source or record publication', async t => {
  const { root, input, output } = await fixtureDirectory();
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(input, 'records-data.jsonl'), `${JSON.stringify({ source_site: 'www.fda.gov' })}\n`);
  await writeFile(join(input, 'records-structural.jsonl'), '');
  await writeFile(join(input, 'records-structural.jsonl.part-000001.jsonl'), '');
  const allowlist = join(root, 'allowlist.json');
  await writeFile(allowlist, JSON.stringify({ schemaVersion: 1, sources: [] }));

  const report = await build({ input, output, allowlist, report: '' });
  const sources = JSON.parse(await readFile(join(output, 'sources.json'), 'utf8'));

  assert.equal(report.publicSources, 0);
  assert.equal(report.acceptedRows, 0);
  assert.equal(report.publishedRecordRows, 0);
  assert.deepEqual(sources, []);
});

test('allowlist entries without public redistribution evidence are rejected', () => {
  assert.throws(() => assertAllowlist({
    schemaVersion: 1,
    sources: [{ ...approvedSource, evidence: { ...approvedSource.evidence, permissions: ['public_display'] } }],
  }), /Public display and redistribution permissions are required/);
});
