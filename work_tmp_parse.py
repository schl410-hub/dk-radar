import re, json, os, sys
os.chdir('/workspace/work/dk-radar')
LANGS=['ko','en','ja','zh','tw','vi','es','pt','th','id']

def parse_i18n(src):
    cur=None; dicts={}; order=[]
    for l in src.split('\n'):
        m=re.match(r"^    (ko|en|ja|zh|tw|vi|es|pt|th|id): \{", l)
        if m:
            cur=m.group(1); dicts.setdefault(cur,{})
            continue
        if cur and re.match(r"^    \},?\s*$", l):
            cur=None; continue
        if cur:
            m2=re.match(r"^\s+(['\"])(.+?)\1\s*:\s*(['\"])(.*)\3,?\s*$", l)
            if m2:
                k=m2.group(2)
                if k not in dicts[cur]: order.append(k) if cur=='ko' and k not in order else None
                dicts[cur][k]=m2.group(4)
    return dicts

d1=parse_i18n(open('i18n.js',encoding='utf-8').read())
print('i18n.js', {k:len(v) for k,v in d1.items()})

def parse_add(fn):
    src=open(fn,encoding='utf-8').read()
    return parse_i18n(src)  # same shape: lang blocks
e1=parse_add('v362/i18n-extra.js'); e2=parse_add('v362/i18n-extra2.js')
print('extra', {k:len(v) for k,v in e1.items()})
print('extra2', {k:len(v) for k,v in e2.items()})

# goods: "KO": ["en","ja",...]
g={l:{} for l in LANGS}
src=open('v362/i18n-goods.js',encoding='utf-8').read()
for m in re.finditer(r'^\s+"((?:[^"\\]|\\.)*)":\s*\[(.*?)\],?\s*$', src, re.M):
    ko=m.group(1)
    arrs=re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(2))
    if len(arrs)!=9: continue
    g['ko'][ko]=ko
    for lang,v in zip(LANGS[1:],arrs): g[lang][ko]=v
print('goods', len(g['ko']))
json.dump({'i18n':d1,'extra':e1,'extra2':e2,'goods':g}, open('/workspace/work/tmp/i18n-review/raw.json','w'), ensure_ascii=False)
