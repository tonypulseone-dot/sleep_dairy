import SwiftUI
import WebKit
import UIKit

@main
struct StillupApp: App {
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            ZStack {
                HostView().ignoresSafeArea(.container, edges: .all)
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

// Passes the window safe-area overlap as CSS custom properties (--top/--bottom/--left/--right)
// so both the role picker and the online app render edge-to-edge full screen.
@MainActor
final class SafeAreaWebView: WKWebView {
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
        let insets = window.safeAreaInsets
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

private struct HostView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> StillupHostController {
        StillupHostController()
    }

    func updateUIViewController(_ uiViewController: StillupHostController, context: Context) {}
}

@MainActor
private final class StillupHostController: UIViewController, WKNavigationDelegate, WKScriptMessageHandlerWithReply, WKScriptMessageHandler {
    private let host = "stillup.ru"
    private let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")

    private lazy var roleWeb: SafeAreaWebView = {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "StillupNative/1"
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "diary")
        let view = SafeAreaWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.isOpaque = false
        view.backgroundColor = .systemBackground
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.keyboardDismissMode = .interactive
        return view
    }()

    private lazy var onlineWeb: SafeAreaWebView = {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "StillupAccount/1"
        config.userContentController.add(self, name: "appearance")
        let view = SafeAreaWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.isOpaque = false
        view.backgroundColor = .systemBackground
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.automaticallyAdjustsScrollIndicatorInsets = true
        view.scrollView.keyboardDismissMode = .interactive
        view.isHidden = true
        return view
    }()

    private let spinner = UIActivityIndicatorView(style: .large)
    private let notice = UIStackView()
    private var currentPath: String = "/login"

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        let label = UILabel()
        label.text = "Не удалось подключиться к серверу. Проверьте интернет и попробуйте снова."
        label.textAlignment = .center
        label.numberOfLines = 0
        label.font = .preferredFont(forTextStyle: .body)

        let retry = UIButton(type: .system)
        retry.configuration = .filled()
        retry.configuration?.title = "Повторить"
        retry.addTarget(self, action: #selector(reloadOnline), for: .touchUpInside)

        let backToRoles = UIButton(type: .system)
        backToRoles.configuration = .tinted()
        backToRoles.configuration?.title = "К выбору роли"
        backToRoles.addTarget(self, action: #selector(showRolePicker), for: .touchUpInside)

        notice.axis = .vertical
        notice.spacing = 14
        notice.addArrangedSubview(label)
        notice.addArrangedSubview(retry)
        notice.addArrangedSubview(backToRoles)
        notice.isHidden = true

        for item in [roleWeb, onlineWeb, spinner, notice] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }

        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            roleWeb.topAnchor.constraint(equalTo: view.topAnchor),
            roleWeb.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            roleWeb.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            roleWeb.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            onlineWeb.topAnchor.constraint(equalTo: view.topAnchor),
            onlineWeb.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            onlineWeb.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            onlineWeb.trailingAnchor.constraint(equalTo: view.trailingAnchor),

            spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),

            notice.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            notice.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            notice.widthAnchor.constraint(equalTo: safe.widthAnchor, multiplier: 0.82),
        ])

        loadRolePicker()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(keyboardWillHide),
            name: UIResponder.keyboardWillHideNotification,
            object: nil
        )
    }

    @objc private func keyboardWillHide() {
        let sv = onlineWeb.scrollView
        let maxY = max(0, sv.contentSize.height - sv.bounds.height)
        let clampedY = min(max(0, sv.contentOffset.y), maxY)
        if sv.contentOffset.x != 0 || sv.contentOffset.y != clampedY {
            sv.setContentOffset(CGPoint(x: 0, y: clampedY), animated: true)
        }
    }

    // The host controller lives for the whole app session, so script handlers are never removed.

    private func isAllowedLocalPage(_ url: URL?) -> Bool {
        guard let url, url.isFileURL, let page else { return false }
        return url.standardizedFileURL.path == page.standardizedFileURL.path
    }

    private func loadRolePicker() {
        guard let page else {
            roleWeb.loadHTMLString("<h2>Не удалось открыть приложение. Пересоберите ресурсы Web.</h2>", baseURL: nil)
            return
        }
        roleWeb.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    private func openOnline(role: String) {
        currentPath = role == "consultant" ? "/pro/login" : "/login"
        roleWeb.isHidden = true
        reloadOnline()
    }

    @objc private func reloadOnline() {
        notice.isHidden = true
        onlineWeb.isHidden = true
        spinner.startAnimating()
        guard let url = URL(string: "https://" + host + currentPath) else {
            showOnlineError()
            return
        }
        onlineWeb.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15))
    }

    @objc private func showRolePicker() {
        onlineWeb.stopLoading()
        spinner.stopAnimating()
        notice.isHidden = true
        onlineWeb.isHidden = true
        roleWeb.isHidden = false
        view.window?.overrideUserInterfaceStyle = .unspecified
        roleWeb.syncInsets(force: true)
    }

    private func showOnlineError() {
        spinner.stopAnimating()
        onlineWeb.isHidden = true
        notice.isHidden = false
    }

    private func applyStyle(_ value: String) {
        view.window?.overrideUserInterfaceStyle =
            value == "dark" ? .dark : (value == "light" ? .light : .unspecified)
    }

    private func syncThemeFromOnlineWeb() {
        onlineWeb.evaluateJavaScript("document.documentElement.dataset.theme") { [weak self] result, _ in
            if let theme = result as? String {
                self?.applyStyle(theme)
            }
        }
    }

    // MARK: - WKScriptMessageHandler (appearance updates from stillup.ru)
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "appearance", let theme = message.body as? String else { return }
        applyStyle(theme)
    }

    // MARK: - WKScriptMessageHandlerWithReply (local role picker only)
    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        guard message.webView === roleWeb,
              message.frameInfo.isMainFrame,
              isAllowedLocalPage(message.frameInfo.request.url),
              let body = message.body as? [String: String] else {
            replyHandler(nil, "Нет доступа")
            return
        }
        switch body["action"] {
        case "account":
            guard let role = body["data"], ["parent", "consultant"].contains(role) else {
                replyHandler(nil, "Не удалось открыть вход")
                return
            }
            openOnline(role: role)
            replyHandler(true, nil)
        case "appearance":
            applyStyle(body["data"] ?? "system")
            replyHandler(true, nil)
        case "ready":
            roleWeb.syncInsets(force: true)
            #if DEBUG
            checkLayout(roleWeb)
            checkService()
            #endif
            replyHandler(true, nil)
        default:
            replyHandler(nil, "Неизвестная команда")
        }
    }

    // MARK: - WKNavigationDelegate
    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = action.request.url else {
            decisionHandler(.cancel)
            return
        }
        if webView === roleWeb {
            decisionHandler(isAllowedLocalPage(url) ? .allow : .cancel)
            return
        }
        guard url.scheme == "https" else {
            decisionHandler(.cancel)
            return
        }
        if url.host == host, url.port == nil || url.port == 443 {
            if url.path == "/welcome" {
                showRolePicker()
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
            return
        }
        if action.navigationType == .linkActivated && url.host == "t.me" {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor response: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        if webView === onlineWeb, response.isForMainFrame,
           let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            showOnlineError()
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === roleWeb {
            roleWeb.syncInsets(force: true)
            return
        }
        spinner.stopAnimating()
        notice.isHidden = true
        onlineWeb.isHidden = false
        onlineWeb.syncInsets(force: true)
        syncThemeFromOnlineWeb()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if webView === onlineWeb && (error as NSError).code != NSURLErrorCancelled {
            showOnlineError()
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if webView === onlineWeb && (error as NSError).code != NSURLErrorCancelled {
            showOnlineError()
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === roleWeb {
            loadRolePicker()
        } else {
            showOnlineError()
        }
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
            var report: [String: Any] = ["run": ProcessInfo.processInfo.processIdentifier]
            do {
                let (data, response) = try await session.data(from: URL(string: "https://stillup.ru/api/health")!)
                let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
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

    private func checkLayout(_ view: SafeAreaWebView) {
        guard ProcessInfo.processInfo.arguments.contains("-StillupCheckLayout") else { return }
        Task { @MainActor [weak view] in
            try? await Task.sleep(for: .seconds(1))
            guard let view, let window = view.window, let scene = window.windowScene else { return }
            let script = """
            (() => {
              const box = s => document.querySelector(s)?.getBoundingClientRect();
              const hit = el => el ? document.elementFromPoint(el.x+el.width/2,el.y+el.height/2) : null;
              const parent = box('[data-role=parent]');
              const consultant = box('[data-role=consultant]');
              const intro = box('.welcomeIntro');
              return {
                width: innerWidth,
                height: innerHeight,
                parent: !!hit(parent)?.closest('[data-role=parent]'),
                consultant: !!hit(consultant)?.closest('[data-role=consultant]'),
                offlineRemoved: !document.querySelector('.localChoice'),
                visible: document.visibilityState === 'visible',
                top: intro ? intro.top : 0,
                bottom: consultant ? innerHeight - consultant.bottom : 0,
                fonts: document.fonts.status === 'loaded'
              };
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
}
