import AppKit
import WebKit

@MainActor
final class RackroomCheck: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    let source: URL
    let seed: String
    let legacy: String
    var web: WKWebView!
    var window: NSWindow!
    var pageLoads = 0

    init(source: URL, seed: String, legacy: String) {
        self.source = source
        self.seed = seed
        self.legacy = legacy
    }

    private func literal(_ text: String) -> String {
        String(data: try! JSONEncoder().encode(text), encoding: .utf8)!
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "check")
        let startup = """
        (() => {
          window.checkErrors=[];
          addEventListener('error', event => checkErrors.push(String(event.message)));
          addEventListener('unhandledrejection', event => checkErrors.push(String(event.reason)));
          if(!localStorage.getItem('rackroom.save.2')) localStorage.setItem('rackroom.save.2', \(literal(seed)));
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source: startup, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let frame = NSRect(x: 0, y: 0, width: 1060, height: 720)
        window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
        window.alphaValue = 0
        web = WKWebView(frame: frame, configuration: config)
        web.navigationDelegate = self
        window.contentView = web
        window.orderBack(nil)
        web.loadFileURL(source, allowingReadAccessTo: source.deletingLastPathComponent())
        DispatchQueue.main.asyncAfter(deadline: .now()+30) {
            fputs("WebKit fixture timed out\n", stderr)
            exit(1)
        }
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        pageLoads += 1
        let post = "const send = result => webkit.messageHandlers.check.postMessage(result);"
        let script: String
        if pageLoads == 1 {
            script = """
            \(post)
            const legacy=\(literal(legacy));
            const click=s=>{const el=document.querySelector(s);if(!el||el.disabled)throw Error('Missing or disabled '+s);el.click();};
            const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
            (async()=>{
              await wait(300);
              click('[data-speed="0"]');
              click('[data-action=inside]');
              await wait(160);
              const canvas=document.querySelector('canvas');
              if(!canvas||!canvas.getContext('webgl2'))throw Error('No WebGL2 canvas');
              const full=canvas.width*canvas.height;
              click('[data-action=eco]');
              const eco=canvas.width*canvas.height;
              if(!eco||eco>full)throw Error('Eco resolution');
              click('[data-action=camera]');
              click('[data-view=heat]');
              click('[data-tab=models]');
              const portfolio=document.querySelector('#panel').textContent;
              if(!portfolio.includes('API работает')||!portfolio.includes('Обучение'))throw Error('Parallel work missing');
              click('[data-tab=build]');
              click('[data-action=unitKind][data-key=rack]');
              click('[data-yard-slot="8"]');
              click('[data-action=placeUnit]');
              if(!document.querySelector('[data-yard-slot="8"]').getAttribute('aria-label').includes('Стойка'))throw Error('Place a rack');
              click('[data-action=journal]');
              const input=document.querySelector('#import-file');
              const data=new DataTransfer();
              data.items.add(new File([legacy],'legacy.json',{type:'application/json'}));
              input.files=data.files;
              input.dispatchEvent(new Event('change'));
              await wait(160);
              click('[data-action=applyImport]');
              const stored=JSON.parse(localStorage.getItem('rackroom.save.2'));
              if(stored.version!==2||stored.game.models[0].phase!=='live'||stored.game.contracts.length!==1)throw Error('Legacy migration');
              if(checkErrors.length)throw Error(checkErrors.join('; '));
              send({phase:'beforeReload',full,eco});
            })().catch(error=>send({error:String(error)}));
            """
        } else {
            script = """
            \(post)
            const g=JSON.parse(localStorage.getItem('rackroom.save.2')).game;
            if(g.models[0].phase!=='live'||g.contracts.length!==1||checkErrors.length){
              send({error:'Reload lost the migrated state: '+checkErrors.join('; ')});
            }else{
              send({phase:'reloaded',devices:g.rigs.length,live:g.models[0].phase,contracts:g.contracts.length});
            }
            """
        }
        view.evaluateJavaScript(script + "\n0;") { _, error in
            if let error {
                fputs("WebKit evaluation failed: \(error)\n", stderr)
                exit(1)
            }
        }
    }

    func userContentController(_ contentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let report = message.body as? [String: Any] else { exit(1) }
        if let error = report["error"] {
            fputs("WebKit: \(error)\n", stderr)
            exit(1)
        }
        print("WebKit (WKWebView fixture): \(report)")
        if report["phase"] as? String == "beforeReload" { web.reload() }
        else { exit(0) }
    }
}

@main
struct RunRackroomCheck {
    @MainActor static func main() throws {
        guard CommandLine.arguments.count == 4 else {
            fputs("Usage: WebKitCheck dist/Rackroom.html parallel.json legacy.json\n", stderr)
            exit(2)
        }
        let source = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
        let seed = try String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)
        let legacy = try String(contentsOfFile: CommandLine.arguments[3], encoding: .utf8)
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let check = RackroomCheck(source: source, seed: seed, legacy: legacy)
        app.delegate = check
        withExtendedLifetime(check) { app.run() }
    }
}
