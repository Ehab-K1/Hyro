process.chdir(__dirname)
const fs=require('fs'),path=require('path'),{buildSync}=require('esbuild')
const read=f=>fs.readFileSync(f,'utf8'), root=path.resolve('..'),mods=path.dirname(path.dirname(require.resolve('react')))
const shell=JSON.parse(read('../src/app/app/shell.ts').split('SHELL = ')[1].trim().slice(0,-1))
const html=read('index.html').replace('<div id="mount"></div>','<div>'+shell+'</div>')
const fonts=[...read('../src/app/layout.tsx').matchAll(/import '(@fontsource[^']+)'/g)].map(m=>'@import "/'+m[1]+'";').join('\n')
const pages={}
async function reactPages(){
 for(const [key,file,query] of [['login','login'],['signup','login',{mode:'signup'}],['mfa','login/mfa'],['security','settings/security'],['connect','settings/connect'],['offline-route','offline'],['legal','legal/[doc]'],...[1,2,3,4].map(n=>['setup'+n,'onboarding'])]){
 let folder=root+'/src/app/'+file
 let source=read(folder+'/page.tsx').replace(/^import .*from '(next\/navigation|@\/lib\/supabase\/server)';/gm,'').replace(/  const u = await currentUser[\s\S]*?  return <main/,'  const u={email:"mira@example.test",aal:"aal1"},factor=null,q={}; return <main').replace(/  const \{ data \} = await .*/,'  const data=null;').replace('notFound();','throw Error();')
 if(file==='onboarding') source=source.replace("import Onboarding from './Onboarding';",read(folder+'/Onboarding.tsx').replace('export default function','function').replace('useState(1)','useState('+key.slice(-1)+')'))
 const result=buildSync({stdin:{contents:source,loader:'tsx',resolveDir:folder},jsx:'automatic',bundle:true,format:'cjs',platform:'node',external:['react','react/*'],alias:{'@':root+'/src'},write:false})
 const mod={exports:{}};new Function('module','require',result.outputFiles[0].text)(mod,require)
 for(const {doc} of mod.exports.generateStaticParams?.()||[{}]){
 const tree=await mod.exports.default({searchParams:query||{},params:{doc}})
 pages[doc?'legal-'+doc:key]=html.split('<body>')[0]+'<body>'+require('react-dom/server').renderToStaticMarkup(tree)
 }
 }
 pages.offline=read('../public/offline.html')
}
async function main(){
 await reactPages()
 {
 require('http').createServer((req,res)=>{
 const f=new URL(req.url,'http://localhost').pathname
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; object-src 'none'")
 res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.woff2')?'font/woff2':'text/html')
 const views='home radar pipeline network interviews insights focus'.split(' ')
 const keys=[...views,'table',...'overview docs answers people prep timeline'.split(' ').map(t=>'drawer-'+t),'progress','person','network-company','network-empty','network-search',...'settings feedback evidence approval autopilot find practice batch packages results'.split(' '),...views.map(t=>'empty-'+t),'loading-home',...Object.keys(pages),...'submit manual clipboard verification import-busy import-success import-error search-busy search-error'.split(' ')]
 const sheet=k=>'<style>body{margin:0;width:1830px;display:grid;grid-template-columns:1440px 390px}iframe{border:0}</style>'+['light','dark'].map(theme=>[1440,390].map(w=>{
 const v=k==='person'||k.startsWith('network')?'network':k.split('-').pop()
 return '<iframe width="'+w+'" height="900" style="color-scheme:'+theme+'" src="/'+(pages[k]?k:'')+'?theme='+theme+'&shot='+k+'&state='+k.split('-')[0]+'#'+(k==='table'?'pipeline':views.includes(v)?v:'home')+'"></iframe>'
 }).join('')).join('')
 if(f==='/gallery')return res.end(keys.map(k=>'<a href="/sheet/'+k+'">'+k+'</a> ').join(''))
 if(f.startsWith('/sheet/')&&keys.includes(f.slice(7)))return res.end(sheet(f.slice(7)))
 const theme=req.url.includes('theme=dark')?'dark':'light'
 const themed=s=>s.replace('<html lang="en">','<html lang="en" data-theme="'+theme+'">')
 if(f==='/'||f==='/index.html')return res.end(themed(html))
 if(pages[f.slice(1)] && typeof pages[f.slice(1)]==='string')return res.end(themed(pages[f.slice(1)]))
 if(['/fonts/dm-sans.woff2','/fonts/manrope.woff2'].includes(f))return res.end(fs.readFileSync('../public'+f))
 if(f==='/fonts.css')return res.end(fonts)
 if(f==='/fixture.js')return res.end(read('fixture.js'))
 const file=(f.startsWith('/@')?mods:root)+f
 if((/^\/@fontsource\/inter(-tight)?\/(files\/)?[a-z0-9.-]+$/.test(f)||['/src/app/hyro.css','/src/app/extra.css','/public/app/runtime.js','/public/app/people.js','/public/app/glance.js','/public/app/hyro-ui.js'].includes(f))&&fs.existsSync(file))return res.end(fs.readFileSync(file))
 res.writeHead(404).end()
 }).listen(4181,'127.0.0.1');return
 }
}
main().catch(e=>{console.error(e);process.exit(1)})
