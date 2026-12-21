const fs=require('fs')
const dir='dist/MoeGuard/'
fs.mkdirSync(dir,{recursive:true})
const bundle=require('esbuild').buildSync({entryPoints:['plugin.js'],bundle:true,format:'iife',globalName:'MoeGuard',target:'es2020',minify:true,write:false}).outputFiles[0].text
const notices=['LICENSE',...['fflate','base64-js','jpeg-js'].map(p=>'node_modules/'+p+'/LICENSE')].map(p=>p+'\n'+fs.readFileSync(p,'utf8')).join('\n')
const code='(()=>{\n/*\n'+notices.replaceAll('*/','* /')+'\n*/\n'+bundle+'\nreturn MoeGuard})()'
const manifest={name:'MoeGuard 喵图混淆',description:'本地混淆 PNG / JPEG、还原 MOE v3 图片。自动收发取决于 Discord 版本。',authors:[{name:'ztztfdsf (MoeGuard)',id:'0'},{name:'Revenge port',id:'0'}],main:'index.js',vendetta:{icon:'ic_image'},hash:require('crypto').createHash('sha256').update(code).digest('hex')}
fs.writeFileSync(dir+'index.js',code)
fs.writeFileSync(dir+'manifest.json',JSON.stringify(manifest,null,2)+'\n')
