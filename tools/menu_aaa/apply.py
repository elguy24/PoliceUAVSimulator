#!/usr/bin/env python3
"""Put the AAA1 menu skin into update/UAV_Simulator.html (idempotent). Usage: apply.py <html> [out]"""
import re,sys,os
d=os.path.dirname(os.path.abspath(__file__)); src=sys.argv[1]; out=sys.argv[2] if len(sys.argv)>2 else src
h=open(src,encoding='utf-8').read()
h=re.sub(r'<!--AAA1-->.*?<!--/AAA1-->\n?','',h,flags=re.S)
css=open(d+'/aaa.css',encoding='utf-8').read()
css=re.sub(r'(-?\d+(?:\.\d+)?)u\b',r'calc(var(--p)*\1)',css)
for k,v in (('D','dusk'),('G','hangar'),('S','sky'),('O','ops'),('F','forge')): css=re.sub(r'(?<![\w#-])'+k+r'(?=[ \[{,:#.])','html[data-aa='+v+'] #ax',css)
css=re.sub(r'(?<![\w#-])P(?=[ \[{,:#.])','html[data-aa] #ax',css)
thumbs=open(d+'/thumbs.css',encoding='utf-8').read()
kf=''.join(re.findall(r'@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})+\s*\}',css)); body=re.sub(r'@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})+\s*\}','',css)
rm=''.join(re.findall(r'@media \(prefers-reduced-motion[^\n]*',body)); body=re.sub(r'@media \(prefers-reduced-motion[^\n]*','',body)
block='<!--AAA1-->\n<style id="ui-aaa">\n.aa-sc,.aa-tabs,.aa-keys,.aa-nm,.aa-fl,.aa-l,.aa-s{display:none}\n'+thumbs+kf+'\n@media (min-width:901px) and (min-height:501px){\n'+body+'\n}\n'+rm+'\n</style>\n<script id="ui-aaa-js">\n'+open(d+'/aaa.js',encoding='utf-8').read()+'</script>\n<!--/AAA1-->\n'
a=h.index('<script id="ui-trial-a-js">'); e=h.index('</script>',a)+len('</script>')
assert h.count('<script id="ui-trial-a-js">')==1
h=h[:e]+'\n'+block+h[e:].lstrip('\n')
# themes list + setter (idempotent)
T0="['police','משטרתי']];"; T1="['police','משטרתי'],['ops','לילה מבצעי'],['dusk','שקיעה'],['hangar','האנגר'],['sky','מעל העננים'],['forge','פחם וכתום']];"
h=re.sub(r"\['police','משטרתי'\](,\['(ops|dusk|hangar|sky|forge)','[^']*'\])*\];",T1,h,count=1); assert T1 in h
S0="if(t==='classic')t=window.uiDark()[0];if(!t)document.documentElement.removeAttribute('data-th')"
S1="var A=/^(ops|dusk|hangar|sky|forge)$/.test(t)?t:'';/*AAA1: game-menu themes keep the dark palette (no data-th) and set data-aa*/if(A){document.documentElement.setAttribute('data-aa',A);t=''}else document.documentElement.removeAttribute('data-aa');"+S0
h=re.sub(r"var A=[^;]*;/\*AAA1:.*?removeAttribute\('data-aa'\);",'',h,flags=re.S); assert h.count(S0)==1; h=h.replace(S0,S1)
open(out,'w',encoding='utf-8').write(h); print('ok',len(block))
