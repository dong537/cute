import Prototype from '@/prototype/app';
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
