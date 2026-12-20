import {useEffect,useState} from 'react';
import Play from 'lucide-react/icons/play';
import Square from 'lucide-react/icons/square';

export default function AnimatedExample({asset,name,alt,width,height,children}){
  const [playing,setPlaying]=useState(false);
  useEffect(()=>{
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setPlaying(!motion.matches);
    update();
    motion.addEventListener('change',update);
    return ()=>motion.removeEventListener('change',update);
  },[]);
  const label=(playing?'Stop ':'Play ')+name+' animation';
  const Icon=playing?Square:Play;
  return <div className="animated-example">
    {children?children(playing):<img width={width} height={height} loading="lazy" alt={alt}
      src={'/designs/'+asset+(playing?'.gif':'.png')}/>}
    <button type="button" aria-label={label} title={label} onClick={()=>setPlaying(value=>!value)}>
      <Icon size={14} fill="currentColor" aria-hidden="true"/>
    </button>
  </div>;
}
