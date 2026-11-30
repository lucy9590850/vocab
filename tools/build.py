#!/usr/bin/env python3
"""建置網站：把 src/ 裡的原始檔組成 GitHub Pages 用的 index.html 和 patterns.html。

用法（在專案根目錄）：
    python3 tools/build.py          # 檢查內容 + 建置
    python3 tools/build.py --check  # 只檢查，不寫檔

會做的檢查：
  - 句型檔格式（每個句型 4 填空、3 改寫、3 重組、3 找錯，填空要有 ___，找錯的錯字要在句子裡）
  - 兩個頁面的 <script> 用 node --check 檢查語法（有安裝 node 才會做）
  - 兩個頁面的 CLOUD 網址必須一致
"""
import json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
HEAD = ('<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
        'body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>')
TAIL = '</body></html>'
COUNTS = {'F': 4, 'R': 3, 'O': 3, 'E': 3}


def read(*p):
    with open(os.path.join(*p), encoding='utf8') as f:
        return f.read()


def parse_patterns():
    """讀 src/patterns/g7.txt、g8.txt、g9.txt，回傳句型清單（格式說明見 CLAUDE.md）。"""
    out, errors = [], []
    for g in (7, 8, 9):
        cur = None
        for no, ln in enumerate(read(SRC, 'patterns', f'g{g}.txt').split('\n'), 1):
            ln = ln.rstrip('\r')
            where = f'g{g}.txt 第 {no} 行'
            if not ln.strip():
                continue
            try:
                if ln.startswith('@P '):
                    pid, title, formula = [x.strip() for x in ln[3:].split('|')]
                    cur = {'id': pid, 'g': g, 't': title, 'f': formula, 'd': [], 'ex': [], 'q': []}
                    out.append(cur)
                    continue
                if ln.startswith('!'):
                    cur['d'].append(ln[1:])
                    continue
                k, *r = ln.split('|')
                if k == 'EX':
                    en, zh = r
                    cur['ex'].append([en, zh])
                elif k == 'F':
                    s, opts, ans, why = r
                    if '___' not in s: errors.append(f'{where}：填空題沒有 ___')
                    if ans != '0': errors.append(f'{where}：正確答案要放在第一個選項（答案欄填 0）')
                    cur['q'].append({'k': 'F', 's': s, 'o': opts.split(';'), 'why': why})
                elif k == 'R':
                    ins, src, *ans = r
                    ans = [a for a in ans if a]
                    if not ans: errors.append(f'{where}：改寫題沒有答案')
                    cur['q'].append({'k': 'R', 'i': ins, 's': src, 'a': ans})
                elif k == 'O':
                    zh, en = r
                    cur['q'].append({'k': 'O', 'zh': zh, 's': en})
                elif k == 'E':
                    s, bad, opts, why = r
                    if not re.search(r"(?<![\w'])" + re.escape(bad) + r"(?![\w'])", s):
                        errors.append(f'{where}：錯字「{bad}」不在句子裡')
                    cur['q'].append({'k': 'E', 's': s, 'bad': bad, 'o': opts.split(';'), 'why': why})
                else:
                    errors.append(f'{where}：看不懂的開頭「{k}」')
            except (ValueError, TypeError):
                errors.append(f'{where}：欄位數量不對（用 | 分隔）')
    seen = set()
    for p in out:
        if p['id'] in seen: errors.append(f'句型編號 {p["id"]} 重複')
        seen.add(p['id'])
        c = {k: sum(1 for q in p['q'] if q['k'] == k) for k in COUNTS}
        if c != COUNTS:
            errors.append(f'句型 {p["id"]} 題數是 {c}，應該是 {COUNTS}')
        if len(p['ex']) < 2: errors.append(f'句型 {p["id"]} 例句太少')
    return out, errors


def cloud_url(html):
    m = re.search(r'const CLOUD=\{url:"([^"]*)"\};', html)
    return m.group(1) if m else None


def js_check(name, html):
    """用 node 檢查頁面裡每段 <script> 的語法。"""
    try:
        subprocess.run(['node', '--version'], capture_output=True, check=True)
    except Exception:
        return []
    errs = []
    for i, js in enumerate(re.findall(r'<script>(.*?)</script>', html, re.S)):
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf8') as f:
            f.write(js)
        r = subprocess.run(['node', '--check', f.name], capture_output=True, text=True)
        os.unlink(f.name)
        if r.returncode:
            errs.append(f'{name} 第 {i + 1} 段程式有語法錯誤：\n' + r.stderr.strip()[-600:])
    return errs


def main():
    check_only = '--check' in sys.argv
    vocab = read(SRC, 'vocab.html')
    pats, errors = parse_patterns()
    page = read(SRC, 'patterns', 'page.html')
    css = re.search(r'<style>.*?</style>', vocab, re.S).group(0)
    pat_json = json.dumps(pats, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    patterns = page.replace('/*VOCAB_CSS*/', css).replace('/*PAT_JSON*/', pat_json)

    if cloud_url(vocab) != cloud_url(patterns):
        errors.append('src/vocab.html 和 src/patterns/page.html 的 CLOUD 網址不一樣，兩邊要改成同一個')
    errors += js_check('index.html', vocab) + js_check('patterns.html', patterns)

    if errors:
        print('發現問題：')
        for e in errors: print(' -', e)
        sys.exit(1)
    nq = sum(len(p['q']) for p in pats)
    print(f'檢查通過：句型 {len(pats)} 個、題目 {nq} 題')
    if check_only:
        return
    for name, body in (('index.html', vocab), ('patterns.html', patterns)):
        with open(os.path.join(ROOT, name), 'w', encoding='utf8') as f:
            f.write(HEAD + body + TAIL)
    print('已建置 index.html、patterns.html')


if __name__ == '__main__':
    main()
