import type { Metadata } from 'next';
import Prototype from '@/prototype/app';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: '交互演示 · 宠医信源',
  description: '体验宠医信源的宠物医院目录交互演示。页面中的医生和服务资料为模拟数据。',
  path: '/demo',
  indexable: true,
});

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
