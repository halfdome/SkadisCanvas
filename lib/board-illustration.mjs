import {hasSpacers,isPictureBoard,chooseBoardDesign,spacerDefaults} from './board-designs.mjs';
import {spacerFeet,spacerSlots} from './spacer-layout.mjs';
import {tileOutline,maxCornerRadius} from './corners.mjs';

// Keep the active example in sync with the editor, including mounting options.
export function guideBoardConfig(config,style){
  if(style===config.boardDesign)return config;
  return {...chooseBoardDesign(config,style),knockout:false,mountSpacers:false,mountHoles:false};
}

// A fixed-size sample keeps the curve legible at sidebar scale. Use the
// actual outline generator on both faces, including its square-corner case.
export function boardExample(c){
  const picture=isPictureBoard(c),spacers=hasSpacers(c);
  const radius=Number.isFinite(c.cornerRadius)&&c.cornerRadius>=0&&c.cornerRadius<=maxCornerRadius?c.cornerRadius:null;
  const spacerHeight=Number.isFinite(c.spacerHeight)&&c.spacerHeight>=2&&c.spacerHeight<=40
    ?c.spacerHeight:spacerDefaults.spacerHeight;
  const spacerDiameter=Number.isFinite(c.spacerDiameter)&&c.spacerDiameter>=10&&c.spacerDiameter<=20
    ?c.spacerDiameter:spacerDefaults.spacerDiameter;
  const sample={width:160,height:100,cornerRadius:radius??0,spacerDiameter};
  const outline=tileOutline(sample);
  const feet=spacerFeet(sample);
  const mounts=picture?!!c.mountHoles:spacers;
  const slots=spacers&&!picture?spacerSlots(sample):[];
  if(!picture&&!spacers){
    for(let y=10;y<100;y+=20){
      for(let x=y%40===10?10:30;x<160;x+=40)slots.push([x,y]);
    }
  }
  // The body is centered on z=0. Project each leg from the rear face to its tip.
  const base=-2.5,tip=base-spacerHeight;
  const legs=spacers?feet.map(([x,y])=>({
    x,y,ring:Array.from({length:36},(_,i)=>[
      x+spacerDiameter/2*Math.cos(i*Math.PI/18),y+spacerDiameter/2*Math.sin(i*Math.PI/18)
    ])
  })):[];
  return {picture,spacers,radius,outline,feet,slots,mounts,legs,tip,base,spacerDiameter};
}

const front=.45,back=Math.PI-front;
export function turnAngle(ms,spacers=false){
  // Start spacer edits at the beginning of the rear hold, with all four corners visible.
  if(spacers)ms+=2550;
  // Ease between two held views, giving time to inspect both faces.
  const t=ms%7200,elapsed=t<=3600?t:7200-t;
  const p=Math.max(0,Math.min(1,(elapsed-1050)/1500));
  return front+(back-front)*p*p*(3-2*p);
}

function artwork(ctx){
  ctx.fillStyle='#f1e5cd';
  ctx.fillRect(0,0,160,100);
  ctx.fillStyle='#eaa13b';
  ctx.beginPath();ctx.arc(117,27,15,0,2*Math.PI);ctx.fill();
  const waves=[
    ['#aa5237','M-1 49 C12 37 26 45 39 37 Q49 33 55 42 L70 61 L15 66 L59 56 L51 46 C45 39 37 49 22 47 Q10 46 -1 52 Z'],
    ['#304f4a','M-1 66 C55 49 72 81 123 63 Q148 54 161 62 V101 H-1 Z'],
    ['#e9a03c','M-1 78 C59 60 83 98 139 72 Q150 67 161 73 V101 H-1 Z'],
    ['#304f4a','M-1 89 C55 70 81 102 135 85 Q148 80 161 86 V101 H-1 Z'],
    ['#a75239','M-1 95 C47 78 71 110 129 94 Q145 88 161 93 V101 H-1 Z']
  ];
  for(const [color,path] of waves){ctx.fillStyle=color;ctx.fill(new Path2D(path));}
}

function polygon(points){
  const path=new Path2D();
  for(const [x,y] of points)path.lineTo(x,y);
  path.closePath();
  return path;
}

