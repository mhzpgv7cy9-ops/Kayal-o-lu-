import AVFoundation
import HaishinKit
import RTMPHaishinKit
import SwiftUI
import VideoToolbox

@MainActor
final class StudioModel: ObservableObject {
    @Published var authenticated = false
    @Published var busy = false
    @Published var preview = false
    @Published var sending = false
    @Published var message = "Yönetici girişi gerekli."
    @Published var matches: [ClubMatch] = []
    @Published var sponsors: [ClubSponsor] = []
    @Published var selectedID = ""
    @Published var selectedSponsor = ""
    @Published var scene: StudioScene = .camera
    @Published var showScore = true
    @Published var showLogo = true
    private var sponsorData: Data?
    private let client = ClubClient()
    private let mixer = MediaMixer()
    private var previewView: MTHKView?
    private var connection: RTMPConnection?
    private var stream: RTMPStream?
    private var statusTask: Task<Void, Never>?
    private var refreshTask: Task<Void, Never>?
    private var operation = 0
    var match: ClubMatch? { matches.first { $0.id == selectedID } }

    func login(_ password: String) async {
        guard !busy else { return }
        busy = true; defer { busy = false }
        do {
            try await client.login(password: password)
            authenticated = true
            await refresh()
            message = "Hazır. Kamera provası açılabilir."
        } catch { message = "Giriş başarısız. Parolayı ve bağlantıyı kontrol edin." }
    }
    func refresh() async {
        guard authenticated else { return }
        do {
            let data = try await client.content()
            matches = data.matches.sorted {
                if $0.status == "live" && $1.status != "live" { return true }
                if $1.status == "live" && $0.status != "live" { return false }
                if $0.status == "scheduled" && $1.status != "scheduled" { return true }
                if $1.status == "scheduled" && $0.status != "scheduled" { return false }
                return $0.date < $1.date
            }
            sponsors = data.sponsors
            if selectedID.isEmpty { selectedID = matches.first?.id ?? "" }
            await updateOverlay()
        } catch { message = "Kulüp verisi alınamadı; mevcut grafik korunuyor." }
    }
    func changeSponsor() async {
        let id = selectedSponsor
        let data = await client.sponsorImage(sponsors.first { $0.id == id }?.image)
        guard selectedSponsor == id else { return }
        sponsorData = data
        await updateOverlay()
    }
    func updateOverlay(rehearsalOverride: Bool? = nil) async {
        guard preview, let data = StudioGraphics.make(match: match, scene: scene, showScore: showScore,
            showLogo: showLogo, sponsorName: sponsors.first { $0.id == selectedSponsor }?.name ?? "",
            sponsorData: sponsorData, rehearsal: rehearsalOverride ?? !sending) else { return }
        do { try await setBroadcastOverlay(data, mixer: mixer) }
        catch { message = "Yayın grafiği hazırlanamadı." }
    }
    private func permission(_ kind: AVMediaType) async -> Bool {
        if AVCaptureDevice.authorizationStatus(for: kind) == .authorized { return true }
        return await AVCaptureDevice.requestAccess(for: kind)
    }
    func openPreview() async {
        guard authenticated, !busy, !preview else { return }
        busy = true; operation += 1; let current = operation
        defer { if current == operation { busy = false } }
        do {
            guard await permission(.video), await permission(.audio), current == operation,
                  let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) else { throw StudioError.noCamera }
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.playAndRecord, mode: .videoRecording, options: [.defaultToSpeaker])
            try audio.setActive(true)
            var settings = await mixer.videoMixerSettings
            settings.mode = .offscreen
            await mixer.setVideoMixerSettings(settings)
            await mixer.setVideoOrientation(.landscapeRight)
            try await mixer.setFrameRate(30)
            try await mixer.attachVideo(camera, track: 0)
            try await mixer.attachAudio(AVCaptureDevice.default(for: .audio))
            guard current == operation else { await mixer.stopRunning(); return }
            if let view = previewView { await mixer.addOutput(view) }
            await mixer.startRunning()
            preview = true
            UIApplication.shared.isIdleTimerDisabled = true
            await updateOverlay()
            message = "DENEME • Kamera ve mikrofon açık. YouTube’a gönderim yok."
            refreshTask?.cancel()
            refreshTask = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 15_000_000_000)
                    guard !Task.isCancelled, let self else { break }
                    await self.refresh()
                }
            }
        } catch {
            await mixer.stopRunning()
            try? await mixer.attachVideo(nil)
            try? await mixer.attachAudio(nil)
            message = "Kamera / mikrofon açılamadı. İzinleri kontrol edin."
        }
    }
    func startYouTube(key: String) async {
        guard authenticated, preview, !busy, !sending, match != nil else { return }
        let cleaned = key.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (8...128).contains(cleaned.count), cleaned.range(of: "^[A-Za-z0-9_-]+$", options: .regularExpression) != nil else { message = "YouTube yayın anahtarını kontrol edin."; return }
        busy = true; operation += 1; let current = operation
        defer { if current == operation { busy = false } }
        do {
            guard try await client.authenticated(), current == operation else { throw StudioError.auth }
            let conn = RTMPConnection()
            let output = RTMPStream(connection: conn)
            connection = conn; stream = output
            var video = await output.videoSettings
            video.videoSize = CGSize(width: 1280, height: 720)
            video.bitRate = 4_000_000
            video.profileLevel = kVTProfileLevel_H264_Main_AutoLevel as String
            video.maxKeyFrameIntervalDuration = 2
            video.expectedFrameRate = 30
            video.allowFrameReordering = false
            try await output.setVideoSettings(video)
            var audio = await output.audioSettings
            audio.bitRate = 128_000
            try await output.setAudioSettings(audio)
            await mixer.addOutput(output)
            message = "YouTube RTMPS bağlantısı kuruluyor…"
            _ = try await conn.connect("rtmps://a.rtmps.youtube.com:443/live2")
            guard current == operation else { try? await conn.close(); return }
            // Stream key is kept only in process memory and never logged/stored/uploaded to the club app.
            await updateOverlay(rehearsalOverride: false)
            _ = try await output.publish(cleaned)
            guard current == operation else { _ = try? await output.close(); try? await conn.close(); return }
            sending = true
            message = "YouTube’a görüntü gönderiliyor. Yayın durumunu YouTube Studio’dan doğrulayın."
            statusTask = Task { [weak self] in
                for await status in await conn.status {
                    if Task.isCancelled { break }
                    if status.code == RTMPConnection.Code.connectClosed.rawValue || status.level == "error" {
                        await self?.stopYouTube()
                        self?.message = "YouTube bağlantısı koptu. Yeniden bağlanmadan önce bağlantıyı kontrol edin."
                        break
                    }
                }
            }
        } catch {
            await stopYouTube()
            message = "YouTube bağlantısı kurulamadı. Anahtarı, yayın ayarlarını ve interneti kontrol edin."
        }
    }
    func stopYouTube() async {
        operation += 1
        statusTask?.cancel(); statusTask = nil
        sending = false
        if let stream { await mixer.removeOutput(stream); _ = try? await stream.close() }
        if let connection { try? await connection.close() }
        stream = nil; connection = nil; busy = false
        await updateOverlay()
        message = "YouTube gönderimi durdu. Kamera prova modunda."
    }
    func closePreview() async {
        await stopYouTube()
        refreshTask?.cancel(); refreshTask = nil
        preview = false
        await mixer.stopRunning()
        try? await mixer.attachVideo(nil)
        try? await mixer.attachAudio(nil)
        if let previewView { await mixer.removeOutput(previewView) }
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        UIApplication.shared.isIdleTimerDisabled = false
        message = "Kamera ve mikrofon kapalı."
    }
    func logout() async {
        await closePreview()
        await client.logout()
        authenticated = false
        message = "Yönetici oturumu kapatıldı."
    }
}
extension StudioModel: MTHKViewRepresentable.PreviewSource {
    nonisolated func connect(to view: MTHKView) {
        Task { @MainActor in
            if let old = self.previewView { await self.mixer.removeOutput(old) }
            self.previewView = view
            if self.preview { await self.mixer.addOutput(view) }
        }
    }
}
