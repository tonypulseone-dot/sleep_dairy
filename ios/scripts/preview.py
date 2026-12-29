"""Serve only the compiled phone preview on the current LAN interface."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import ipaddress
import subprocess
from urllib.parse import urlsplit

web = Path(__file__).resolve().parents[1] / 'Stillup/Resources/Web'
files = {'/': ('index.html', 'text/html; charset=utf-8'),
         '/app.js': ('app.js', 'text/javascript; charset=utf-8'),
         '/app.css': ('app.css', 'text/css; charset=utf-8')}

class App(BaseHTTPRequestHandler):
    def do_GET(self):
        item = files.get(urlsplit(self.path).path)
        if item is None:
            self.send_error(404)
            return
        data = (web / item[0]).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', item[1])
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass

def address():
    for interface in ['en0', 'en1', 'en2', 'en3', 'en4', 'en5']:
        ip = subprocess.run(['/usr/sbin/ipconfig','getifaddr', interface],
                            capture_output=True, text=True).stdout.strip()
        if ip and ipaddress.ip_address(ip).is_private:
            return ip
    return '127.0.0.1'

if __name__ == '__main__':
    if not all((web / name).is_file() for name, _ in files.values()):
        raise SystemExit('Сначала соберите интерфейс командой node ios/scripts/prepare.mjs')
    ip = address()
    if ip == '127.0.0.1':
        print('Сейчас доступно только на Mac. Для iPhone подключите Mac к Wi-Fi и запустите снова.')
    try:
        server = ThreadingHTTPServer((ip, 8787), App)
    except OSError:
        server = ThreadingHTTPServer((ip, 0), App)
    print(f'Спи уже. Откройте в Safari на том же Wi-Fi → http://{ip}:{server.server_port}/', flush=True)
    print('Для пробы используйте вымышленные данные. Остановка — Control+C.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
