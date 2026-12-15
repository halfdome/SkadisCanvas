// Planar, shared-chain simplification. Each vertex removal sweeps a triangle;
// refuse the removal if any other live segment touches/crosses that triangle
// except at its endpoints. This avoids independently smoothing color outlines.
const EPS=1e-9;
const eq=(a,b)=>Math.abs(a[0]-b[0])<EPS&&Math.abs(a[1]-b[1])<EPS;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function dist(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],d=x*x+y*y;if(!d)return len(p,a);const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/d));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);}
function on(p,a,b){return Math.abs(cross(a,b,p))<EPS&&p[0]>=Math.min(a[0],b[0])-EPS&&p[0]<=Math.max(a[0],b[0])+EPS&&p[1]>=Math.min(a[1],b[1])-EPS&&p[1]<=Math.max(a[1],b[1])+EPS;}
function intersects(a,b,c,d){
 const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
 if(((x>EPS&&y<-EPS)||(x<-EPS&&y>EPS))&&((z>EPS&&w<-EPS)||(z<-EPS&&w>EPS)))return true;
 // Shared endpoints alone are legal; collinear overlap and T junctions are not.
 return (on(c,a,b)&&!eq(c,a)&&!eq(c,b))||(on(d,a,b)&&!eq(d,a)&&!eq(d,b))||(on(a,c,d)&&!eq(a,c)&&!eq(a,d))||(on(b,c,d)&&!eq(b,c)&&!eq(b,d))||(eq(a,c)&&eq(b,d))||(eq(a,d)&&eq(b,c));
}
function inTriangle(p,a,b,c){if(Math.abs(cross(a,b,c))<EPS)return false;const x=cross(a,b,p),y=cross(b,c,p),z=cross(c,a,p);return (x>=-EPS&&y>=-EPS&&z>=-EPS)||(x<=EPS&&y<=EPS&&z<=EPS);}
const CELL=4;
const box=points=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const [x,y] of points){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return [Math.floor((x0-EPS)/CELL),Math.floor((y0-EPS)/CELL),Math.floor((x1+EPS)/CELL),Math.floor((y1+EPS)/CELL)];};
class SegmentIndex{
 constructor(){this.map=new Map();}
 keys(a,b){const keys=new Set(),n=Math.max(1,Math.ceil(len(a,b)/CELL));for(let i=0;i<n;i++){const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];const [x0,y0,x1,y1]=box([at(i/n),at((i+1)/n)]);for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)keys.add(x+','+y);}return keys;}
 add(a,b){const segment={a,b,keys:this.keys(a,b)};for(const key of segment.keys){let s=this.map.get(key);if(!s)this.map.set(key,s=new Set());s.add(segment);}return segment;}
 remove(s){for(const key of s.keys){const q=this.map.get(key);q.delete(s);if(!q.size)this.map.delete(key);}}
 clear(a,b,c,ignore){const [x0,y0,x1,y1]=box([a,b,c]);if((x1-x0+1)*(y1-y0+1)>256)return false;const seen=new Set();for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)for(const s of this.map.get(x+','+y)??[]){if(ignore.includes(s)||seen.has(s))continue;seen.add(s);const {a:p,b:q}=s;
  if(intersects(a,c,p,q))return false;
  if((!eq(p,a)&&!eq(p,c)&&inTriangle(p,a,b,c))||(!eq(q,a)&&!eq(q,c)&&inTriangle(q,a,b,c)))return false;
 }return true;}
}
export function fitSharedChains(chains,pixelSizeMm){
 // A one-cell staircase has the same shape at every sampling scale.
 // A fixed millimeter cutoff used to preserve each step on draft rasters.
 const index=new SegmentIndex(),tol=.7,maxWork=2500000;
 let work=0;
 const states=chains.map(chain=>{
  const p=chain.points;const vertices=p.map((point,i)=>({point,i,prev:i-1,next:i+1,live:true,segment:null}));
  for(let i=0;i+1<p.length;i++)vertices[i].segment=index.add(p[i],p[i+1]);
  return {chain,p,v:vertices};
 });
 // Start with the cheapest bends; use several deterministic passes. Keep
 // original samples for the full chord-error bound, not just the last bend.
 for(let pass=0;pass<3;pass++)for(const {chain,p,v} of states){
  if(p.length<4||chain.fixedAll||chain.smallLoop)continue;
  for(let i=1;i<p.length-1;i++){
   const b=v[i];if(!b.live||chain.fixed?.has(i))continue;const a=v[b.prev],c=v[b.next];if(eq(a.point,c.point)||dist(b.point,a.point,c.point)>tol)continue;
   let ok=true;for(let j=a.i+1;j<c.i;j++){if(++work>maxWork||dist(p[j],a.point,c.point)>tol){ok=false;break;}}if(!ok)continue;
   if(!index.clear(a.point,b.point,c.point,[a.segment,b.segment]))continue;
   index.remove(a.segment);index.remove(b.segment);a.segment=index.add(a.point,c.point);a.next=c.i;c.prev=a.i;b.live=false;
  }
 }
 // Add short quadratic fillets only inside verified empty triangles. The
 // tangent points and polyline are common to both colors; no offset seams.
 for(const {chain,p,v} of states){
  if(chain.fixedAll||chain.smallLoop||p.length<4)continue;
  const out=[p[0]];let prev=v[0];
  for(let i=v[0].next;i<p.length-1;i=v[i].next){
   const b=v[i],c=v[b.next],a=prev;const l1=len(a.point,b.point),l2=len(b.point,c.point);
   // Gentle bends can use more of their neighboring segments. Bound the
   // midpoint displacement (r * sin(turn/2) / 2) to a quarter sample.
   const cosine=((b.point[0]-a.point[0])*(c.point[0]-b.point[0])+(b.point[1]-a.point[1])*(c.point[1]-b.point[1]))/(l1*l2);
   const halfSin=Math.sqrt(Math.max(0,(1-cosine)/2));
   const r=Math.min(.48*l1,.48*l2,.5/Math.max(.01,halfSin));let rounded=false;
   if(!chain.fixed?.has(i)&&r>.12&&halfSin>.015&&cosine>-.95){
    const u=b.point.map((x,k)=>x+(a.point[k]-x)*r/l1),w=b.point.map((x,k)=>x+(c.point[k]-x)*r/l2);
    // The swept subtriangle is contained in the current bend triangle. Other
    // geometry is checked before use. Each bend uses less than half an edge.
    if(index.clear(u,b.point,w,[a.segment,b.segment])){
     const steps=Math.max(2,Math.min(12,Math.ceil(Math.sqrt(r*halfSin*pixelSizeMm/.04))));
     let previous=null;for(let j=0;j<=steps;j++){const t=j/steps,s=1-t,q=[s*s*u[0]+2*s*t*b.point[0]+t*t*w[0],s*s*u[1]+2*s*t*b.point[1]+t*t*w[1]];if(previous)index.add(previous,q);out.push(q);previous=q;}rounded=true;
    }
   }
   if(!rounded)out.push(b.point);prev=b;
  }
  out.push(p.at(-1));chain.points=out;
 }
 return chains;
}
