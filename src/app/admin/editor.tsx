'use client';
import {useState,useRef,useEffect,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {X} from 'lucide-react';
import {update} from './actions';

export function Editor({title,back,article,reset,children,list}:{list:boolean;title:string;back:string;article:boolean;reset:boolean;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  const router=useRouter();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [dirty,setDirty]=useState(false);
  useEffect(()=>{ref.current?.showModal()},[]);
  function close(){
    if(!busy && (!dirty||confirm('放弃未保存的更改？'))) router.replace(back);
  }
  return <dialog className="ops-editor" ref={ref} onCancel={e=>{e.preventDefault();close()}}>
    <form onChange={()=>{setDirty(true);setError('')}} onSubmit={async e=>{
      e.preventDefault();
      const submitter=(e.nativeEvent as SubmitEvent).submitter;
      if(!submitter || busy || list) return;
      const form=new FormData(e.currentTarget,submitter);
      if(form.get('intent')==='reset'&&!confirm('恢复原始资料并替换当前编辑内容？')) return;
      setBusy(true);
      try{
        const message=await update(form);
        if(message){setError(message);setBusy(false);return}
        router.replace(back+'&done=1');router.refresh();
      }catch{setError('保存失败，请检查本地服务后重试');setBusy(false)}
    }}>
      <button hidden type="submit" disabled aria-hidden="true"/>
      <div className="ops-line"><h2>{title}</h2><button type="button" aria-label="关闭" onClick={close}><X size={20}/></button></div>
      <div className="ops-fields">{children}</div>
      {error&&<div role="alert">{error}</div>}
      {!list&&<div className="ops-buttons">
        {reset&&<button name="intent" value="reset" formNoValidate disabled={busy}>恢复原始资料</button>}
        <button type="button" onClick={close}>取消</button>
        {article&&<button className="secondary" name="intent" value="draft" disabled={busy}>保存为草稿</button>}
        <button className="solid" name="intent" value="save" disabled={busy}>{busy?'保存中…':article?'发布文章':'保存更改'}</button>
      </div>}
    </form>
  </dialog>
}
