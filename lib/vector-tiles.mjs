import pc from 'polygon-clipping';

// The vector partition belongs to the installed wall. Clip that same geometry
// for each tile, then transform to the existing y-up, millimeter convention.
const cachedBounds=new WeakMap();
function bounds(poly){let b=cachedBounds.get(poly);if(b)return b;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const [x,y] of poly[0]){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}b=[x0,y0,x1,y1];cachedBounds.set(poly,b);return b;}
export function tileVectorRegions(regions,raster,c,col,row){
 const sx=raster.nx/raster.wallWidth,sy=raster.ny/raster.wallHeight,x0=col*(c.width+c.gap)*sx,y0=row*(c.height+c.gap)*sy,x1=x0+c.width*sx,y1=y0+c.height*sy;
 const rect=[[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]];
 const snap=(v,max)=>Math.abs(v)<1e-8?0:Math.abs(v-max)<1e-8?max:v;
 const result=[];
 for(const {slot,polygons} of regions){
  const clipped=[];
  for(const poly of polygons){const [a,b,d,e]=bounds(poly);if(d<=x0||a>=x1||e<=y0||b>=y1)continue;
   const pieces=a>=x0&&d<=x1&&b>=y0&&e<=y1?[poly]:pc.intersection([poly],[rect]);
   for(const piece of pieces)clipped.push(piece.map(ring=>ring.map(([x,y])=>[snap((x-x0)/sx,c.width),snap((y1-y)/sy,c.height)])));
  }
  if(clipped.length)result.push({slot,polygons:clipped});
 }
 return result;
}

// Use the actual polygon paths for the main preview AND the enlarged tile.
// No image interpolation masquerades as a smooth printable contour.
export function paintVectorRegions(ctx,regions,raster,colors,w,h,viewport){
 const v=viewport??{x:0,y:0,width:raster.wallWidth,height:raster.wallHeight};
 const sx=raster.wallWidth/raster.nx,sy=raster.wallHeight/raster.ny;
 const x=p=>(p*sx-v.x)*w/v.width,y=p=>(p*sy-v.y)*h/v.height;
 const x0=v.x/sx,y0=v.y/sy,x1=(v.x+v.width)/sx,y1=(v.y+v.height)/sy;
 // Adjacent polygons contribute complementary coverage at antialiased
 // edges. Source-over would show the backing through both half-pixels.
 ctx.save();ctx.clearRect(0,0,w,h);ctx.globalCompositeOperation='lighter';
 for(const {slot,polygons} of regions){
  ctx.beginPath();ctx.fillStyle=colors[slot];
  for(const poly of polygons){const [a,b,d,e]=bounds(poly);if(d<=x0||a>=x1||e<=y0||b>=y1)continue;for(const ring of poly){ctx.moveTo(x(ring[0][0]),y(ring[0][1]));for(let i=1;i<ring.length;i++)ctx.lineTo(x(ring[i][0]),y(ring[i][1]));ctx.closePath();}}
  ctx.fill('evenodd');
 }
 ctx.restore();
}
