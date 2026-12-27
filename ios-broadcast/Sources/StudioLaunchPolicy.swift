import Foundation

// Local, in-memory consent only: cannot arm via server/room and cannot select public.
struct CameraLaunchIntent {
    private(set) var isArmed = false
    mutating func arm(confirmed: Bool, configured: Bool, account: Bool, cameraClosed: Bool) {
        isArmed = confirmed && configured && account && cameraClosed
    }
    mutating func consume() -> Bool {
        let value = isArmed; isArmed = false; return value
    }
    mutating func cancel() { isArmed = false }
}

enum StudioEditorialPolicy {
    static func scene(_ requested: String, onYouTube: Bool) -> String {
        onYouTube && requested == "sponsor" ? "camera" : requested
    }
    static func permittedClip(fileExtension ext: String, bytes: Int, duration: Double) -> Bool {
        ["mp4","mov","m4v"].contains(ext.lowercased()) && bytes > 0 && bytes <= 100 * 1024 * 1024 &&
        duration.isFinite && duration > 0 && duration <= 120
    }
}
