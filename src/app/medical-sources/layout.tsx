import { Shell } from '@/records/shared';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell page="sources">{children}</Shell>;
}
