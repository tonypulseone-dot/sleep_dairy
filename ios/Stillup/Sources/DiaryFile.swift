import Foundation

struct DiaryFile {
    let directory: URL

    init(base: URL = URL.applicationSupportDirectory) {
        directory = base.appendingPathComponent("Stillup", isDirectory: true)
    }

    private var file: URL { directory.appendingPathComponent("diary.json") }

    func read() throws -> String? {
        do {
            let text = try String(contentsOf: file, encoding: .utf8)
            guard !text.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
            return text
        } catch CocoaError.fileReadNoSuchFile {
            return nil
        }
    }

    func save(_ text: String) throws {
        let data = Data(text.utf8)
        guard data.count <= 8_000_000,
              let value = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              value["records"] is [Any] else { throw CocoaError(.fileWriteInvalidFileName) }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var folder = directory
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try folder.setResourceValues(flags)
        #if os(iOS)
        try data.write(to: file, options: [.atomic, .completeFileProtection])
        #else
        try data.write(to: file, options: .atomic)
        #endif
    }

    func clear() throws {
        do { try FileManager.default.removeItem(at: file) }
        catch CocoaError.fileNoSuchFile { return }
    }
}
