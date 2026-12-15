import re,shutil,os,glob
src='dist3';out='pub'
shutil.rmtree(out,ignore_errors=True);os.makedirs(out)
shutil.copytree(src+'/_expo',out+'/_expo');shutil.copytree(src+'/assets',out+'/assets');shutil.copy(src+'/premium.css',out+'/premium.css')
for f in glob.glob(out+'/_expo/static/js/web/*.js'):
    s=open(f,encoding='utf-8').read();n=s.count('"/assets/');s=s.replace('"/assets/','window.__B+"assets/');open(f,'w',encoding='utf-8').write(s);print('patched',n)
h=open(src+'/index.html',encoding='utf-8').read()
h=re.sub(r'(href|src)="/(?!/)',r'\1="./',h).replace('url("/assets/','url("./assets/')
h=re.sub(r'<script>try\{if\(localStorage.getItem\(.ling_cache_reload_v2.*?</script>','',h,flags=re.S)
pre=open('pre.js').read()
inline='<script>(function(){var B=location.pathname.replace(/[^\\/]*$/,"");window.__B=B;'+pre.replace('(function(){','',1).rsplit('})();',1)[0]+';try{history.replaceState(null,"","/")}catch(e){}})();</script>'
tail='<link rel="stylesheet" href="./guide.css"/><script defer src="./guide.js"></script>'
i=h.rindex('</body>');h=h[:i]+tail+inline+h[i:]
open(out+'/index.html','w',encoding='utf-8').write(h)
shutil.copy('guide.js',out+'/guide.js');shutil.copy('guide.css',out+'/guide.css')
print(len(h))

shutil.move(out+'/_expo',out+'/xexpo')
for f in ['index.html']:
    p=out+'/'+f;t=open(p,encoding='utf-8').read().replace('_expo/','xexpo/');open(p,'w',encoding='utf-8').write(t)
for f in glob.glob(out+'/xexpo/static/js/web/*.js'):
    t=open(f,encoding='utf-8').read();print('_expo refs',t.count('_expo'));t=t.replace('/_expo/','/xexpo/');open(f,'w',encoding='utf-8').write(t)
os.remove(out+'/xexpo/.routes.json') if os.path.exists(out+'/xexpo/.routes.json') else None
