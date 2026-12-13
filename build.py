import re,base64,os
d=os.path.dirname(os.path.abspath(__file__))+'/'
mon=d+'node_modules/monaco-editor/min/vs/'  # npm i monaco-editor@0.52.2
css=open(d+'src/app.css').read()
mcss=open(mon+'editor/editor.main.css').read()
font=base64.b64encode(open(mon+'base/browser/ui/codicons/codicon/codicon.ttf','rb').read()).decode()
mcss=mcss.replace('url(../base/browser/ui/codicons/codicon/codicon.ttf)','url(data:font/ttf;base64,%s)'%font)
js="(function(){'use strict';\n"+"\n".join(open(d+'src/js%s.js'%n).read() for n in ['1_core','2_workbench','2b_zip','3_preview','4_boot'])+"\n})();"
assert '</script' not in js.lower()
t=open(d+'src/index.tpl.html').read()
t=t.replace('@@LOGO@@',open(d+'src/logo.b64').read().strip()).replace('/*@@CSS@@*/',css).replace('/*@@MONACO_CSS@@*/',mcss).replace('/*@@JS@@*/',js)
open(d+'dist/index.html','w').write(t)
open(d+'dist/app.js','w').write(js)
print(len(t))
