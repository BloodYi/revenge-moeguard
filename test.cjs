const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const crypto=require('node:crypto')
const core=require('./core'),{convert,png}=require('./codec')
const manifest=require('./dist/MoeGuard/manifest.json')
const js=fs.readFileSync('dist/MoeGuard/'+manifest.main,'utf8')
assert.equal(crypto.createHash('sha256').update(js).digest('hex'),manifest.hash)
const src={width:257,height:191,data:new Uint8Array(257*191*4).map((_,i)=>i*73%251)}
const plain=core.encodePngStore(src)
const salt='喵🐾'
const encrypted=convert(plain,true,salt)
assert.deepEqual(new Uint8Array(core.decodeImage(png(encrypted.bytes),{salt}).data),src.data)
const upstream=core.encodePngStore(core.encodeImage(src,{salt}))
assert.deepEqual(png(convert(upstream,false,salt).bytes).data,src.data)
assert.throws(()=>convert(upstream,false,'wrong'),/盐值/)
assert.throws(()=>convert(upstream,true,salt),/重复/)
const jpg=require('jpeg-js').encode(src,85).data
assert.deepEqual(png(convert(convert(jpg,true,'').bytes,false,'').bytes).data,require('jpeg-js').decode(jpg,{useTArray:true}).data)
const broken=plain.slice();broken[44]^=1
assert.throws(()=>png(broken))
const files=new Map([['/input.png',plain]])
const hooks={},storage={salt},alerts=[]
const patch=(key,m,cb)=>{hooks[key]=cb;return ()=>delete hooks[key]}
const manager={
  readFile:async path=>Buffer.from(files.get(path)).toString('base64'),
  writeFile:async(dir,name,b)=>{files.set('/'+name,Buffer.from(b,'base64'));return '/'+name},
  removeFile:async(dir,name)=>files.delete('/'+name)
}
const api={plugin:{storage},patcher:{before:patch,instead:patch},metro:{
  findByProps:()=>({uploadLocalFiles(){}}),
  common:{React:{createElement(){}},ReactNative:{Alert:{alert:(...a)=>alerts.push(a)},NativeModules:{DCDChatManager:{updateRows(){}},NativeFileModule:manager}}}
}}
let fetched
const mod=vm.runInNewContext('vendetta=>{return '+js+'}',{fetch:async url=>{fetched=url;return {ok:true,arrayBuffer:async()=>upstream}}})(api)
async function test(){
  mod.onLoad()
  assert.equal(typeof mod.settings,'function')
  const args=[{files:[{uri:'file:///input.png',name:'test.png'}]}]
  assert.equal(hooks.uploadLocalFiles(args,x=>x),args[0])
  storage.send=true
  const out=await hooks.uploadLocalFiles(args,x=>x)
  assert.ok(out,JSON.stringify(alerts))
  assert.deepEqual(new Uint8Array(core.decodeImage(png(files.get(out.files[0].uri.slice(7))),{salt}).data),src.data)
  await hooks.uploadLocalFiles([{files:[{uri:'file:///missing.png',name:'test.png'}]}],()=>assert.fail())
  assert.equal(alerts.length,1)
  const link='https://media.discordapp.net/attachments/1/2/img.png?width=128&ex=abc&hm=xyz'
  const rows=[0,JSON.stringify([{message:{attachments:[{url:link,width:encrypted.width,height:encrypted.height}]}}])]
  hooks.updateRows(rows)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(fetched,'https://cdn.discordapp.com/attachments/1/2/img.png?ex=abc&hm=xyz')
  hooks.updateRows(rows)
  const local=JSON.parse(rows[1])[0].message.attachments[0].url
  assert.deepEqual(png(files.get(local.slice(7))).data,src.data)
  mod.onUnload()
  assert.deepEqual(hooks,{})
  console.log('PASS manifest, PNG, JPEG, salt, integrity, Vendetta load, upload, cancel, receive, unload')
}
test().catch(err=>{console.error(err.message,err.stack.split('\n').filter(l=>l.length<300));process.exitCode=1})
