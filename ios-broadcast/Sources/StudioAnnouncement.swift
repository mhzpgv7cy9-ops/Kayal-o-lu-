import AVFoundation
import CoreImage
import HaishinKit
import Foundation

struct StudioAnnouncement: Sendable {
    static let maxBytes = 100 * 1024 * 1024
    static let maxSeconds = 120.0
    let url: URL
    let duration: Double
    let name: String

    // Private on-device copy only. No third-party upload, URL playback or network transfer.
    static func load(_ source: URL) async throws -> Self {
        let allowed = source.startAccessingSecurityScopedResource()
        defer { if allowed { source.stopAccessingSecurityScopedResource() } }
        let type = source.pathExtension.lowercased()
        guard ["mp4","mov","m4v"].contains(type) else { throw StudioError.invalidResponse }
        let info = try source.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
        guard info.isRegularFile == true, let size = info.fileSize, size > 0, size <= maxBytes else { throw StudioError.invalidResponse }
        let destination = FileManager.default.temporaryDirectory.appendingPathComponent("club-announcement-" + UUID().uuidString).appendingPathExtension(type)
        do {
            try FileManager.default.copyItem(at: source, to: destination)
            let asset = AVURLAsset(url: destination)
            let duration = try await asset.load(.duration).seconds
            let tracks = try await asset.loadTracks(withMediaType: .video)
            guard StudioEditorialPolicy.permittedClip(fileExtension: type, bytes: size, duration: duration), !tracks.isEmpty,
                  try await asset.load(.isPlayable) else { throw StudioError.invalidResponse }
            return Self(url: destination, duration: duration, name: source.lastPathComponent)
        } catch {
            try? FileManager.default.removeItem(at: destination)
            throw error
        }
    }
    func remove() { try? FileManager.default.removeItem(at: url) }
}

// HaishinKit AssetScreenObject consumes actual video samples and composites them
// into MediaMixer's outgoing frame. The separate overlay stays above the clip.
@ScreenActor
func startAnnouncementVideo(_ url: URL, mixer: MediaMixer) async throws {
    let screen = await mixer.screen
    let overlay = screen.findById("club-operator-overlay")
    let size = screen.size
    guard size.width > 0, size.height > 0 else { throw StudioError.invalidResponse }
    // Remove any prior announcement without affecting the camera.
    if let old = screen.findById("club-announcement-video") as? AssetScreenObject {
        old.cancelReading(); screen.removeChild(old)
    }
    if let old = screen.findById("club-announcement-background") { screen.removeChild(old) }
    let background = ImageScreenObject(id: "club-announcement-background")
    background.size = size
    background.ciImage = CIImage(color: CIColor(red: 0, green: 0, blue: 0, alpha: 1)).cropped(to: CGRect(origin: .zero, size: size))
    let asset = AssetScreenObject(id: "club-announcement-video")
    asset.size = size
    asset.horizontalAlignment = .center
    asset.verticalAlignment = .middle
    asset.videoGravity = .resizeAspect
    asset.isLooping = false
    try asset.startReading(AVURLAsset(url: url))
    guard asset.isReading else { asset.cancelReading(); throw StudioError.invalidResponse }
    // Keep the watermark/branding separate and at the top of the compositing order.
    if let overlay { screen.removeChild(overlay) }
    do {
        try screen.addChild(background)
        try screen.addChild(asset)
        if let overlay { try screen.addChild(overlay) }
    } catch {
        asset.cancelReading()
        screen.removeChild(asset); screen.removeChild(background)
        if let overlay, overlay.parent == nil { try? screen.addChild(overlay) }
        throw error
    }
}
@ScreenActor
func announcementVideoReading(mixer: MediaMixer) async -> Bool {
    let screen = await mixer.screen
    return (screen.findById("club-announcement-video") as? AssetScreenObject)?.isReading == true
}
@ScreenActor
func stopAnnouncementVideo(mixer: MediaMixer) async {
    let screen = await mixer.screen
    if let asset = screen.findById("club-announcement-video") as? AssetScreenObject {
        asset.cancelReading(); screen.removeChild(asset)
    }
    if let background = screen.findById("club-announcement-background") { screen.removeChild(background) }
}
