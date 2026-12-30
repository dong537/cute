import type { Metadata } from 'next';
import Prototype from '@/prototype/app';
import { robotsMetadata } from '@/lib/seo';

export const metadata: Metadata = {
  title: '交互演示 · 宠医信源',
  robots: robotsMetadata(false),
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <Prototype
      initial={Object.fromEntries(
        Object.entries(params).filter(([, v]) => typeof v === 'string') as [
          string,
          string,
        ][],
      )}
    />
  );
}
