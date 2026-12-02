import { useEffect, useMemo, useState } from 'react';
import { api, getProtectedFile } from '../lib/api';
import { cachedLink, chunkIds, missingIds, nextRefreshIn, rememberMisses } from '../lib/mediaLinks';

export function useProtectedMedia(path){
  const [state,setState]=useState({src:'',error:''});
  useEffect(()=>{
    if(!path){setState({src:'',error:''});return undefined;}
    const controller=new AbortController();let src='';
    setState({src:'',error:''});
    getProtectedFile(path,controller.signal).then(url=>{
      src=url;if(!controller.signal.aborted)setState({src:url,error:''});else URL.revokeObjectURL(url);
    }).catch(e=>{if(!controller.signal.aborted)setState({src:'',error:e.message})});
    return ()=>{controller.abort();if(src)URL.revokeObjectURL(src)};
  },[path]);
  return state;
}

function useSignedLink(path){
  const [state,setState]=useState({src:'',error:''});
  useEffect(()=>{
    if(!path){setState({src:'',error:''});return undefined;}
    let active=true;
    setState({src:'',error:''});
    api(path).then(data=>{
      if(active)setState({src:data?.url||'',error:data?.url?'':'Không tải được chứng từ.'});
    }).catch(error=>{if(active)setState({src:'',error:error.message})});
    return ()=>{active=false};
  },[path]);
  return state;
}

/** One request for many thumbnails. `revision` changes when the photo itself changes, so a replaced image is not stuck in cache. */
export function usePhotoLinks(ids, size='thumb', revision=''){
  const key=[...new Set((ids||[]).filter(Boolean))].join(',');
  const [tick,setTick]=useState(0);
  useEffect(()=>{
    const unique=key?key.split(','):[];
    if(!unique.length)return undefined;
    const controller=new AbortController();
    let timer;
    const schedule=()=>{
      const wait=nextRefreshIn(unique,size,revision);
      if(wait!=null)timer=setTimeout(()=>setTick(value=>value+1),wait);
    };
    const missing=missingIds(unique,size,revision);
    if(!missing.length){schedule();return ()=>clearTimeout(timer);}
    Promise.all(chunkIds(missing,60).map(part=>api(`/media/links?size=${encodeURIComponent(size)}&photos=${part.map(encodeURIComponent).join(',')}`,{signal:controller.signal})))
      .then(pages=>{
        if(controller.signal.aborted)return;
        rememberMisses(missing,pages.flatMap(page=>page?.items||[]),size,revision);
        setTick(value=>value+1);
      })
      .catch(()=>{if(!controller.signal.aborted)timer=setTimeout(()=>setTick(value=>value+1),15000);});
    return ()=>{controller.abort();clearTimeout(timer);};
  },[key,size,revision,tick]);
  return useMemo(()=>{
    const map={};
    if(!key)return map;
    for(const id of key.split(','))map[id]=cachedLink(id,size,revision)||'';
    return map;
  },[key,size,revision,tick]);
}

export function SecurePhoto({photo,src,onPreview,onReplace,onDelete,editable}) {
  const [openError,setOpenError]=useState('');
  async function open(){
    setOpenError('');
    try{
      const page=await api(`/media/links?size=view&photos=${encodeURIComponent(photo.id)}`);
      const url=page.items?.find(item=>item.id===photo.id)?.url;
      if(url)onPreview({src:url,name:photo.originalName||'Ảnh kiểm định'});
      else setOpenError('Không mở được ảnh.');
    }catch(error){setOpenError(error.message)}
  }
  return <div className="secure-photo">
    <button type="button" title="Xem ảnh trong trình duyệt" className="photo-click" onClick={open}>
      {src?<img src={src} alt={photo.originalName||'Ảnh kiểm định'} loading="lazy" decoding="async"/>:<span>{openError||'Đang tải ảnh...'}</span>}
    </button>
    {editable&&<div className="photo-tools">
      <label title="Thay ảnh">Thay<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)onReplace(f);e.target.value=''}}/></label>
      <button type="button" title="Xóa ảnh" onClick={onDelete}>Xóa</button>
    </div>}
    <small>{photo.uploadedBy?.name||'Nhân viên'}</small>
  </div>
}
export function SecureInvoiceViewer({invoice,onClose}) {
  const pdf=invoice.format==='pdf';
  const blob=useProtectedMedia(pdf?`/media/invoices/${invoice.id}`:'');
  const link=useSignedLink(pdf?'':`/media/invoices/${invoice.id}/link`);
  const src=pdf?blob.src:link.src;
  const error=pdf?blob.error:link.error;
  return <div className="media-overlay" onMouseDown={e=>e.target===e.currentTarget&&onClose()} role="dialog" aria-label="Xem hóa đơn bảo dưỡng">
    <button className="media-close" onClick={onClose} aria-label="Đóng">×</button>
    <div className="invoice-overlay-content"><h3>{invoice.originalName||'Chứng từ bảo dưỡng'}</h3>
      {error?<p>{error}</p>:!src?<p>Đang tải chứng từ…</p>:invoice.format==='pdf'?<iframe title="Hóa đơn PDF" src={src}/>:<img src={src} alt="Hóa đơn"/>}
    </div>
  </div>
}
