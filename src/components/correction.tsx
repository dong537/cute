'use client';
import { useState, useRef } from 'react';
import { Copy, X, MessageSquareText } from 'lucide-react';
export function Correction({
  id,
  name,
  urls,
}: {
  id: string;
  name: string;
  urls: string[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [field, setField] = useState('地址'),
    [note, setNote] = useState(''),
    [proof, setProof] = useState(''),
    [status, setStatus] = useState('');
  const draft = [
    '机构名称 ' + name,
    '资料编号 ' + id,
    '来源页面 ' + urls.join('、'),
    '错误字段 ' + field,
    '更正内容 ' + note,
    '核实依据 ' + proof,
  ].join('\n');
  return (
    <>
      <button className="correct" onClick={() => dialog.current?.showModal()}>
        <MessageSquareText size={16} />
        整理纠错信息
      </button>
      <dialog className="saved-modal" ref={dialog}>
        <div>
          <div className="line">
            <h2>纠错草稿</h2>
            <button aria-label="关闭" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          <p>{name} · 仅供复制，本站暂不接收提交。请勿填写个人隐私信息。</p>
          <form
            className="correction"
            onChange={() => setStatus('')}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await navigator.clipboard.writeText(draft);
                setStatus('已复制，含资料编号和原始链接');
              } catch {
                setStatus('请手动复制下方内容');
              }
            }}
          >
            <label>
              错误字段
              <select value={field} onChange={(e) => setField(e.target.value)}>
                {[
                  '地址',
                  '机构名称',
                  '营业时间',
                  '服务范围',
                  '原始链接',
                  '其他',
                ].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label>
              更正内容
              <textarea
                required
                maxLength={600}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <label>
              核实依据
              <input
                required
                value={proof}
                onChange={(e) => setProof(e.target.value)}
                placeholder="公开网页链接或核实说明"
              />
            </label>
            <button className="go">
              <Copy size={16} />
              复制纠错草稿
            </button>
            <p role="status">{status}</p>
            {status.startsWith('请') && (
              <textarea readOnly value={draft} aria-label="完整草稿" />
            )}
          </form>
        </div>
      </dialog>
    </>
  );
}
