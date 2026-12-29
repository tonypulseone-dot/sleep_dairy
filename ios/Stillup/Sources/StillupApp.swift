import SwiftUI
import WebKit
import UIKit

@main
struct StillupApp: App {
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            ZStack {
                DiaryView().ignoresSafeArea(.container, edges: .all)
                if phase != .active {
                    Color(uiColor: .systemBackground).ignoresSafeArea()
                    if let path = Bundle.main.path(forResource: "wordmark", ofType: "png", inDirectory: "Web"),
                       let logo = UIImage(contentsOfFile: path) {
                        Image(uiImage: logo).renderingMode(.template).resizable()
                            .scaledToFit().frame(width: 112).foregroundStyle(.primary)
                            .accessibilityLabel("Спи уже.")
                    }
                }
            }
        }
    }
}

// WebKit can be laid out before the window supplies its final safe area.
// Pass only the portion of the system insets that actually overlaps this view.
@MainActor
final class DiaryWebView: WKWebView {
    private var appliedInsets: UIEdgeInsets?

    override func layoutSubviews() {
        super.layoutSubviews()
        syncInsets()
    }

    override func safeAreaInsetsDidChange() {
        super.safeAreaInsetsDidChange()
        syncInsets()
    }

    func syncInsets(force: Bool = false) {
        guard let window, bounds.height > 0 else { return }
        let safe = convert(window.safeAreaLayoutGuide.layoutFrame, from: window)
        let insets = UIEdgeInsets(top: max(0, safe.minY - bounds.minY),
                                  left: max(0, safe.minX - bounds.minX),
                                  bottom: max(0, bounds.maxY - safe.maxY),
                                  right: max(0, bounds.maxX - safe.maxX))
        guard force || appliedInsets != insets else { return }
        appliedInsets = insets
        evaluateJavaScript("""
        (() => {
          const s = document.documentElement.style;
          s.setProperty('--top', '\(insets.top)px');
          s.setProperty('--bottom', '\(insets.bottom)px');
          s.setProperty('--left', '\(insets.left)px');
          s.setProperty('--right', '\(insets.right)px');
        })()
        """, completionHandler: nil)
    }
}

