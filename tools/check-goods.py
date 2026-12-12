import os, threading, functools, http.server, socketserver, json
from playwright.sync_api import sync_playwright
os.environ.setdefault('LD_LIBRARY_PATH','/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu')
APP=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
OUT=os.path.join(APP,'tools','shots-362')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def serve():
    h=functools.partial(Q,directory=APP); socketserver.TCPServer.allow_reuse_address=True
    s=socketserver.TCPServer(('127.0.0.1',8936),h); threading.Thread(target=s.serve_forever,daemon=True).start(); return s
def main():
    httpd=serve()
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--no-sandbox']); ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2)
        pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('http://127.0.0.1:8936/games/goods.html',wait_until='domcontentloaded'); pg.wait_for_timeout(1200)
        pg.evaluate("document.querySelector('#goalCard').scrollIntoView({block:'start'})"); pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(OUT,'goods-goal.png'))
        names=[]
        for i in range(12):
            pg.evaluate("document.querySelector('#goalRandom').click()"); pg.wait_for_timeout(120)
            names.append(pg.evaluate("document.querySelector('#goalSum').textContent"))
        prices=pg.evaluate("Array.from(document.querySelectorAll('.grid .card .cn')).map(e=>e.textContent)")
        print(json.dumps({'goals':names,'prices':prices,'errors':errs[:2]},ensure_ascii=False))
        ctx.close(); b.close()
    httpd.shutdown()
main()