// The silhouette of an extruded convex profile is the hull of the two
// projected ends. It stays solid even when the faces turn exactly edge-on.
function silhouette(ring,project,z0,z1){
  const points=ring.flatMap(([x,y])=>[project(x,y,z0),project(x,y,z1)])
    .sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  function half(list){
    const out=[];
    for(const p of list){
      while(out.length>=2){
        const a=out.at(-2),b=out.at(-1);
        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();return out;
  }
  return polygon([...half(points),...half(points.reverse())]);
}

export function drawBoard(ctx,model,angle){
  const {outline,feet,slots,spacers,mounts,base,tip,spacerDiameter}=model;
  const cos=Math.cos(angle),sin=Math.sin(angle),pitch=.21,scale=2.07;
  const a=scale*cos,b=-scale*Math.sin(pitch)*sin,d=scale*Math.cos(pitch);
  const project=(x,y,z)=>[240+a*(x-80)+scale*sin*z,140+b*(x-80)+d*(y-50)+scale*Math.sin(pitch)*cos*z];
  const rear=cos<0,near=rear?-2.5:2.5;
  const plane=z=>new DOMMatrix([a,b,0,d,...project(0,0,z)]);
  const shape=(path,z)=>{
    const result=new Path2D();result.addPath(path,plane(z));return result;
  };
  ctx.setTransform(ctx.canvas.width/480,0,0,ctx.canvas.height/304,0,0);
  ctx.clearRect(0,0,480,304);
  ctx.save();
  ctx.translate(240,282);ctx.scale(60+163*Math.abs(cos),12);
  const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,'#23433926');shadow.addColorStop(1,'#23433900');
  ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();

  function bore(x,y,z,end,slot=false){
    const path=new Path2D();
    if(slot)path.roundRect(x-2.5,y-7.5,5,15,2.5);
    else path.arc(x,y,2.5,0,Math.PI*2);
    ctx.save();
    ctx.clip(shape(path,z));
    ctx.fillStyle=slot?'#789388':'#425e54';ctx.fillRect(0,0,480,304);
    if(end!==null){
      ctx.clip(shape(path,end));
      ctx.clearRect(0,0,480,304);
    }
    ctx.restore();
  }
  function legs(){
    for(const {x,y,ring} of model.legs){
      const [cx,cy]=project(x,y,(base+tip)/2);
      const r=scale*spacerDiameter/2;
      const gradient=ctx.createLinearGradient(cx,cy-r,cx,cy+r);
      gradient.addColorStop(0,'#d5e3da');gradient.addColorStop(.5,'#a2bbae');gradient.addColorStop(1,'#6c8479');
      ctx.fillStyle=gradient;ctx.fill(silhouette(ring,project,tip,base));
      if(rear){
        ctx.fillStyle='#829e90';ctx.fill(shape(polygon(ring),tip));
        bore(x,y,tip,mounts?-base:null);
      }
    }
  }
  if(spacers&&!rear)legs();
  const edge=ctx.createLinearGradient(0,25,0,255);
  edge.addColorStop(0,'#b9cec1');edge.addColorStop(1,'#678478');
  ctx.fillStyle=edge;ctx.fill(silhouette(outline,project,-2.5,2.5));
  if(Math.abs(cos)>.001){
    const face=shape(polygon(outline),near);
    ctx.save();ctx.clip(face);
    if(rear){
      ctx.fillStyle='#b1c7ba';ctx.fillRect(0,0,480,304);
      for(const {ring} of model.legs){
        ctx.save();
        ctx.shadowColor='#25453888';ctx.shadowBlur=12;
        ctx.fillStyle='#8da698';ctx.fill(shape(polygon(ring),base));
        ctx.restore();
      }
    }else{
      ctx.save();
      ctx.transform(a,b,0,d,...project(0,0,near));
      artwork(ctx);ctx.restore();
    }
    ctx.fillStyle='rgba(30,59,53,'+(.27*(1-Math.abs(cos)))+')';
    ctx.fillRect(0,0,480,304);
    for(const [x,y] of slots)bore(x,y,near,-near,true);
    if(mounts&&(!rear||!spacers))for(const [x,y] of feet)bore(x,y,near,spacers?tip:-near);
    ctx.restore();
    ctx.strokeStyle=rear?'#42675a99':'#344e4540';ctx.lineWidth=rear?1.8:1.2;ctx.stroke(face);
  }
  if(spacers&&rear)legs();
}
