import AppKit
import WebKit

/// A single offline game window. The browser and Mac share the same code and assets.
@MainActor
final class GameHost: NSObject, NSApplicationDelegate, NSWindowDelegate,
                      WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var english = true
    private let title = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Heirs of Might & Myth II"
    private func tr(_ en: String, _ ru: String) -> String { english ? en : ru }
    let smoke = CommandLine.arguments.contains("--smoke-test")
    private var window: NSWindow!
    private var fullScreenItem: NSMenuItem!
    private var changingMode = false
    private var entry: URL?

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") else {
            fail(tr("The game is missing web/index.html.", "В комплекте игры отсутствует web/index.html."))
            return
        }
        entry = url
        let style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let area = NSWindow.contentRect(forFrameRect: screen, styleMask: style)
        let unit = max(1, floor(min(area.width / 16, area.height / 10) * 0.96))
        let frame = NSRect(x: 0, y: 0, width: unit * 16, height: unit * 10)
        window = NSWindow(contentRect: frame, styleMask: style, backing: .buffered, defer: false)
        window.title = title
        window.contentMinSize = NSSize(width: min(900, frame.width), height: min(560, frame.height))
        window.isReleasedWhenClosed = false
        window.collectionBehavior = [.fullScreenPrimary]
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(srgbRed: 0.05, green: 0.07, blue: 0.08, alpha: 1)
        window.delegate = self
        window.setFrameOrigin(NSPoint(x: floor(screen.midX - window.frame.width / 2),
                                      y: floor(screen.midY - window.frame.height / 2)))
        installMenus()

        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = smoke ? .nonPersistent() : .default()
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.add(self, name: "fullscreen")
        if smoke { installDiagnostics(configuration) }
        let view = WKWebView(frame: frame, configuration: configuration)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsMagnification = false
        view.allowsBackForwardNavigationGestures = false
        view.underPageBackgroundColor = window.backgroundColor
        window.contentView = view
        if !smoke {
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(view)
            if #available(macOS 14.0, *) { NSApp.activate() }
            else { NSApp.activate(ignoringOtherApps: true) }
        } else {
            // WebKit pauses animation callbacks in a never-ordered window.
            window.alphaValue = 0.02
            window.ignoresMouseEvents = true
            window.orderBack(nil)
        }
        view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    private func installMenus() {
        let bar = NSMenu()
        func menu(_ name: String) -> NSMenu {
            let child = NSMenu(title: name)
            let item = bar.addItem(withTitle: name, action: nil, keyEquivalent: "")
            item.submenu = child
            return child
        }
        let game = menu(title)
        game.addItem(withTitle: tr("About \(title)", "Об игре «\(title)»"), action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        game.addItem(.separator())
        game.addItem(withTitle: tr("Hide \(title)", "Скрыть «\(title)»"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let others = game.addItem(withTitle: tr("Hide Others", "Скрыть остальные"), action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        others.keyEquivalentModifierMask = [.option, .command]
        game.addItem(withTitle: tr("Show All", "Показать все"), action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        game.addItem(.separator())
        game.addItem(withTitle: tr("Quit \(title)", "Завершить «\(title)»"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let windows = menu(tr("Window", "Окно"))
        windows.addItem(withTitle: tr("Close", "Закрыть"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windows.addItem(withTitle: tr("Minimize", "Свернуть"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: tr("Zoom", "Изменить масштаб"), action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(.separator())
        fullScreenItem = windows.addItem(withTitle: tr("Enter Full Screen", "На весь экран"), action: #selector(toggleScreen), keyEquivalent: "f")
        fullScreenItem.target = self
        fullScreenItem.keyEquivalentModifierMask = [.control, .command]
        NSApp.mainMenu = bar
        NSApp.windowsMenu = windows
    }

    @objc private func toggleScreen() {
        if !changingMode && !smoke { window.toggleFullScreen(nil) }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.name == "fullscreen" else { return }
        toggleScreen()
    }

    func windowWillEnterFullScreen(_ notification: Notification) { changingMode = true }
    func windowWillExitFullScreen(_ notification: Notification) { changingMode = true }
    func windowDidEnterFullScreen(_ notification: Notification) { syncScreen() }
    func windowDidExitFullScreen(_ notification: Notification) { syncScreen() }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { syncScreen() }
    func windowDidFailToExitFullScreen(_ window: NSWindow) { syncScreen() }
    private func syncScreen() {
        changingMode = false
        fullScreenItem.title = window.styleMask.contains(.fullScreen) ? tr("Exit Full Screen", "Выйти из полноэкранного режима") : tr("Enter Full Screen", "На весь экран")
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        let localGame = url?.isFileURL == true && url?.standardizedFileURL.path == entry?.standardizedFileURL.path
        decisionHandler(localGame ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping @MainActor (Bool) -> Void) {
        guard !smoke else { completionHandler(false); return }
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: tr("OK", "ОК"))
        alert.addButton(withTitle: tr("Cancel", "Отмена"))
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping @MainActor () -> Void) {
        guard !smoke else { completionHandler(); return }
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: tr("OK", "ОК"))
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    private func fail(_ reason: String) {
        if smoke { print(reason); exit(1) }
        let alert = NSAlert()
        alert.messageText = tr("Could not load the game", "Не удалось загрузить игру")
        alert.informativeText = reason
        alert.runModal()
        NSApp.terminate(nil)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        fail(tr("The WebKit process stopped. Please reopen the game.", "Процесс WebKit остановился. Откройте игру повторно."))
    }

    func windowWillClose(_ notification: Notification) {
        let view = window.contentView as? WKWebView
        view?.configuration.userContentController.removeScriptMessageHandler(forName: "fullscreen")
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // Run only in the hidden test process. Never touch the player's save data.
    private func installDiagnostics(_ configuration: WKWebViewConfiguration) {
        let capture = """
        window.__bootErrors = [];
        addEventListener('error', e => {
          const url = e.target?.currentSrc || e.target?.src || e.target?.href;
          __bootErrors.push(String(e.message || url || 'resource error').slice(0, 300));
        }, true);
        addEventListener('unhandledrejection', e => __bootErrors.push(String(e.reason).slice(0, 300)));
        """
        configuration.userContentController.addUserScript(WKUserScript(source: capture, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        DispatchQueue.main.asyncAfter(deadline: .now() + 64) {
            print("WebKit timed out")
            exit(2)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // A language change reloads the page. Use the same choice for the menu and title.
        webView.evaluateJavaScript("window.English !== false") { [weak self] result, _ in
            guard let self, let useEnglish = result as? Bool, useEnglish != self.english else { return }
            self.english = useEnglish
            self.window.title = self.title
            self.installMenus()
            self.syncScreen()
        }
        guard smoke else { window.makeFirstResponder(webView); return }
        let probe = """
        await document.fonts.ready;
        const deadline = Date.now() + 28000;
        while (!window.__amberReady && !__bootErrors.length && Date.now() < deadline)
          await new Promise(resolve => setTimeout(resolve, 100));
        const key = '__heirs_storage_probe';
        localStorage.setItem(key, 'yes');
        if (localStorage.getItem(key) !== 'yes') throw Error('localStorage');
        localStorage.removeItem(key);
        if (!document.body?.childElementCount || !document.createElement('canvas').getContext('2d')) throw Error('HTML/canvas');
        if (!window.AudioContext || !window.webkit.messageHandlers.fullscreen) throw Error('WebAudio/fullscreen');
        if (__bootErrors.length) throw Error(__bootErrors.join('; '));
        if (!window.__amberReady) throw Error('The game never raised __amberReady');
        await Actors.ready;
        if (Actors.loaded!==66 || Actors.pages!==132 || !window.HeirsBattle || !window.HeirsFX || !window.HeirsCastle || !window.Chancery || AtlasData.length!==97) throw Error('Incomplete Retina resources');
        const waitFor = async (predicate, step) => {
          const stop = Date.now() + 18000;
          while (!predicate()) {
            if (__bootErrors.length) throw Error(__bootErrors.join('; '));
            if (Date.now() >= stop) throw Error('Timeout at ' + step + ' ' + JSON.stringify([document.visibilityState,HeirsMap.stats,Chancery.result,document.getElementById('chancery').hidden,document.getElementById('status').textContent,document.getElementById('canvas').width]));
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        };
        for (const selector of ['#play', '.standard', '.begin']) {
          await waitFor(() => document.querySelector(selector), selector);
          await new Promise(resolve => setTimeout(resolve, 400));
          document.querySelector(selector).click();
        }
        await waitFor(() => window.HeirsMap?.stats.frames > 0, 'adventure map');
        if (!HeirsMap.scene?.focus?.army?.some(t=>t?.count>0) || !HeirsMap.scene?.towns?.length || !HeirsMap.pose || HeirsMap.ui[15]!==9)
          throw Error('Missing troops, towns or adventure speed');
        return JSON.stringify({map: HeirsMap.stats, army: HeirsMap.scene.focus.army, speed:HeirsMap.ui[15], actors: Actors.loaded, sheets:Actors.pages, title: document.title, width: innerWidth, height: innerHeight,
          scale: devicePixelRatio, scripts: document.scripts.length, images: document.images.length,
          canvases: Array.from(document.querySelectorAll('canvas'), c => [c.width, c.height])});
        """
        webView.callAsyncJavaScript(probe, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let value):
                print("WebKit OK", value, self.window.title, self.fullScreenItem.title)
                exit(0)
            case .failure(let error):
                print("WebKit error", (error as NSError).userInfo)
                exit(3)
            }
        }
    }
}

let application = NSApplication.shared
let host = GameHost()
application.setActivationPolicy(host.smoke ? .accessory : .regular)
application.delegate = host
application.run()