struct DiaryView: UIViewRepresentable {
    func makeCoordinator() -> Bridge { Bridge() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "StillupNative/1"
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "diary")
        let view = DiaryWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .systemBackground
        view.scrollView.keyboardDismissMode = .interactive
        view.scrollView.automaticallyAdjustsScrollIndicatorInsets = true
        view.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.load(view)
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ view: WKWebView, coordinator: Bridge) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "diary", contentWorld: .page)
    }

    @MainActor
    final class Bridge: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
        private let storage = DiaryFile()
        private let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")

        private func isAllowedPage(_ url: URL?) -> Bool {
            guard let url, url.isFileURL, let page else { return false }
            return url.standardizedFileURL.path == page.standardizedFileURL.path
        }

        private weak var retry: UIButton?
        private var deadline: Task<Void, Never>?

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            (webView as? DiaryWebView)?.syncInsets(force: true)
        }

        func load(_ view: WKWebView) {
            deadline?.cancel()
            deadline = Task { @MainActor [weak self, weak view] in
                try? await Task.sleep(for: .seconds(12))
                guard !Task.isCancelled, let view, let self else { return }
                let button = UIButton(type: .system)
                button.configuration = .tinted()
                button.configuration?.title = "Открыть дневник заново"
                button.addAction(UIAction { [weak self, weak view, weak button] _ in
                    button?.removeFromSuperview()
                    if let view { self?.load(view) }
                }, for: .touchUpInside)
                button.sizeToFit()
                button.center = CGPoint(x: view.bounds.midX, y: view.bounds.midY)
                button.autoresizingMask = [.flexibleLeftMargin,.flexibleRightMargin,.flexibleTopMargin,.flexibleBottomMargin]
                view.addSubview(button)
                self.retry = button
            }
            retry?.removeFromSuperview()
            guard let page else {
                view.loadHTMLString("<h2>Не удалось открыть дневник. Пересоберите приложение с ресурсами Web.</h2>", baseURL: nil)
                return
            }
            view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load(webView) }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = action.request.url
            if let url, url.scheme == "https", url.host == "t.me", action.navigationType == .linkActivated {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(isAllowedPage(url) ? .allow : .cancel)
        }

        #if DEBUG
        // Explicit device smoke test only. Never copy text, records or screenshots.
        private func checkService() {
            guard ProcessInfo.processInfo.arguments.contains("-StillupCheckService") else { return }
            Task {
                let config = URLSessionConfiguration.ephemeral
                config.httpShouldSetCookies = false
                config.httpCookieStorage = nil
                config.urlCredentialStorage = nil
                config.timeoutIntervalForResource = 15
                let session = URLSession(configuration: config)
                defer { session.invalidateAndCancel() }
                var report: [String:Any] = ["run":ProcessInfo.processInfo.processIdentifier]
                do {
                    let (data, response) = try await session.data(from: URL(string: "https://stillup.ru/api/health")!)
                    let body = try? JSONSerialization.jsonObject(with: data) as? [String:Any]
                    report["status"] = (response as? HTTPURLResponse)?.statusCode
                    report["ok"] = body?["ok"] as? Bool
                    report["database"] = body?["database"] as? Bool
                } catch {
                    report["error"] = (error as NSError).code
                }
                let url = URL.cachesDirectory.appendingPathComponent("stillup-service.json")
                try? JSONSerialization.data(withJSONObject: report).write(to: url, options: .atomic)
            }
        }

        private func checkLayout(_ view: DiaryWebView) {
            guard ProcessInfo.processInfo.arguments.contains("-StillupCheckLayout") else { return }
            Task { @MainActor [weak view] in
                try? await Task.sleep(for: .seconds(1))
                guard let view, let window = view.window, let scene = window.windowScene else { return }
                let script = """
                (() => {
                  const box = s => document.querySelector(s)?.getBoundingClientRect();
                  const header = box('header'), nav = box('nav'), orb = box('.toggle'), totals = box('.totals');
                  const hit = el => document.elementFromPoint(el.x+el.width/2,el.y+el.height/2);
                  if (box('.accounts')) {
                    const local = box('.localChoice button');
                    return { width: innerWidth, height: innerHeight, login: !!hit(box('.account'))?.closest('.account'),
                      local: !!hit(local)?.closest('button'), visible: document.visibilityState === 'visible',
                      top: box('.welcomeIntro').top, bottom: innerHeight-local.bottom, fonts: document.fonts.status==='loaded' };
                  }
                  return { width: innerWidth, height: innerHeight, top: header.top,
                    bottom: innerHeight-nav.bottom, scrollWidth: document.documentElement.scrollWidth,
                    timer: !!hit(orb)?.closest('.toggle'), navigation: !!hit(nav)?.closest('nav'),
                    totalsVisible: totals.bottom <= nav.top,
                    visible: document.visibilityState === 'visible', fonts: document.fonts.status === 'loaded' };
                })()
                """
                guard var info = try? await view.evaluateJavaScript(script) as? [String: Any] else { return }
                info["active"] = scene.activationState == .foregroundActive && !view.isHidden && view.alpha > 0
                info["safeTop"] = window.safeAreaInsets.top
                info["safeBottom"] = window.safeAreaInsets.bottom
                info["build"] = Bundle.main.infoDictionary?["CFBundleVersion"]
                info["run"] = ProcessInfo.processInfo.processIdentifier
                let url = URL.cachesDirectory.appendingPathComponent("stillup-layout.json")
                try? JSONSerialization.data(withJSONObject: info).write(to: url, options: .atomic)
            }
        }
        #endif

        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage,
                                   replyHandler: @escaping (Any?, String?) -> Void) {
            guard message.frameInfo.isMainFrame,
                  isAllowedPage(message.frameInfo.request.url),
                  let body = message.body as? [String: String] else {
                replyHandler(nil, "Нет доступа к дневнику")
                return
            }
            do {
                switch body["action"] {
                case "account":
                    guard let presenter = message.webView?.window?.rootViewController,
                          presenter.presentedViewController == nil,
                          let role = body["data"], ["parent", "consultant"].contains(role) else {
                        replyHandler(nil, "Не удалось открыть вход")
                        return
                    }
                    let account = AccountController()
                    account.consultant = role == "consultant"
                    let navigation = UINavigationController(rootViewController: account)
                    navigation.modalPresentationStyle = .fullScreen
                    presenter.present(navigation, animated: !UIAccessibility.isReduceMotionEnabled)
                    replyHandler(true, nil)
                case "appearance":
                    message.webView?.window?.overrideUserInterfaceStyle = body["data"] == "system" ? .unspecified :
                        (body["data"] == "dark" ? .dark : .light)
                    replyHandler(true, nil)
                case "ready":
                    deadline?.cancel()
                    retry?.removeFromSuperview()
                    if let view = message.webView as? DiaryWebView {
                        view.syncInsets(force: true)
                        #if DEBUG
                        checkLayout(view)
                        checkService()
                        #endif
                    }
                    replyHandler(true, nil)
                case "read":
                    replyHandler(try storage.read() ?? "", nil)
                case "save":
                    try storage.save(body["data"] ?? "")
                    UISelectionFeedbackGenerator().selectionChanged()
                    replyHandler(true, nil)
                case "clear":
                    try storage.clear()
                    replyHandler(true, nil)
                case "share":
                    guard let text = body["data"], let view = message.webView,
                          let presenter = view.window?.rootViewController,
                          presenter.presentedViewController == nil else {
                        replyHandler(nil, "Не удалось открыть меню отправки")
                        return
                    }
                    let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
                    sheet.popoverPresentationController?.sourceView = view
                    sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                    presenter.present(sheet, animated: true)
                    replyHandler(true, nil)
                default: replyHandler(nil, "Неизвестная команда")
                }
            } catch {
                replyHandler(nil, "Не удалось открыть или сохранить файл. Разблокируйте iPhone и проверьте свободное место.")
            }
        }
    }
}

