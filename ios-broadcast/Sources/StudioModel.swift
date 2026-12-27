import AVFoundation
import HaishinKit
import RTMPHaishinKit
import SwiftUI
import UIKit
import VideoToolbox

enum StudioQuality: String, CaseIterable, Identifiable, Sendable {
    case hd = "720p / 30", fullHD = "1080p / 30"
    var id: String { rawValue }
    var dimensions: CGSize { self == .hd ? CGSize(width: 1280, height: 720) : CGSize(width: 1920, height: 1080) }
    var bitrate: Int { self == .hd ? 4_000_000 : 8_000_000 }
    var renderScale: CGFloat { self == .hd ? 1 : 1.5 }
    var preset: AVCaptureSession.Preset { self == .hd ? .hd1280x720 : .hd1920x1080 }
}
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
    @Published var quality: StudioQuality = .hd
    @Published var manualMode = false
    @Published private(set) var local = FootballBroadcastControl()
    @Published private(set) var localClock = "00:00"
    @Published private(set) var micMuted = false
    @Published private(set) var directorConnected = false
    @Published private(set) var directorConnecting = false
    @Published private(set) var directorStatus = ""
    @Published private(set) var directorState: DirectorState?
    private var directorTask: Task<Void, Never>?
    private var directorRevision = 0
    private var directorLastSuccess: TimeInterval = 0
    private var directorReceivedAt: Int64 = 0
    private var directorSponsorData: Data?
    private var directorSponsorSource = ""
    private var directorGeneration = 0
    var directorLocked: Bool { directorConnected || directorConnecting }
    private var wallMillis: Int64 { Int64(Date().timeIntervalSince1970 * 1000) }
    private var directorTime: Int64 {
        if ProcessInfo.processInfo.systemUptime - directorLastSuccess > 12 {
            return min(wallMillis, directorReceivedAt + 12_000)
        }
        return wallMillis
    }
    func connectDirector(_ raw: String) async {
        guard authenticated, !directorLocked, let code = DirectorRoomCode.normalized(raw) else {
            directorStatus = "32 karakterli reji oda kodunu kontrol edin."; return
        }
        directorGeneration += 1; let generation = directorGeneration
        directorConnecting = true
        directorStatus = "Rejiye bağlanılıyor…"
        do {
            let snapshot = try await client.directorRoom(code)
            guard generation == directorGeneration else { return }
            directorConnected = true; directorConnecting = false
            await applyDirector(snapshot, generation: generation)
            guard generation == directorGeneration else { return }
            runDirectorPolling(generation: generation, code: code)
        } catch {
            guard generation == directorGeneration else { return }
            directorConnecting = false
            directorStatus = "Oda açılamadı. Kodu ve interneti kontrol edin."
        }
    }
    private func runDirectorPolling(generation: Int, code: String) {
        directorTask?.cancel()
        directorTask = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { break }
                try? await Task.sleep(nanoseconds: self.preview ? 3_000_000_000 : 12_000_000_000)
                guard !Task.isCancelled, generation == self.directorGeneration else { break }
                do {
                    let snapshot = try await self.client.directorRoom(code)
                    guard !Task.isCancelled, generation == self.directorGeneration else { break }
                    await self.applyDirector(snapshot, generation: generation)
                } catch DirectorReadError.expired {
                    guard generation == self.directorGeneration else { break }
                    self.directorStatus = "Reji odası kapandı. Son grafik korunuyor; yerel kontrole dönmek için bağlantıyı kesin."
                    self.directorReceivedAt = self.directorTime - 12_000
                    self.directorLastSuccess = 0
                    await self.updateOverlay()
                    break
                } catch {
                    guard generation == self.directorGeneration else { break }
                    self.directorStatus = "Reji bağlantısı kesintili. Son grafik korunuyor."
                    await self.updateOverlay()
                }
            }
        }
    }
    private func applyDirector(_ snapshot: DirectorSnapshot, generation: Int) async {
        guard generation == directorGeneration, snapshot.revision >= directorRevision else { return }
        directorLastSuccess = ProcessInfo.processInfo.systemUptime
        directorReceivedAt = wallMillis
        directorStatus = "Reji bağlı • v\(snapshot.revision) • Salt okunur"
        if snapshot.revision != directorRevision || directorState == nil {
            if autoPrivateArmed, effectiveMatch?.id != snapshot.state.match?.id { cameraLaunchIntent.cancel() }
            directorRevision = snapshot.revision
            directorState = snapshot.state
            if directorSponsorSource != snapshot.state.sponsorImage {
                directorSponsorSource = snapshot.state.sponsorImage
                directorSponsorData = nil
                await updateOverlay()
                let image = await client.directorSponsor(snapshot.state.sponsorImage)
                guard generation == directorGeneration, directorSponsorSource == snapshot.state.sponsorImage else { return }
                directorSponsorData = image
            }
            await updateOverlay()
        }
    }
    func disconnectDirector() async {
        directorGeneration += 1
        directorTask?.cancel(); directorTask = nil
        directorState = nil; directorRevision = 0
        directorConnected = false; directorConnecting = false
        directorSponsorData = nil; directorSponsorSource = ""
        directorStatus = "Reji bağlantısı kapalı. Yerel kontroller etkin."
        if manualMode { local.reset(match); localClock = local.clock }
        await updateOverlay()
    }
    private var ticker: Task<Void, Never>?
    private var lastOverlayState = ""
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
    var effectiveMatch: ClubMatch? {
        if directorConnected {
            guard let m = directorState?.match else { return nil }
            return ClubMatch(id: m.id, home: m.home, away: m.away, date: "", status: m.status,
                             homeScore: m.homeScore, awayScore: m.awayScore, minute: m.minute, lineup: m.lineup, substitutes: m.substitutes, homeLineup: m.homeLineup, homeSubstitutes: m.homeSubstitutes, awayLineup: m.awayLineup, awaySubstitutes: m.awaySubstitutes)
        }
        return manualMode ? local.overlay(match) : match
    }
    func resetLocal() async {
        guard !directorLocked else { return }
        cameraLaunchIntent.cancel()
        local.reset(match)
        localClock = local.clock
        await updateOverlay()
    }
    func changeGoal(_ side: String, by delta: Int, scorer: String = "") async {
        guard manualMode, !directorLocked else { return }
        let clubGoal = CastTeam.isClubTeam(side == "home" ? match?.home : match?.away)
        local.adjust(side, delta: delta, scorer: scorer, clubGoal: clubGoal); await updateOverlay()
    }
    func toggleClock() async {
        guard manualMode, !directorLocked else { return }
        local.toggle(); localClock = local.clock; await updateOverlay()
    }
    func setMinute(_ value: Int) async {
        guard manualMode, !directorLocked else { return }
        local.setMinute(value); localClock = local.clock; await updateOverlay()
    }
    func setPhase(_ phase: FootballBroadcastControl.Phase) async {
        guard manualMode, !directorLocked else { return }
        local.setPhase(phase); localClock = local.clock
        scene = phase == .half ? .half : phase == .end ? .end : .camera
        await updateOverlay()
    }
    func event(_ side: String, _ label: String) async {
        guard manualMode, !directorLocked else { return }
        local.log(label, side: side); await updateOverlay()
    }
    func toggleMicrophone() async {
        guard !announcementPlaying else { return }
        micMuted.toggle()
        var settings = await mixer.audioMixerSettings
        settings.isMuted = micMuted
        await mixer.setAudioMixerSettings(settings)
    }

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
        guard !directorLocked else { return }
        let id = selectedSponsor
        let data = await client.sponsorImage(sponsors.first { $0.id == id }?.image)
        guard selectedSponsor == id else { return }
        sponsorData = data
        await updateOverlay()
    }
    @Published private(set) var announcement: StudioAnnouncement?
    @Published private(set) var announcementPlaying = false
    private var announcementTask: Task<Void, Never>?
    private var announcementGeneration = 0
    func importAnnouncement(_ url: URL, rightsConfirmed: Bool) async {
        guard rightsConfirmed, authenticated, !busy, !announcementPlaying else { return }
        let generation = announcementGeneration
        busy = true
        defer { if generation == announcementGeneration { busy = false } }
        do {
            let clip = try await StudioAnnouncement.load(url)
            guard generation == announcementGeneration else { clip.remove(); return }
            announcement?.remove()
            announcement = clip
            message = "Kulüp duyurusu hazır. Sessiz görüntü yalnızca açıkça oynatıldığında yayına eklenir."
        } catch {
            guard generation == announcementGeneration else { return }
            message = "Video alınamadı. MP4/MOV, en fazla 100 MB ve 2 dakika kullanın."
        }
    }
    func removeAnnouncement() {
        guard !announcementPlaying, !busy else { return }
        announcement?.remove(); announcement = nil
    }
    func playAnnouncement(confirmed: Bool) async {
        guard confirmed, authenticated, preview, !busy, !announcementPlaying,
              let clip = announcement else { return }
        announcementGeneration += 1
        let generation = announcementGeneration
        announcementPlaying = true
        // The clip is video-only. Mute the field microphone temporarily, never leak live speech.
        var settings = await mixer.audioMixerSettings
        settings.isMuted = true
        await mixer.setAudioMixerSettings(settings)
        do {
            try await startAnnouncementVideo(clip.url, mixer: mixer)
            guard generation == announcementGeneration, preview, announcementPlaying else {
                await stopAnnouncementVideo(mixer: mixer); return
            }
            await updateOverlay()
            message = "Kulüp duyurusu • Sessiz video. TV logosu görünür."
            announcementTask = Task { [weak self] in
                let deadline = ProcessInfo.processInfo.systemUptime + clip.duration
                while !Task.isCancelled, ProcessInfo.processInfo.systemUptime < deadline {
                    try? await Task.sleep(nanoseconds: 250_000_000)
                    guard !Task.isCancelled, let self, generation == self.announcementGeneration else { return }
                    if !(await announcementVideoReading(mixer: self.mixer)) { break }
                }
                guard !Task.isCancelled, let self, generation == self.announcementGeneration else { return }
                await self.stopAnnouncement()
            }
        } catch {
            guard generation == announcementGeneration else { return }
            await stopAnnouncement()
            message = "Kulüp duyurusu oynatılamadı."
        }
    }
    func stopAnnouncement() async {
        announcementGeneration += 1
        announcementTask?.cancel(); announcementTask = nil
        announcementPlaying = false
        await stopAnnouncementVideo(mixer: mixer)
        var settings = await mixer.audioMixerSettings
        settings.isMuted = micMuted
        await mixer.setAudioMixerSettings(settings)
        await updateOverlay()
    }
    private var crestKey = ""
    private var crestTask: Task<Void, Never>?
    private var homeCrestData: Data?
    private var awayCrestData: Data?
    private var crestCache: [String: Data] = [:]
    private func loadCrest(_ preferred: String?, fallback: String?) async -> Data? {
        for path in [CastTeam.safeCrest(preferred), fallback].compactMap({ $0 }) {
            if let cached = crestCache[path] { return cached }
            guard !Task.isCancelled else { return nil }
            if let data = await client.directorSponsor(path), UIImage(data: data) != nil {
                if crestCache.count >= 24 { crestCache.removeAll(keepingCapacity: true) }
                crestCache[path] = data
                return data
            }
        }
        return nil
    }
    private func scheduleCrests(_ match: ClubMatch?, remote: DirectorState?) {
        let home = CastTeam.safeCrest(remote?.homeCrest), away = CastTeam.safeCrest(remote?.awayCrest)
        let homeFallback = CastTeam.knownCrest(match?.home), awayFallback = CastTeam.knownCrest(match?.away)
        let key = [home,away,homeFallback,awayFallback].map { $0 ?? "" }.joined(separator:"|")
        guard key != crestKey else { return }
        crestKey = key
        crestTask?.cancel()
        homeCrestData = nil; awayCrestData = nil
        crestTask = Task { [weak self] in
            guard let self else { return }
            let h = await self.loadCrest(home, fallback:homeFallback)
            let a = await self.loadCrest(away, fallback:awayFallback)
            guard !Task.isCancelled, self.crestKey == key else { return }
            self.homeCrestData = h; self.awayCrestData = a
            await self.updateOverlay()
        }
    }
    func updateOverlay(rehearsalOverride: Bool? = nil) async {
        guard preview else { return }
        let remote = directorConnected ? directorState : nil
        scheduleCrests(effectiveMatch, remote: remote)
        let requestedScene = remote.flatMap { StudioScene.director($0.scene) } ?? scene
        let onYouTube = sending || preparingYouTube || rehearsalOverride == false
        // Full-screen sponsor breaks are never transmitted to YouTube; permitted
        // static sponsor disclosure is shown over editorial content instead.
        let selectedScene = requestedScene == .sponsor && StudioEditorialPolicy.scene("sponsor", onYouTube: onYouTube) == "camera" ? .camera : requestedScene
        let selectedSponsorName = remote.map { $0.showSponsor ? $0.sponsorName : "" } ?? (sponsors.first { $0.id == selectedSponsor }?.name ?? "")
        let goal: String?
        if let remote { goal = remote.eventActive(at: directorTime) ? remote.goalSide : nil }
        else { goal = manualMode ? local.activeGoal : nil }
        let goalProgress = remote != nil ? remote?.goalAnimationProgress(at: directorTime) : (manualMode ? local.goalAnimationProgress : nil)
        let goalText = remote?.goalText ?? (manualMode ? local.activeGoalText : nil) ?? ""
        guard let data = StudioGraphics.make(match: effectiveMatch, scene: selectedScene,
            showScore: remote?.score ?? showScore, showLogo: requestedScene == .sponsor || (remote?.showLogo ?? showLogo),
            sponsorName: selectedSponsorName, sponsorData: remote != nil ? directorSponsorData : sponsorData,
            rehearsal: rehearsalOverride ?? !sending,
            goalSide: goal, goalProgress: goalProgress, goalLabel: goalText,
            renderScale: quality.renderScale, director: remote, directorTime: directorTime,
            clockOverride: remote?.clock(at: directorTime), announcement: announcementPlaying, homeCrestData: homeCrestData, awayCrestData: awayCrestData) else { return }
        do { try await setBroadcastOverlay(data, mixer: mixer) }
        catch { message = "Yayın grafiği hazırlanamadı." }
    }
    private func permission(_ kind: AVMediaType) async -> Bool {
        if AVCaptureDevice.authorizationStatus(for: kind) == .authorized { return true }
        return await AVCaptureDevice.requestAccess(for: kind)
    }
    @Published private var cameraLaunchIntent = CameraLaunchIntent()
    var autoPrivateArmed: Bool { cameraLaunchIntent.isArmed }
    func armPrivateCameraStart(confirmed: Bool) {
        guard confirmed, authenticated, youtubeConfigured, youtubeChannel != nil, youtubeToken != nil,
              effectiveMatch != nil, !busy, !sending, !preview, !directorConnecting else { return }
        cameraLaunchIntent.arm(confirmed: confirmed, configured: youtubeConfigured, account: youtubeChannel != nil && youtubeToken != nil, cameraClosed: !preview)
        message = "Bir sonraki kamera açılışı Gizli YouTube yayını başlatacak."
    }
    func disarmPrivateCameraStart() { cameraLaunchIntent.cancel() }
    // Zoom is applied to the captured AVCaptureDevice, never the encoded canvas.
    @Published private(set) var cameraZoom = 1.0
    @Published private(set) var cameraZoomMinimum = 1.0
    @Published private(set) var cameraZoomMaximum = 1.0
    @Published private(set) var cameraZoomUpscale = 1.0
    @Published private(set) var cameraHasUltraWide = false
    private var captureCamera: AVCaptureDevice?
    private var cameraZoomDisplayMultiplier = 1.0

    private func preferredCaptureCamera() -> AVCaptureDevice? {
        let types: [AVCaptureDevice.DeviceType] = [.builtInTripleCamera, .builtInDualWideCamera, .builtInDualCamera, .builtInWideAngleCamera]
        for type in types {
            if let camera = AVCaptureDevice.default(type, for: .video, position: .back) { return camera }
        }
        return nil
    }

    private func configureCameraZoom(_ camera: AVCaptureDevice) {
        captureCamera = camera
        let constituents = camera.constituentDevices
        let factors = camera.virtualDeviceSwitchOverVideoZoomFactors
        let wideIndex = constituents.firstIndex { $0.deviceType == .builtInWideAngleCamera }
        var wideFactor = 1.0
        if let wideIndex, wideIndex > 0, wideIndex - 1 < factors.count {
            wideFactor = max(1.0, factors[wideIndex - 1].doubleValue)
        }
        cameraHasUltraWide = constituents.contains { $0.deviceType == .builtInUltraWideCamera } && wideIndex != nil
        cameraZoomDisplayMultiplier = 1.0 / wideFactor
        refreshCameraZoomRange(camera)
        // Start at the normal wide camera's field of view, not the virtual device minimum.
        applyCameraZoom(1.0)
    }

    private func refreshCameraZoomRange(_ camera: AVCaptureDevice) {
        let low = max(1.0, Double(camera.minAvailableVideoZoomFactor))
        let high = max(low, min(Double(camera.maxAvailableVideoZoomFactor), Double(camera.activeFormat.videoMaxZoomFactor), 20.0 / cameraZoomDisplayMultiplier))
        cameraZoomMinimum = low * cameraZoomDisplayMultiplier
        cameraZoomMaximum = high * cameraZoomDisplayMultiplier
        cameraZoomUpscale = Double(camera.activeFormat.videoZoomFactorUpscaleThreshold) * cameraZoomDisplayMultiplier
        cameraZoom = Double(camera.videoZoomFactor) * cameraZoomDisplayMultiplier
    }

    private func applyCameraZoom(_ displayed: Double) {
        guard let camera = captureCamera, displayed.isFinite else { return }
        do {
            try camera.lockForConfiguration()
            defer { camera.unlockForConfiguration() }
            let low = max(1.0, Double(camera.minAvailableVideoZoomFactor))
            let high = max(low, min(Double(camera.maxAvailableVideoZoomFactor), Double(camera.activeFormat.videoMaxZoomFactor), 20.0 / cameraZoomDisplayMultiplier))
            let target = min(high, max(low, displayed / cameraZoomDisplayMultiplier))
            camera.videoZoomFactor = CGFloat(target)
            refreshCameraZoomRange(camera)
        } catch { message = "Kamera yakınlaştırması değiştirilemedi." }
    }

    func setCameraZoom(_ displayed: Double) {
        guard preview, !busy else { return }
        applyCameraZoom(displayed)
    }

    private func clearCameraZoom() {
        captureCamera = nil
        cameraZoomDisplayMultiplier = 1
        cameraZoom = 1; cameraZoomMinimum = 1; cameraZoomMaximum = 1; cameraZoomUpscale = 1
        cameraHasUltraWide = false
    }

    func openPreview() async {
        guard authenticated, !busy, !preview else { return }
        let autoPrivate = cameraLaunchIntent.consume()
        busy = true; operation += 1; let current = operation
        defer { if current == operation { busy = false } }
        do {
            guard await permission(.video), await permission(.audio), current == operation,
                  let preferred = preferredCaptureCamera() else { throw StudioError.noCamera }
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.playAndRecord, mode: .videoRecording, options: [.defaultToSpeaker])
            try audio.setActive(true)
            var settings = await mixer.videoMixerSettings
            settings.mode = .offscreen
            await mixer.setVideoMixerSettings(settings)
            await mixer.setVideoOrientation(.landscapeRight)
            await mixer.setSessionPreset(quality.preset)
            try await mixer.setFrameRate(30)
            var camera = preferred
            do { try await mixer.attachVideo(camera, track: 0) }
            catch {
                guard camera.deviceType != .builtInWideAngleCamera,
                      let wide = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) else { throw error }
                camera = wide
                try await mixer.attachVideo(camera, track: 0)
            }
            try await mixer.attachAudio(AVCaptureDevice.default(for: .audio))
            guard current == operation else { await mixer.stopRunning(); return }
            if let view = previewView { await mixer.addOutput(view) }
            await mixer.startRunning()
            preview = true
            configureCameraZoom(camera)
            var audioSettings = await mixer.audioMixerSettings
            audioSettings.isMuted = micMuted
            await mixer.setAudioMixerSettings(audioSettings)
            UIApplication.shared.isIdleTimerDisabled = true
            await updateOverlay()
            message = "DENEME • Kamera ve mikrofon açık. YouTube’a gönderim yok."
            ticker?.cancel()
            ticker = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 250_000_000)
                    guard !Task.isCancelled, let self else { break }
                    let clock = self.local.clock
                    if self.directorConnected {
                        let stamp = self.directorTime
                        let remote = self.directorState
                        let version = (remote?.clock(at: stamp) ?? "") + "|" + String(remote?.eventActive(at: stamp) ?? false) + "|" + CastGoalAnimation.frame(remote?.goalAnimationProgress(at: stamp))
                        if version != self.lastOverlayState {
                            self.lastOverlayState = version
                            await self.updateOverlay()
                        }
                    } else if self.manualMode {
                        self.localClock = clock
                        let version = clock + (self.local.activeGoal ?? "") + "|" + CastGoalAnimation.frame(self.local.goalAnimationProgress)
                        if version != self.lastOverlayState {
                            self.lastOverlayState = version
                            await self.updateOverlay()
                        }
                    }
                }
            }
            refreshTask?.cancel()
            refreshTask = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 15_000_000_000)
                    guard !Task.isCancelled, let self else { break }
                    await self.refresh()
                }
            }
            // Explicit, local, one-shot permission; no background or remote start.
            if autoPrivate, current == operation, preview {
                busy = false
                await startYouTube(visibility: .privateVideo, confirmed: true)
            }
        } catch {
            await mixer.stopRunning()
            try? await mixer.attachVideo(nil)
            try? await mixer.attachAudio(nil)
            clearCameraZoom()
            message = "Kamera / mikrofon açılamadı. İzinleri kontrol edin."
        }
    }
    @Published private(set) var youtubeChannel: YouTubeChannel?
    @Published private(set) var activeVisibility: BroadcastVisibility?
    private let googleAuth = GoogleYouTubeAuth()
    private var youtubeToken: String?
    private var preparingYouTube = false
    private var youtubeVerifyTask: Task<Void, Never>?
    var youtubeConfigured: Bool { GoogleYouTubeAuth.configured }
    func connectYouTubeAccount() async {
        guard authenticated, !busy, !sending, youtubeConfigured else { return }
        busy = true
        operation += 1; let current = operation
        defer { if current == operation { busy = false } }
        do {
            let token = try await googleAuth.authorize()
            guard current == operation else { return }
            let channel = try await YouTubeLiveAPI(token: token).channel()
            guard current == operation else { return }
            youtubeToken = token
            youtubeChannel = channel
            message = "YouTube kanalı bağlı. Kanalı ve görünürlüğü kontrol edip yayın düğmesine basın."
        } catch {
            guard current == operation else { return }
            youtubeToken = nil; youtubeChannel = nil
            message = (error as? YouTubeLiveError)?.errorDescription ?? "Google hesabına bağlanılamadı."
        }
    }
    func disconnectYouTubeAccount() {
        guard !sending, !busy else { return }
        googleAuth.cancel()
        youtubeToken = nil
        youtubeChannel = nil
        cameraLaunchIntent.cancel()
        message = "Google bağlantısı kapatıldı."
    }
    func startYouTube(visibility: BroadcastVisibility, confirmed: Bool) async {
        guard confirmed, authenticated, preview, !busy, !sending, !announcementPlaying, let match = effectiveMatch, !directorConnecting,
              let token = youtubeToken, let channel = youtubeChannel, youtubeConfigured else { return }
        busy = true; preparingYouTube = true; operation += 1; let current = operation
        defer { if current == operation { busy = false; preparingYouTube = false } }
        do {
            guard try await client.authenticated(), current == operation else { throw StudioError.auth }
            message = "YouTube’da \(visibility.title) yayın oluşturuluyor…"
            let prepared = try await YouTubeLiveAPI(token: token).prepare(
                title: match.home + " - " + match.away + " | Kayalıoğluspor TV", channelID: channel.id,
                visibility: visibility, resolution: quality == .hd ? "720p" : "1080p")
            guard current == operation, preview, prepared.visibility == visibility else { return }
            let conn = RTMPConnection()
            let output = RTMPStream(connection: conn)
            connection = conn; stream = output
            var video = await output.videoSettings
            video.videoSize = quality.dimensions
            video.bitRate = quality.bitrate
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
            _ = try await conn.connect(prepared.ingestionURL)
            guard current == operation else { try? await conn.close(); return }
            // Stream key is kept only in process memory and never logged/stored/uploaded to the club app.
            await updateOverlay(rehearsalOverride: false)
            _ = try await output.publish(prepared.streamKey)
            guard current == operation else { _ = try? await output.close(); try? await conn.close(); return }
            sending = true
            activeVisibility = visibility
            message = "YouTube’a \(visibility.title) görüntü gönderiliyor. Canlı durum doğrulanıyor…"
            youtubeVerifyTask?.cancel()
            youtubeVerifyTask = Task { [weak self] in
                for _ in 0..<15 {
                    try? await Task.sleep(nanoseconds: 3_000_000_000)
                    guard !Task.isCancelled, let self, self.sending, self.operation == current else { return }
                    do {
                        let life = try await YouTubeLiveAPI(token: token).broadcastStatus(id: prepared.id, channelID: channel.id, visibility: visibility)
                        guard self.sending, self.operation == current else { return }
                        if life == "live" { self.message = "YouTube CANLI • \(visibility.title) • Görünürlük doğrulandı."; return }
                        if life == "complete" || life == "revoked" { await self.stopYouTube(); self.message = "YouTube yayını kapandı."; return }
                    } catch YouTubeLiveError.privacyMismatch {
                        await self.stopYouTube()
                        self.message = "YouTube görünürlüğü değişti; güvenlik için görüntü gönderimi durduruldu."
                        return
                    } catch { /* Network/authorization failure never claims a live broadcast. */ }
                }
                if let self, self.sending, self.operation == current {
                    self.message = "Görüntü gönderiliyor; YouTube canlı durumu doğrulanamadı. Studio’dan kontrol edin."
                }
            }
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
            guard current == operation else { return }
            await stopYouTube()
            message = (error as? YouTubeLiveError)?.errorDescription ?? "YouTube gönderimi başlatılamadı. Oluşturulmuş yayın varsa YouTube Studio’dan kontrol edin."
        }
    }
    func stopYouTube() async {
        operation += 1
        cameraLaunchIntent.cancel()
        statusTask?.cancel(); statusTask = nil
        youtubeVerifyTask?.cancel(); youtubeVerifyTask = nil
        sending = false
        preparingYouTube = false
        activeVisibility = nil
        googleAuth.cancel()
        if let stream { await mixer.removeOutput(stream); _ = try? await stream.close() }
        if let connection { try? await connection.close() }
        stream = nil; connection = nil; busy = false
        await updateOverlay()
        message = "YouTube gönderimi durdu. Kamera prova modunda."
    }
    func closePreview() async {
        cameraLaunchIntent.cancel()
        await stopYouTube()
        if announcementPlaying { await stopAnnouncement() }
        refreshTask?.cancel(); refreshTask = nil
        ticker?.cancel(); ticker = nil
        preview = false
        clearCameraZoom()
        crestTask?.cancel(); crestTask = nil; crestKey = ""
        homeCrestData = nil; awayCrestData = nil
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
        await disconnectDirector()
        await client.logout()
        youtubeToken = nil; youtubeChannel = nil
        announcementGeneration += 1; announcement?.remove(); announcement = nil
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
