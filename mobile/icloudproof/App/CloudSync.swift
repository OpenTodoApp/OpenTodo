import CloudKit
import Foundation
import UIKit

/// Moves records between the server inside the app and the person's private iCloud
/// database. What a record means and how two versions merge is decided in Go
/// (mobile/icloudproof/core); this only carries them.
actor CloudSync: CKSyncEngineDelegate {
    static let shared = CloudSync()
    static let container = "iCloud.app.open-todo.icloudproof"

    private static let zone = CKRecordZone.ID(zoneName: "OpenTodo")
    private static let recordType = "Entity"
    private static let field = "cells"

    private let stateFile = Server.folder.appendingPathComponent("sync-state.json")
    private let accountFile = Server.folder.appendingPathComponent("account.txt")
    private var engine: CKSyncEngine?
    private var looking: Task<Void, Never>?
    /// Set when the data on this phone belongs to another Apple Account, or its owner deleted
    /// the iCloud copy: nothing is sent or merged until a person decides.
    private var stopped: String?

    func start() {
        guard engine == nil else { return }
        let saved = (try? Data(contentsOf: stateFile)).flatMap { try? JSONDecoder().decode(CKSyncEngine.State.Serialization.self, from: $0) }
        let database = CKContainer(identifier: Self.container).privateCloudDatabase
        let engine = CKSyncEngine(CKSyncEngine.Configuration(database: database, stateSerialization: saved, delegate: self))
        self.engine = engine
        if saved == nil { engine.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: Self.zone))]) }
        log("Started")
        looking = Task { [weak self] in
            while !Task.isCancelled {
                await self?.queueChanges()
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }

    /// Hands the engine what this phone changed since the last look.
    func queueChanges() {
        guard let engine, stopped == nil else { return }
        do {
            let waiting = Set(engine.state.pendingRecordZoneChanges)
            let new = try Server.changed()
                .map { CKSyncEngine.PendingRecordZoneChange.saveRecord(CKRecord.ID(recordName: $0, zoneID: Self.zone)) }
                .filter { !waiting.contains($0) }
            if !new.isEmpty { engine.state.add(pendingRecordZoneChanges: new) }
        } catch { log("Reading changes: \(error.localizedDescription)") }
    }

    /// Both ways now, instead of when the system finds it convenient.
    func syncNow() async {
        guard let engine else { return }
        if let stopped { return log(stopped) }
        do {
            queueChanges()
            try await engine.fetchChanges()
            queueChanges()
            try await engine.sendChanges()
            note { $0.lastSync = Date() }
        } catch { log("Sync now: \(error.localizedDescription)") }
    }

    // MARK: CKSyncEngineDelegate

    func nextRecordZoneChangeBatch(_ context: CKSyncEngine.SendChangesContext, syncEngine: CKSyncEngine) async -> CKSyncEngine.RecordZoneChangeBatch? {
        guard stopped == nil else { return nil }
        let scope = context.options.scope
        let pending = syncEngine.state.pendingRecordZoneChanges.filter { scope.contains($0) }
        return await CKSyncEngine.RecordZoneChangeBatch(pendingChanges: pending) { id in
            await self.record(id, syncEngine: syncEngine)
        }
    }

    private func record(_ id: CKRecord.ID, syncEngine: CKSyncEngine) -> CKRecord? {
        do {
            let out = try Server.outgoing(id.recordName)
            let record = out.system.flatMap(Self.unpack) ?? CKRecord(recordType: Self.recordType, recordID: id)
            // Encrypted by the system with the person's own keys: Apple calls it encryptedValues.
            record.encryptedValues[Self.field] = out.cells
            return record
        } catch {
            log("\(id.recordName): \(error.localizedDescription)")
            syncEngine.state.remove(pendingRecordZoneChanges: [.saveRecord(id)])
            return nil
        }
    }

    func handleEvent(_ event: CKSyncEngine.Event, syncEngine: CKSyncEngine) async {
        switch event {
        case let .stateUpdate(update):
            do { try JSONEncoder().encode(update.stateSerialization).write(to: stateFile, options: .atomic) }
            catch { log("Saving the sync state: \(error.localizedDescription)") }
        case let .accountChange(change):
            account(change.changeType, syncEngine)
        case let .fetchedDatabaseChanges(changes):
            for deletion in changes.deletions where deletion.zoneID == Self.zone { zoneGone(deletion.reason, syncEngine) }
        case let .fetchedRecordZoneChanges(changes):
            guard stopped == nil else { return }
            merge(changes.modifications.map(\.record))
            queueChanges()
        case let .sentRecordZoneChanges(sent):
            saved(sent, syncEngine)
        case .didFetchChanges, .didSendChanges:
            note { $0.lastSync = Date() }
        default:
            break
        }
    }

    private func merge(_ records: [CKRecord]) {
        let incoming = records.compactMap { r -> Server.Record? in
            guard r.recordType == Self.recordType, let cells = r.encryptedValues[Self.field] as? Data else { return nil }
            return Server.Record(name: r.recordID.recordName, cells: cells, system: Self.pack(r))
        }
        guard !incoming.isEmpty else { return }
        do {
            try Server.merge(incoming)
            log("Received \(incoming.count)")
        } catch { log("Merging \(incoming.count): \(error.localizedDescription)") }
    }

    private func saved(_ sent: CKSyncEngine.Event.SentRecordZoneChanges, _ engine: CKSyncEngine) {
        for r in sent.savedRecords {
            guard let cells = r.encryptedValues[Self.field] as? Data else { continue }
            do { try Server.sent(Server.Record(name: r.recordID.recordName, cells: cells, system: Self.pack(r))) }
            catch { log("\(r.recordID.recordName): \(error.localizedDescription)") }
        }
        if !sent.savedRecords.isEmpty { log("Sent \(sent.savedRecords.count)") }
        for failure in sent.failedRecordSaves {
            let id = failure.record.recordID
            switch failure.error.code {
            case .serverRecordChanged:
                if let theirs = failure.error.serverRecord { merge([theirs]) }
            case .zoneNotFound:
                engine.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: Self.zone))])
                try? Server.forget(id.recordName)
            case .unknownItem:
                try? Server.forget(id.recordName)
            case .quotaExceeded:
                log("iCloud is full: the changes stay on this phone")
            case .networkFailure, .networkUnavailable, .zoneBusy, .serviceUnavailable, .notAuthenticated, .operationCancelled, .requestRateLimited:
                break // The engine tries these again.
            default:
                log("\(id.recordName): \(failure.error.localizedDescription)")
            }
        }
        // Whatever is still newer here, merged conflicts included, goes out again.
        queueChanges()
    }

    /// One phone's data never goes to another person's iCloud, nor theirs into it.
    private func account(_ change: CKSyncEngine.Event.AccountChange.ChangeType, _ engine: CKSyncEngine) {
        let known = try? String(contentsOf: accountFile, encoding: .utf8)
        switch change {
        case let .signIn(user), let .switchAccounts(_, user):
            if let known, known != user.recordName {
                return stop("This phone holds another Apple Account's tasks. Sync is off; delete the app to start again.")
            }
            stopped = nil
            note { $0.stopped = nil }
            do { try user.recordName.write(to: accountFile, atomically: true, encoding: .utf8) }
            catch { return stop("Could not remember the Apple Account: \(error.localizedDescription)") }
            engine.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: Self.zone))])
            queueChanges()
            log("iCloud account ready")
        case .signOut:
            log("Signed out of iCloud: the tasks stay on this phone")
        @unknown default:
            break
        }
    }

    private func zoneGone(_ reason: CKDatabase.DatabaseChange.Deletion.Reason, _ engine: CKSyncEngine) {
        if reason == .purged {
            return stop("The iCloud data was deleted in Settings. Sync is off; the tasks stay on this phone.")
        }
        // Deleted or reset by the system: this phone's copy goes up again.
        log("iCloud lost its copy: sending everything again")
        engine.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: Self.zone))])
        do { try Server.forget() } catch { log(error.localizedDescription) }
        queueChanges()
    }

    private func stop(_ why: String) {
        stopped = why
        note { $0.stopped = why }
        log(why)
    }

    // MARK: Record bookkeeping

    private static func pack(_ record: CKRecord) -> Data {
        let coder = NSKeyedArchiver(requiringSecureCoding: true)
        record.encodeSystemFields(with: coder)
        coder.finishEncoding()
        return coder.encodedData
    }

    private static func unpack(_ data: Data) -> CKRecord? {
        guard let coder = try? NSKeyedUnarchiver(forReadingFrom: data) else { return nil }
        coder.requiresSecureCoding = true
        defer { coder.finishDecoding() }
        return CKRecord(coder: coder)
    }

    private func log(_ line: String) { note { $0.add(line) } }

    private nonisolated func note(_ change: @escaping @MainActor (SyncReport) -> Void) {
        Task { @MainActor in change(SyncReport.shared) }
    }
}

/// What the proof's own screen shows.
@MainActor
final class SyncReport: ObservableObject {
    static let shared = SyncReport()

    struct Line: Identifiable {
        let id = UUID()
        let at = Date()
        let text: String
    }

    @Published var lastSync: Date?
    @Published var stopped: String?
    @Published private(set) var lines: [Line] = []

    func add(_ text: String) {
        lines.insert(Line(text: text), at: 0)
        if lines.count > 200 { lines.removeLast() }
    }
}
