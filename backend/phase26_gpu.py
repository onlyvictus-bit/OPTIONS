"""Browser renderer parity, context recovery and isolated sparse upload microbenchmark."""
import json, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

WORK=Path(__file__).resolve().parent
LMF=WORK.parent
OUT=WORK.parent/'outputs/phase26'

SCRIPT=r"""async () => {
  const assert=(b,msg)=>{if(!b)throw Error(msg)};
  const style={bid:[0,1,0],bidSoft:[0,.5,0],ask:[1,0,0],askSoft:[.5,0,0],
    mode:'sides',min:1,max:100,opacity:1};
  const lut=Uint8Array.from({length:1024},(_,i)=>i%4===3?255:Math.floor(i/4));
  const box={t0:0,t1:1,p0:0,p1:1};
  const canvas=()=>document.createElement('canvas');
  const boot=async(c,inc)=>{
    const r=H.heatRenderer(c,inc);
    assert(r.kind==='webgl2','no WebGL2');
    r.setLut(lut);
    for(let i=0;i<300 && r.pending;i++){
      r.draw(box,style); await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert(!r.pending,'link timeout');
    return r;
  };
  let original=await boot(canvas(),false);
  let candidate=await boot(canvas(),true);
  const gl=candidate.gl;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable';
  let seen=0,n=0;
  const pixels=(r,w,h)=>{
    const g=r.gl;
    r.resize(w,h,1);
    r.draw(box,style);
    const b=new Uint8Array(w*h*4);
    g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,b);
    const code=g.getError();assert(code===g.NO_ERROR,'WebGL error '+code+' '+(r===original?'full':'dirty'));
    assert(g.getParameter(g.UNPACK_ROW_LENGTH)===0,'unpack state');
    assert(b.some(v=>v!==0),'blank frame');
    return b;
  };
  let w=77,h=41;
  let grid=Float32Array.from({length:w*h*2+4},(_,i)=>i%47+1).subarray(4);
  let score=new Float32Array(w*h).fill(.25);
  function compare(slot,scored){
    style.mode=scored?'size':'sides';
    for(const r of [original,candidate]) r.uploadSlot(slot,grid,w,h,box,scored?score:null);
    const x=pixels(original,w,h),y=pixels(candidate,w,h);
    assert(x.every((v,i)=>v===y[i]),'pixel mismatch '+n);
    n++;seen+=x.length;
    return x;
  }
  const before=compare('a',false);
  grid[1]=97;
  assert(compare('a',false).some((v,i)=>v!==before[i]),'grid edit invisible');
  compare('a',false);
  compare('a',true);
  const base=compare('a',true);
  score[17*w+4]=.97;score[19*w+9]=.65;
  assert(compare('a',true).some((v,i)=>v!==base[i]),'score edit invisible');
  compare('a',false);compare('a',true);
  grid.fill(55);compare('a',false);
  compare('b',true);compare('a',true);
  for(const r of [original,candidate])r.dropSlot('b');
  [w,h]=[h,w];compare('a',false);
  const lose=gl.getExtension('WEBGL_lose_context');
  assert(lose,'context extension');
  await new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(Error('restore timeout')),5000);
    const c=candidate.canvas;
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>lose.restoreContext(),70)},{once:true});
    c.addEventListener('webglcontextrestored',()=>{clearTimeout(t);resolve()},{once:true});
    lose.loseContext();
  });
  const priorError=gl.getError();
  assert(priorError===gl.NO_ERROR || priorError===gl.CONTEXT_LOST_WEBGL,'restore error '+priorError);
  candidate=await boot(candidate.canvas,true);
  // A software backend can also lose its reference context during the reset.
  if(original.gl.isContextLost())original=await boot(canvas(),false);
  compare('a',false);
  const fallback=canvas(),get=fallback.getContext.bind(fallback);
  fallback.getContext=(k,o)=>k==='webgl2'?null:get(k,o);
  const cpu=H.heatRenderer(fallback,true);
  cpu.resize(w,h,1);cpu.setLut(lut);cpu.upload(grid,w,h,box);cpu.draw(box,style);
  assert(cpu.canvas.getContext('2d').getImageData(0,0,w,h).data.some(v=>v),'blank 2d fallback');
  w=512; h=400;
  grid=new Float32Array(w*h*2).fill(1);
  function bench(r){
    const g=r.gl;
    let bytes=0,full=0,sub=0;
    const image=g.texImage2D.bind(g),partial=g.texSubImage2D.bind(g);
    g.texImage2D=(...a)=>{if(a[2]===g.RG32F){bytes+=a[3]*a[4]*8;full++}return image(...a)};
    g.texSubImage2D=(...a)=>{bytes+=a[4]*a[5]*8;sub++;return partial(...a)};
    r.uploadSlot('bench',grid,w,h,box,null);
    const times=[];
    for(let i=0;i<100;i++){
      for(let y=0;y<h;y++)grid[(y*w+i)*2]++;
      const t=performance.now();
      r.uploadSlot('bench',grid,w,h,box,null);
      times.push(performance.now()-t);
    }
    delete g.texImage2D; delete g.texSubImage2D;
    times.sort((a,b)=>a-b);
    return {bytes,full,sub,p50_ms:times[49],p95_ms:times[94],p99_ms:times[98]};
  }
  const full=bench(original); grid.fill(1);const dirty=bench(candidate);
  assert(full.sub===0 && dirty.sub===100 && dirty.bytes<full.bytes,'upload accounting');
  const x=pixels(original,w,h),y=pixels(candidate,w,h);
  assert(x.every((v,i)=>v===y[i]),'bench mismatch');
  return {renderer,comparisons:n+1,matched_rgba_bytes:seen+x.length,context_restored:true,
    fallback:cpu.kind,full,dirty,transport:'synthetic raster, 512x400, one changing column per iteration'};
}"""

def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        file=Path(tmp)/'heat.js'
        subprocess.run([str(LMF/'node_modules/@esbuild/win32-x64/esbuild.exe'),
            'src/app/heatmap/canvas.ts','--bundle','--global-name=H','--outfile='+str(file)],
            cwd=LMF,check=True)
        b=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=b.new_page(service_workers='block')
        page.route('**/*',lambda r:r.abort())

        page.add_script_tag(path=str(file))
        result=page.evaluate(SCRIPT)
        b.close()
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'gpu.json').write_text(json.dumps(result,indent=2))
    print('PHASE26_GPU_OK',result)
if __name__=='__main__':main()



