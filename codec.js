const core = require('./core')
const {unzlibSync,zlibSync} = require('fflate')
const jpeg = require('jpeg-js/lib/decoder')
const limit = 12*1024*1024
function check(w,h){
  if(!(w>0 && h>0 && w<=8192 && h<=8192 && w*h<=4200000)) throw Error('图片超过 420 万像素或尺寸无效')
}
function png(b){
  const v=new DataView(b.buffer,b.byteOffset,b.length)
  const width=v.getUint32(16),height=v.getUint32(20)
  check(width,height)
  const channels=[1,0,3,1,2,0,4][b[25]]
  if(!channels || b[24]!==8 || b[28]) throw Error('仅支持非交错 8 位 PNG')
  const packed=new Uint8Array(b.length)
  let n=0,palette,alpha
  for(let i=8;i+12<=b.length;){
    const len=v.getUint32(i), end=i+8+len
    const type=String.fromCharCode(...b.subarray(i+4,i+8))
    if(end+4>b.length || core.crc32(b.subarray(i+4,end))!==v.getUint32(end)) throw Error('PNG 已损坏')
    const body=b.subarray(i+8,end)
    if(type==='acTL') throw Error('不支持动图')
    if(type==='IDAT'){packed.set(body,n); n+=len}
    if(type==='PLTE') palette=body
    if(type==='tRNS') alpha=body
    if(type==='IEND') break
    i=end+4
  }
  const stride=width*channels+1, size=stride*height
  const raw=unzlibSync(packed.subarray(0,n),{out:new Uint8Array(size+1)})
  if(raw.length!==size) throw Error('PNG 数据异常')
  const data=new Uint8Array(width*height*4)
  for(let y=0,k=0;y<height;y++){
    const f=raw[y*stride]
    if(f>4) throw Error('PNG 滤波异常')
    for(let x=0,i=y*stride+1;x<width;x++,i+=channels){
      for(let j=i;j<i+channels;j++){
        const a=x?raw[j-channels]:0, b=y?raw[j-stride]:0, c=x&&y?raw[j-stride-channels]:0
        const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c)
        raw[j]+=f===0?0:f===1?a:f===2?b:f===3?(a+b)>>1:pa<=pb&&pa<=pc?a:pb<=pc?b:c
      }
      const r=raw[i],g=raw[i+1],bl=raw[i+2]
      if(b[25]===3){
        if(!palette||3*r+2>=palette.length) throw Error('调色板异常')
        data[k++]=palette[r*3];data[k++]=palette[r*3+1];data[k++]=palette[r*3+2];data[k++]=alpha?.[r]??255
      }else{
        data[k++]=r;data[k++]=channels<3?r:g;data[k++]=channels<3?r:bl
        const clear=alpha && r===alpha[1] && (channels===1 || (g===alpha[3] && bl===alpha[5]))
        data[k++]=channels===4?raw[i+3]:channels===2?g:clear?0:255
      }
    }
  }
  return {width,height,data}
}
function convert(bytes,encode,salt){
  if(bytes.length>limit) throw Error('文件超过 12 MiB')
  let src
  if(core.isPng(bytes)) src=png(bytes)
  else if(encode && bytes[0]===255 && bytes[1]===216)
    src=jpeg(bytes,{useTArray:true,maxResolutionInMP:4.2,maxMemoryUsageInMB:96})
  else throw Error('需要 PNG 原件，混淆时也支持 JPEG')
  check(src.width,src.height)
  if(encode && core.probeMagic(src.data,src.width,src.height)) throw Error('已混淆，取消重复处理')
  if(encode){
    const t=core.v3TileSize(src.width,src.height)
    check(Math.ceil(src.width/t)*t+24,Math.ceil(src.height/t)*t+24)
  }
  const im=encode?core.encodeImage(src,{salt}):core.decodeImage(src,{salt})
  if(!encode&&!im.ok) throw Error(im.reason==='bad-salt'?'盐值不匹配':'未识别喵图，请使用原始 PNG')
  let out=core.assemblePng(im.width,im.height,zlibSync(core.pngFilterRows(im,4),{level:1}),6)
  if(encode) out=core.pngAddMarker(out,im.meta)
  if(out.length>limit) throw Error('结果超过 12 MiB')
  return {bytes:out,width:im.width,height:im.height}
}
module.exports={convert,png,limit}
