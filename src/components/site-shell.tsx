'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, X, Trash2, ArrowUpRight } from 'lucide-react';
import { useRef, useSyncExternalStore } from 'react';
const key = 'pet-saved-v1';
type Saved = { id: string; name: string };
function subscribe(fn: () => void) {
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
}
function useSaved(): Saved[] {
  const value = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key),
    () => null,
  );
  try {
    return JSON.parse(value || '[]');
  } catch {
    return [];
  }
}
function save(rows: Saved[]) {
  try {
    localStorage.setItem(key, JSON.stringify(rows));
    window.dispatchEvent(new Event('storage'));
  } catch {
    alert('无法保存，请允许浏览器使用本地存储。');
  }
}
export function Favorite({ id, name }: { id: string; name: string }) {
  const rows = useSaved(),
    active = rows.some((r) => r.id === id);
  return (
    <button
      className="favorite"
      title={active ? '取消收藏' : '收藏医院'}
      aria-label={(active ? '取消收藏' : '收藏') + name}
      aria-pressed={active}
      onClick={() =>
        save(active ? rows.filter((r) => r.id !== id) : [{ id, name }, ...rows])
      }
    >
      <Bookmark size={20} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}
export function SiteHeader() {
  const path = usePathname(),
    modal = useRef<HTMLDialogElement>(null),
    saved = useSaved();
  return (
    <header className="top">
      <div className="wrap top-in">
        <Link className="wordmark" href="/">
          <img src="/icon.svg" width="39" height="39" alt="" />
          宠医信源
        </Link>
        <nav>
          {[
            ['/', '医院查询'],
            ['/regions', '地区索引'],
            ['/methodology', '信源说明'],
          ].map(([href, name]) => (
            <Link
              key={href}
              href={href}
              aria-current={
                path === href ||
                (href === '/' && /^\/(articles|merchants)/.test(path))
                  ? 'page'
                  : undefined
              }
            >
              {name}
            </Link>
          ))}
        </nav>
        <button className="saved" onClick={() => modal.current?.showModal()}>
          <Bookmark size={17} />
          我的收藏{saved.length ? ' ' + saved.length : ''}
        </button>
        <dialog
          ref={modal}
          className="saved-modal"
          onClick={(e) => {
            if (e.target === modal.current) modal.current.close();
          }}
        >
          <div>
            <div className="line">
              <h2>我的收藏</h2>
              <button onClick={() => modal.current?.close()} aria-label="关闭">
                <X />
              </button>
            </div>
            <p>收藏仅保存在当前浏览器中。</p>
            {saved.length ? (
              saved.map((r) => (
                <div className="saved-row" key={r.id}>
                  <Link
                    onClick={() => modal.current?.close()}
                    href={'/merchants/' + r.id}
                  >
                    {r.name}
                  </Link>
                  <button
                    aria-label={'移除' + r.name}
                    onClick={() =>
                      save(saved.filter((item) => item.id !== r.id))
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))
            ) : (
              <div className="blank">点击医院旁的书签即可收藏</div>
            )}
          </div>
        </dialog>
      </div>
    </header>
  );
}
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <strong>宠医信源</strong>
        <p>
          资料来自公开页面，可能重复或过期。就诊前请向医院确认资质、服务与接诊时间。
        </p>
        <Link href="/methodology">
          信源说明
          <ArrowUpRight size={15} />
        </Link>
      </div>
    </footer>
  );
}
