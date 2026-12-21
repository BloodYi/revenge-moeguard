const {convert,limit}=require('./codec')
const {fromByteArray,toByteArray}=require('base64-js')
const {metro,patcher,plugin:{storage:s}}=vendetta
const {React:R,ReactNative:N}=metro.common
const e=R.createElement
function native(...names){
  for(const name of names){
    try{
      const m=N.NativeModules?.[name] || globalThis.nativeModuleProxy?.[name] || globalThis.__turboModuleProxy?.(name)
      if(m) return m
    }catch{}
  }
}
const fs=native('NativeFileModule','RTNFileManager','DCDFileManager')
const cache=new Map(),undo=[]
let active=false,send=false,receive=false,seq=0,queue=Promise.resolve(),generation=0
const salt=()=>s.salt||''
function reset(){
  generation++
  for(const item of cache.values()) if(item.name) remove(item.name)
  cache.clear()
}
async function remove(name){try{await fs.removeFile('cache',name)}catch{}}
function cdn(uri){
  if(!/^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/(?:ephemeral-)?attachments\/\d+\/\d+\//i.test(uri)) return
  const [base,q='']=uri.split('?')
  const query=q.split('&').filter(k=>/^(ex|is|hm)=/i.test(k)).join('&')
  return base.replace('media.discordapp.net','cdn.discordapp.com')+(query?'?'+query:'')
}
async function read(uri){
  const url=cdn(uri)
  if(url){
    const res=await fetch(url,{credentials:'omit'})
    if(!res.ok) throw Error('附件下载失败，请重新复制链接')
    if(Number(res.headers?.get('content-length'))>limit) throw Error('附件超过 12 MiB')
    return new Uint8Array(await res.arrayBuffer())
  }
  if(!/^(?:file:\/\/|content:\/\/|\/)/.test(uri)) throw Error('请输入本地路径或 Discord 附件链接')
  if(uri.startsWith('content://')){
    const res=await fetch(uri)
    return new Uint8Array(await res.arrayBuffer())
  }
  const b=await fs.readFile(uri.replace(/^file:\/\//,''),'base64')
  if(b.length>limit*4/3+4) throw Error('文件超过 12 MiB')
  return toByteArray(b)
}
async function processImage(uri,encode,token=generation){
  if(!fs?.writeFile) throw Error('此版本缺少文件接口')
  const input=await read(uri)
  if(!active||token!==generation) throw Error('操作已取消')
  const {bytes,width,height}=convert(input,encode,salt())
  const name='moeguard-'+Date.now()+'-'+(++seq)+'.png'
  const result=await fs.writeFile('cache',name,fromByteArray(bytes),'base64')
  if(!active||token!==generation){await remove(name);throw Error('操作已取消')}
  const path=typeof result==='string' && /^(file:\/\/|\/)/.test(result)?result:fs.getConstants().CacheDirPath+'/'+name
  return {uri:path.startsWith('/')?'file://'+path:path,name,width,height,size:bytes.length}
}
function rows(args){
  if(!active||s.receive===false||typeof args[1]!=='string') return
  try{
    const list=JSON.parse(args[1])
    let changed=false
    for(const row of list) for(const a of row.message?.attachments||[]){
      const url=cdn(a.url||a.proxyUrl||a.proxy_url)
      if(!url || a.size>limit || a.width*a.height>4200000 || !/\.png$/i.test(a.filename||url.split('?')[0])) continue
      if(a.width&&a.height&&((a.width-24)%8 || (a.height-24)%8)) continue
      const hit=cache.get(url)
      if(hit?.uri){
        Object.assign(a,{url:hit.uri,proxyUrl:hit.uri,proxy_url:hit.uri,width:hit.width,height:hit.height})
        changed=true
      }else if(!hit){
        if(cache.size>=24){
          const key=cache.keys().next().value
          const old=cache.get(key)
          if(old.name) remove(old.name)
          cache.delete(key)
        }
        const pending={}
        cache.set(url,pending)
        const token=generation
        queue=queue.then(async()=>{
          if(cache.get(url)!==pending) return
          const out=await processImage(url,false,token)
          if(cache.get(url)===pending) cache.set(url,out)
          else await remove(out.name)
        }).catch(()=>{})
      }
    }
    if(changed) args[1]=JSON.stringify(list)
  }catch{}
}
async function replaceFiles(args,orig){
  const opts=args[0], token=generation
  try{
    const key=['uploads','files','localFiles','attachments'].find(k=>Array.isArray(opts?.[k])&&opts[k].length)
    if(!key) throw Error('无法识别上传参数')
    const next=[]
    for(const item of opts[key]){
      const f=item.file||item
      const uri=f.uri||f.path
      const mime=f.mimeType||f.type||f.contentType||''
      const file=f.name||f.filename||f.fileName||uri||''
      if(!/image\/(png|jpe?g)/i.test(mime)&&!(/\.(png|jpe?g)$/i.test(file))){
        if(!mime&&!/\.[a-z0-9]+$/i.test(file)) throw Error('无法判断附件类型')
        next.push(item); continue
      }
      if(!uri||cdn(uri)||f.size>limit) throw Error('无法读取本地图片或图片过大')
      const out=await processImage(uri,true,token)
      const name=(/^SPOILER_/.test(file)?'SPOILER_':'')+out.name
      const fields={...out,name,filename:name,fileName:name,type:'image/png',mimeType:'image/png',contentType:'image/png'}
      const update=o=>{
        const copy={...o,...fields}
        if(o.path) copy.path=out.uri.replace(/^file:\/\//,'')
        for(const k of ['url','localUri','sourceURL']) if(o[k]) copy[k]=out.uri
        return copy
      }
      next.push(item.file?{...update(item),file:update(f)}:update(f))
    }
    if(!active||token!==generation) throw Error('设置已变更')
    args=[{...opts,[key]:next},...args.slice(1)]
  }catch(err){
    N.Alert.alert('喵图已取消本次上传',String(err.message))
    return
  }
  return orig(...args)
}
function onLoad(){
  active=true
  if(!fs?.writeFile) return
  try{
    const chat=native('DCDChatManager','RTNChatManager','NativeChatModule')
    if(chat?.updateRows){undo.push(patcher.before('updateRows',chat,rows));receive=true}
  }catch{}
  try{
    const uploader=metro.findByProps('uploadLocalFiles')
    if(uploader?.uploadLocalFiles){
      undo.push(patcher.instead('uploadLocalFiles',uploader,(args,orig)=>s.send?replaceFiles(args,orig):orig(...args)))
      send=true
    }
  }catch{}
  if(s.send&&!send) N.Alert.alert('喵图','未接入上传接口，Discord 可能直接发送原图。')
}
function onUnload(){
  active=send=receive=false
  for(const fn of undo.splice(0)) fn()
  reset()
}
function settings(){
  const [uri,input]=R.useState(''),[img,preview]=R.useState(null),[busy,wait]=R.useState(false)
  const [,refresh]=R.useReducer(n=>n+1,0)
  const dark=N.useColorScheme?.()!=='light'
  const style={color:dark?'#f2f3f5':'#20232a',fontSize:16,paddingVertical:8}
  const text=t=>e(N.Text,{style},t)
  const field=(value,onChangeText,placeholder)=>e(N.TextInput,{style:{...style,borderWidth:1,borderColor:'#858995',borderRadius:8,padding:10},placeholder,placeholderTextColor:'#858995',autoCapitalize:'none',autoCorrect:false,value,onChangeText})
  const toggle=(label,key,enabled)=>e(N.View,{style:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}},text(label),e(N.Switch,{disabled:!enabled,value:enabled&&(s[key]??(key==='receive')),onValueChange:v=>{s[key]=v;reset();refresh()}}))
  const run=fn=>async()=>{wait(true);try{await fn()}catch(err){N.Alert.alert('喵图',String(err.message))}finally{wait(false)}}
  const button=(title,fn)=>e(N.Button,{title,onPress:run(fn),disabled:busy})
  return e(N.ScrollView,{contentContainerStyle:{padding:18,paddingBottom:80},keyboardShouldPersistTaps:'handled'},
    text('MoeGuard · MOE v3'),
    toggle('聊天还原'+(receive?'':'（接口不可用）'),'receive',receive),
    toggle('自动混淆上传（实验）'+(send?'':' · 不可用'),'send',send),
    text('还原会下载符合尺寸的 Discord PNG，重新进入频道可查看。自动发送仅处理接入的上传路径，其他入口可能发出原图。请先用普通图片测试。'),
    field(salt(),v=>{s.salt=v;reset();preview(null)},'盐值（留空与默认设置互通）'),
    text('手动处理 · 本地路径或 Discord 附件链接'),
    field(uri,v=>{input(v);preview(null)},'file:///… 或 https://cdn.discordapp.com/…'),
    button('混淆 PNG / JPEG',async()=>preview(await processImage(uri.trim(),true))),
    button('还原喵图 PNG',async()=>preview(await processImage(uri.trim(),false))),
    busy&&e(N.ActivityIndicator),
    img&&e(N.Image,{source:{uri:img.uri},resizeMode:'contain',style:{width:'100%',height:260}}),
    img&&e(N.Text,{style,selectable:true},img.uri),
    img&&fs?.saveFileToGallery&&button('保存结果到相册',async()=>{await fs.saveFileToGallery(img.uri,img.name,'PNG');N.Alert.alert('已保存')}),
    text('单张上限 12 MiB、补边后 420 万像素。混淆不提供保密保护。'))
}
module.exports={onLoad,onUnload,settings}
