import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface MedicalPublicSource {
  sourceId: string;
  sourceSite: string;
  displayName?: string;
  officialUrl?: string;
  recordCount?: number;
  recordTypeCounts?: Record<string, number>;
  lastObservedAt?: string;
  license: {
    name: string;
    url: string;
    verifiedAt: string;
    permissions: string[];
    restrictions: string[];
  };
}

interface MedicalSourcesDocument {
  schemaVersion: 1;
  sources: MedicalPublicSource[];
}

const sourcesPath = join(process.cwd(), 'data', 'published-medical', 'sources.json');

export async function getPublicMedicalSources(): Promise<MedicalPublicSource[]> {
  let contents: string;
  try {
    contents = await readFile(sourcesPath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }

  const document = JSON.parse(contents) as MedicalSourcesDocument;
  if (document.schemaVersion !== 1 || !Array.isArray(document.sources)) {
    throw new Error('Published medical source data has an unsupported schema');
  }
  for (const source of document.sources) {
    if (!source.sourceId || !source.sourceSite || !source.license?.url || !source.license?.verifiedAt) {
      throw new Error('Published medical source data is missing required license provenance');
    }
    if (source.recordCount !== undefined && (!Number.isSafeInteger(source.recordCount) || source.recordCount < 0)) {
      throw new Error(`Published medical source has an invalid record count: ${source.sourceId}`);
    }
  }
  return document.sources;
}
