// macOS: download online-only Dropbox files through coordinated reads.
// Reads only the specified competition/round prefix. Prints no file contents.
import Foundation

final class DownloadProgress: @unchecked Sendable {
    private let lock = NSLock()
    private var completed = 0
    private var failures = 0

    func record(success: Bool, total: Int) {
        lock.lock()
        defer { lock.unlock() }
        completed += 1
        if !success { failures += 1 }
        if completed.isMultiple(of: 10) || completed == total {
            print("Downloaded/read \(completed)/\(total) files; failures: \(failures)")
            fflush(stdout)
        }
    }

    var failed: Bool {
        lock.lock()
        defer { lock.unlock() }
        return failures > 0
    }
}

let arguments = Array(CommandLine.arguments.dropFirst())
guard arguments.count == 2,
      arguments[1].range(of: "^esai-[A-Za-z0-9_-]+__R0[1-7]__$", options: .regularExpression) != nil else {
    print("Usage: swift scripts/download-submissions.swift PRIVATE_DROPBOX_FOLDER COMPETITION__R01__")
    exit(1)
}
let folder = URL(fileURLWithPath: arguments[0], isDirectory: true)
let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
    .filter { file in
        file.lastPathComponent.hasPrefix(arguments[1]) &&
        (["csv", "tsv", "txt"].contains(file.pathExtension) || file.lastPathComponent.hasSuffix(".receipt.json"))
    }
guard !files.isEmpty else {
    print("No matching files. Wait for Dropbox sync before collecting.")
    exit(1)
}
let progress = DownloadProgress()
let queue = OperationQueue()
queue.maxConcurrentOperationCount = 4
for file in files {
    queue.addOperation {
        var coordinationError: NSError?
        var readable = false
        NSFileCoordinator().coordinate(readingItemAt: file, options: [], error: &coordinationError) { url in
            do {
                readable = try !Data(contentsOf: url).isEmpty
            } catch {
                readable = false
            }
        }
        progress.record(success: readable && coordinationError == nil, total: files.count)
    }
}
queue.waitUntilAllOperationsAreFinished()
if progress.failed { exit(1) }
