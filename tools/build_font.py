"""画面の文字を変えたら実行し、font.css を作り直す（使う文字だけを埋め込んでいるため）。
    pip install fonttools brotli
    npm pack @fontsource/zen-maru-gothic@5.3.2 && tar xzf fontsource-zen-maru-gothic-5.3.2.tgz
    python3 tools/build_font.py package
"""
import os,sys,tempfile
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));PKG=sys.argv[1];TMP=tempfile.mkdtemp()
import re,base64,glob
files=[f'{ROOT}/index.html']+sorted(glob.glob(f'{ROOT}/src/game/*.js')+glob.glob(f'{ROOT}/src/levels/*.js')+glob.glob(f'{ROOT}/styles/*.css'))
src=''.join(open(f,encoding='utf-8').read() for f in files)
src=re.sub(r'/\*.*?\*/|(?<!:)//[^\n]*','',src,flags=re.S)  # コメントの文字は画面に出ない
chars=''.join(sorted(set(c for c in src if ord(c)>=32)))+''.join(chr(i) for i in range(32,127))+'ー―・、。「」'
css='/* Zen Maru Gothic (SIL Open Font License 1.1, Yoshimichi Ohira) を、使う文字だけに絞って埋め込み */\n'
from fontTools.ttLib import TTFont
from fontTools import subset, merge
for w in (500,700,900):
    parts=[]
    for i,f in enumerate(sorted(glob.glob(f'{PKG}/files/zen-maru-gothic-*-{w}-normal.woff2'))):
        name=f.split('gothic-')[1]
        if not re.match(r'(\d+|latin)-',name): continue
        t=TTFont(f);cm=set(t.getBestCmap())
        if not cm & set(map(ord,chars)): continue
        o=subset.Options();o.layout_features=[];o.notdef_outline=False
        s=subset.Subsetter(o);s.populate(text=chars);s.subset(t);t.flavor=None;p=f'{TMP}/p{w}_{i}.ttf';t.save(p);parts.append(p)
    m=merge.Merger().merge(parts);m.flavor='woff2';m.save(f'{TMP}/n{w}.woff2');cov=set(m.getBestCmap());miss=[c for c in set(chars) if ord(c) not in cov and ord(c)>127]
    b=open(f'{TMP}/n{w}.woff2','rb').read();print(w,len(b),'missing',''.join(miss))
    css+=f'@font-face{{font-family:"Nururi";font-weight:{w};font-display:block;src:url(data:font/woff2;base64,{base64.b64encode(b).decode()}) format("woff2")}}\n'
open(f'{ROOT}/font.css','w',encoding='utf-8').write(css)
