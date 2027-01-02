import Foundation

/// The OpenTodo server inside the app (mobile/icloudproof/lib), called from one queue so a
/// slow answer never holds up the screen.
enum Server {
    /// Fixed, because the web app's own copy of the data belongs to this address.
    static let port: Int32 = 47615
    static let origin = "http://localhost:47615"

    struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    private struct Reply<T: Decodable>: Decodable {
        let ok: T?
        let error: String?
    }

    /// One entity's fields with their clocks, as bytes this app never reads.
    struct Record: Codable {
        var name: String
        var cells: Data
        var system: Data?
    }

    struct Status: Decodable {
        let records: Int
        let waiting: Int
        let unknown: Int
        let refused: [String: Int]
        let print: String
    }

    static let folder: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var dir = base.appendingPathComponent("icloud-proof", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        // A backup restored on a second phone would be the same device twice.
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? dir.setResourceValues(values)
        return dir
    }()

    private static func read<T: Decodable>(_ text: UnsafeMutablePointer<CChar>?) throws -> T {
        guard let text else { throw Failure(message: "no answer") }
        defer { OTFree(text) }
        let reply = try JSONDecoder().decode(Reply<T>.self, from: Data(bytes: text, count: strlen(text)))
        if let error = reply.error { throw Failure(message: error) }
        guard let ok = reply.ok else { throw Failure(message: "empty answer") }
        return ok
    }

    private static func give<T: Decodable>(_ text: String, _ call: (UnsafeMutablePointer<CChar>?) -> UnsafeMutablePointer<CChar>?) throws -> T {
        guard let copy = strdup(text) else { throw Failure(message: "out of memory") }
        defer { free(copy) }
        return try read(call(copy))
    }

    /// Starts the server and answers the session that signs the web view in.
    static func start(version: String) throws -> String {
        try give(folder.path) { dir in
            guard let v = strdup(version) else { return nil }
            defer { free(v) }
            return OTStart(dir, port, v)
        }
    }

    static func listen() throws { let _: Bool = try read(OTListen()) }
    static func changed() throws -> [String] { try read(OTChanged()) }
    static func outgoing(_ name: String) throws -> Record { try give(name) { OTOutgoing($0) } }
    static func sent(_ record: Record) throws { let _: Bool = try give(text(record)) { OTSent($0) } }
    static func merge(_ records: [Record]) throws { let _: Bool = try give(text(records)) { OTMerge($0) } }
    /// Makes one record go out as new, or every record.
    static func forget(_ name: String = "") throws { let _: Bool = try give(name) { OTForget($0) } }
    static func status() throws -> Status { try read(OTStatus()) }

    private static func text<T: Encodable>(_ value: T) throws -> String {
        String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
    }
}
