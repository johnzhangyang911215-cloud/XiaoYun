import Foundation
import Darwin
import IOKit.pwr_mgt

/// An independent sign. The task state, including approvals, always travels alongside it.
enum DeskSign: String, Codable, CaseIterable {
    case overtime, office
    var title: String { self == .overtime ? "远程加班中" : "远程办公中" }
}

enum SignMode: Int, CaseIterable {
    case automatic, hour, always, off
    var label: String {
        switch self {
        case .automatic: return "跟随 UU 被控状态"
        case .hour: return "手动显示 1 小时"
        case .always: return "一直显示"
        case .off: return "关闭提示"
        }
    }
    static func current(_ defaults: UserDefaults, at now: Date) -> SignMode {
        let selected = SignMode(rawValue: defaults.integer(forKey: "signMode")) ?? .automatic
        if selected == .hour && defaults.double(forKey: "signUntil") <= now.timeIntervalSince1970 {
            return .automatic
        }
        return selected
    }
}

enum UUSignal: String {
    case active, inactive, unavailable

    // UU 4.49.1 on this Mac uses separate power assertions for its resident client
    // and controlled-side server. Only the latter's display assertion is relevant.
    static func read() -> UUSignal {
        var ref: Unmanaged<CFDictionary>?
        let result = IOPMCopyAssertionsByProcess(&ref)
        guard let dictionary = ref?.takeRetainedValue(), result == kIOReturnSuccess,
              let owners = dictionary as? [NSNumber:[[String:Any]]] else { return .unavailable }
        return classify(owners) { pid in
            var buf = [CChar](repeating: 0, count: 4096)
            guard proc_pidpath(pid, &buf, UInt32(buf.count)) > 0 else { return nil }
            return String(cString: buf)
        }
    }

    static func classify(_ owners: [NSNumber:[[String:Any]]], path: (pid_t) -> String?) -> UUSignal {
        var unknown = false
        for (pid, items) in owners where items.contains(where: {
            $0["AssertType"] as? String == "PreventUserIdleDisplaySleep" &&
            $0["AssertName"] as? String == "UURemote Disable Display Sleep" &&
            (($0["AssertLevel"] as? NSNumber)?.intValue ?? 0) > 0
        }) {
            // Only resolve a path after an exact match. No window titles, logs or account data.
            guard let file = path(pid.int32Value) else { unknown = true; continue }
            if file.hasSuffix("/UURemote.app/Contents/Helpers/UURemoteServer") { return .active }
        }
        return unknown ? .unavailable : .inactive
    }
}

struct SignController {
    private var lastActive: Date?
    mutating func resolve(mode: SignMode, title: DeskSign, signal: UUSignal, at now: Date) -> DeskSign? {
        guard mode == .automatic else {
            lastActive = nil
            return mode == .off ? nil : title
        }
        if signal == .active { lastActive = now }
        // Tolerate brief reconnects, then clear even if the OS query becomes unavailable.
        if let last = lastActive, (0..<4).contains(now.timeIntervalSince(last)) { return title }
        lastActive = nil
        return nil
    }
}