// The online space never receives a script handler, file URL or local diary contents.
@MainActor
private final class AccountController: UIViewController, WKNavigationDelegate {
    var consultant = false
    private let web: WKWebView = {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "StillupAccount/1"
        return WKWebView(frame: .zero, configuration: config)
    }()
    private let spinner = UIActivityIndicatorView(style: .large)
    private let notice = UIStackView()
    private let cover = UIView()
    private let host = "stillup.ru"

    override func viewDidLoad() {
        super.viewDidLoad()
        title = consultant ? "Кабинет" : "Дневник"
        view.backgroundColor = .systemBackground
        navigationItem.rightBarButtonItem = UIBarButtonItem(barButtonSystemItem: .close, target: self, action: #selector(close))
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.keyboardDismissMode = .interactive
        let label = UILabel()
        label.text = "Не удалось открыть аккаунт. Проверьте соединение или попробуйте позже. Дневник на iPhone доступен без интернета."
        label.textAlignment = .center
        label.numberOfLines = 0
        label.font = .preferredFont(forTextStyle: .body)
        let retry = UIButton(type: .system)
        retry.configuration = .tinted()
        retry.configuration?.title = "Повторить"
        retry.addTarget(self, action: #selector(loadAccount), for: .touchUpInside)
        notice.axis = .vertical
        notice.spacing = 20
        notice.addArrangedSubview(label)
        notice.addArrangedSubview(retry)
        for item in [web, spinner, notice] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor), web.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor), web.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor), spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            notice.centerYAnchor.constraint(equalTo: view.centerYAnchor), notice.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            notice.widthAnchor.constraint(equalTo: safe.widthAnchor, multiplier: 0.82)
        ])
        cover.backgroundColor = .systemBackground
        cover.frame = view.bounds
        cover.autoresizingMask = [.flexibleWidth,.flexibleHeight]
        cover.isHidden = true
        view.addSubview(cover)
        NotificationCenter.default.addObserver(self, selector: #selector(hideContents), name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(revealContents), name: UIApplication.didBecomeActiveNotification, object: nil)
        loadAccount()
    }

    @objc private func hideContents() { cover.isHidden = false }
    @objc private func revealContents() { cover.isHidden = true }
    @objc private func close() { dismiss(animated: !UIAccessibility.isReduceMotionEnabled) }
    @objc private func back() { if web.canGoBack { web.goBack() } else { close() } }

    @objc private func loadAccount() {
        notice.isHidden = true
        spinner.startAnimating()
        web.isHidden = true
        let path = consultant ? "/pro/login" : "/login"
        guard let url = URL(string: "https://" + host + path) else { failed(); return }
        web.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12))
    }

    private func failed() {
        spinner.stopAnimating()
        web.isHidden = true
        notice.isHidden = false
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme == "https" else { decisionHandler(.cancel); return }
        if url.host == host, url.port == nil || url.port == 443 {
            decisionHandler(.allow)
            return
        }
        if action.navigationType == .linkActivated && url.host == "t.me" { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            failed()
            decisionHandler(.cancel)
        } else { decisionHandler(.allow) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        spinner.stopAnimating()
        notice.isHidden = true
        web.isHidden = false
        navigationItem.leftBarButtonItem = web.canGoBack ?
            UIBarButtonItem(image: UIImage(systemName: "chevron.left"), style: .plain, target: self, action: #selector(back)) : nil
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed() }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed() }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { failed() }
}
