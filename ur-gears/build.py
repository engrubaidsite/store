#!/usr/bin/env python3
"""Builds the single offline file app/index.html from src/. Needs: fonttools, brotli, and node modules in ./node_modules (jspdf, svg2pdf.js, dejavu-fonts-ttf, @fontsource/barlow-semi-condensed)."""
import base64,io,os,re,sys
from fontTools import subset
from fontTools.ttLib import TTFont
H=os.path.dirname(os.path.abspath(__file__));N=sys.argv[1] if len(sys.argv)>1 else H+'/node_modules'
rd=lambda p:open(p,encoding='utf8').read();b64=lambda b:base64.b64encode(b).decode()
app='\n'.join(rd(f'{H}/src/{f}.js') for f in ['engine','model','design','steps','draw','book','pdf','ui'])
chars=set(app)|set(map(chr,range(32,127)))
def ttf(f):
    o=subset.Options();o.hinting=False;o.layout_features=[];o.name_IDs=['*'];o.notdef_outline=True;o.glyph_names=False
    t=subset.load_font(f'{N}/dejavu-fonts-ttf/ttf/{f}',o);s=subset.Subsetter(o);s.populate(unicodes=[ord(c) for c in chars]);s.subset(t);b=io.BytesIO();t.save(b)
    miss=[c for c in chars if ord(c)>126 and ord(c) not in TTFont(io.BytesIO(b.getvalue())).getBestCmap()];
    if miss: print('not in font',f,[hex(ord(c)) for c in miss])
    return b64(b.getvalue())
icon='data:image/png;base64,'+b64(open(H+'/build/icon-192.png','rb').read())
wf=b64(open(N+'/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2','rb').read())
libs=rd(N+'/jspdf/dist/jspdf.umd.min.js')+'\n;'+rd(N+'/svg2pdf.js/dist/svg2pdf.umd.min.js')
import subprocess
def old(js): # older browsers (Android 7 to 9, old Macs) need older JavaScript
    return subprocess.run([N+'/.bin/esbuild','--target=chrome61,safari12','--charset=utf8','--legal-comments=none']+MIN,input=js,capture_output=True,text=True,check=True).stdout
MIN=['--minify-whitespace','--minify-syntax']
shim="window.globalThis=window.globalThis||window;if(!Object.fromEntries)Object.fromEntries=function(e){var o={};Array.from(e).forEach(function(p){o[p[0]]=p[1]});return o};if(!Array.prototype.flat)Array.prototype.flat=function(d){d=d===undefined?1:d;return this.reduce(function(a,b){return a.concat(Array.isArray(b)&&d>1?b.flat(d-1):b)},[])};if(!Array.prototype.flatMap)Array.prototype.flatMap=function(f){return this.map(f).flat()};if(!String.prototype.trimEnd)String.prototype.trimEnd=String.prototype.trimRight;if(!String.prototype.replaceAll)String.prototype.replaceAll=function(a,b){return a instanceof RegExp?this.replace(a,b):this.split(a).join(b)};"
libs=re.sub(r'//# sourceMappingURL=.*','',libs).replace('</script','<\\/script')
libs=shim+'\n'+old(rd(N+'/jspdf/dist/jspdf.umd.min.js'))+'\n;'+old(rd(N+'/svg2pdf.js/dist/svg2pdf.umd.min.js'));libs=re.sub(r'//# sourceMappingURL=.*','',libs).replace('</script','<\\/script')
app=f"window.UR_ICON='{icon}';window.UR_FONT_R='{ttf('DejaVuSansCondensed.ttf')}';window.UR_FONT_B='{ttf('DejaVuSansCondensed-Bold.ttf')}';\n"+app.replace('</script','<\\/script')
h=rd(H+'/src/template.html').replace('%ICON%',icon).replace('/*FONT*/',"@font-face{font-family:'UR Cond';font-weight:600;src:url(data:font/woff2;base64,"+wf+") format('woff2')}").replace('/*CSS*/',rd(H+'/src/style.css'))
h=h.replace('/*LIBS*/',libs).replace('/*APP*/',app)
os.makedirs(H+'/app',exist_ok=True);open(H+'/app/index.html','w',encoding='utf8').write(h);
# The same page as an installable web app (iPhone, iPad and any browser)
import hashlib
v=hashlib.sha1(h.encode()).hexdigest()[:10]
w=h.replace('<!--HEAD-->','<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="build/icon-180.png"><link rel="icon" href="build/icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="UR Gears"><meta name="apple-mobile-web-app-status-bar-style" content="black"><script>window.UR_PWA=1;if("serviceWorker" in navigator)addEventListener("load",function(){navigator.serviceWorker.register("sw.js")})</script>')
open(H+'/index.html','w',encoding='utf8').write(w)
open(H+'/manifest.webmanifest','w').write('{"name":"UR Gears","short_name":"UR Gears","start_url":"./index.html","scope":"./","display":"standalone","background_color":"#0e1511","theme_color":"#0e1511","description":"Gear drawing and gear design. Works without internet.","icons":[{"src":"build/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"build/icon.png","sizes":"512x512","type":"image/png"}]}')
open(H+'/sw.js','w').write("const C='urgears-"+v+"',F=['./','index.html','manifest.webmanifest','build/icon-192.png','build/icon-180.png'];\nself.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});\nself.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('urgears-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});\nself.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));});\n")
print('app/index.html',len(h)//1024,'KB')
