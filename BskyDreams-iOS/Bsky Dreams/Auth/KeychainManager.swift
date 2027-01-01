import Foundation
import Security

struct KeychainManager {
    private let service = "com.bskydreams.app"
    /// A test run keeps secrets in memory and never touches a keychain: a test Mac may
    /// have none, and one write then raises a dialog on the owner's screen (2027-01-01).
    static let underTests = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
        || NSClassFromString("XCTestCase") != nil
    private static let memoryLock = NSLock()
    nonisolated(unsafe) private static var memory: [String: Data] = [:]

    func saveSession(_ session: BskySession, key: String) {
        guard let data = try? JSONEncoder().encode(session) else { return }
        saveData(data, key: key)
    }

    func loadSession(key: String) -> BskySession? {
        guard let data = loadData(key: key) else { return nil }
        return try? JSONDecoder().decode(BskySession.self, from: data)
    }

    func deleteSession(key: String) {
        if Self.underTests { Self.memoryLock.withLock { Self.memory[key] = nil }; return }
        #if SHOTS
        // The capture build reads and writes no Keychain.
        #else
        let query: [CFString: Any] = [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: key
        ]
        SecItemDelete(query as CFDictionary)
        #endif
    }

    func saveData(_ data: Data, key: String) {
        if Self.underTests { Self.memoryLock.withLock { Self.memory[key] = data }; return }
        #if SHOTS
        // The capture build reads and writes no Keychain.
        #else
        let query: [CFString: Any] = [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: key,
            kSecValueData: data,
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlock
        ]
        SecItemDelete(query as CFDictionary)
        SecItemAdd(query as CFDictionary, nil)
        #endif
    }

    func loadData(key: String) -> Data? {
        if Self.underTests { return Self.memoryLock.withLock { Self.memory[key] } }
        #if SHOTS
        return nil   // the capture build reads no Keychain
        #else
        let query: [CFString: Any] = [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: key,
            kSecReturnData: true,
            kSecMatchLimit: kSecMatchLimitOne
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess, let data = result as? Data else { return nil }
        return data
        #endif
    }

    func saveString(_ value: String, key: String) {
        guard let data = value.data(using: .utf8) else { return }
        saveData(data, key: key)
    }

    func loadString(key: String) -> String? {
        guard let data = loadData(key: key) else { return nil }
        return String(data: data, encoding: .utf8)
    }
}
