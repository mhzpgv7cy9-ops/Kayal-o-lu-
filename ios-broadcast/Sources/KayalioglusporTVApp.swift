import SwiftUI
import HaishinKit
import UIKit
import UniformTypeIdentifiers

@main
struct KayalioglusporTVApp: App {
    var body: some Scene { WindowGroup { StudioView().preferredColorScheme(.dark) } }
}

@MainActor
struct StudioView: View {
    @StateObject private var model = StudioModel()
    @Environment(\.scenePhase) private var phase
    @State private var password = ""
    @State private var visibility: BroadcastVisibility = .privateVideo
    @State private var showPublishConfirmation = false
    @State private var showAutoConfirmation = false
    @State private var confirmClipRights = false
    @State private var showClipImporter = false
    @State private var confirmClipPlayback = false
    @State private var minute = ""
    @State private var homeScorer = ""
    @State private var awayScorer = ""
    @State private var fullMonitor = false
    @State private var roomCode = ""
    private let gold = Color(red: 1, green: 0.8, blue: 0.15)

    var body: some View {
        content
            .onChange(of: model.selectedID) { _ in Task { await model.resetLocal() } }
            .onChange(of: model.manualMode) { _ in Task {
                if model.manualMode { await model.resetLocal() }
                else { await model.updateOverlay() }
            }}
            .onChange(of: model.selectedSponsor) { _ in Task { await model.changeSponsor() } }
            .onChange(of: model.scene) { _ in Task { await model.updateOverlay() } }
            .onChange(of: model.showScore) { _ in Task { await model.updateOverlay() } }
            .onChange(of: model.showLogo) { _ in Task { await model.updateOverlay() } }
            .onChange(of: phase) { value in
                if value == .background {
                    showPublishConfirmation = false; showAutoConfirmation = false; confirmClipPlayback = false; visibility = .privateVideo; fullMonitor = false
                    Task { await model.closePreview(); await model.disconnectDirector(); model.disconnectYouTubeAccount() }
                }
            }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !fullMonitor || !model.authenticated { header }
            if model.authenticated { studio }
            else { login }
            Text(model.message).font(.caption).foregroundStyle(.secondary)
                .lineLimit(fullMonitor ? 1 : 2)
        }.padding(12)
    }

    private var header: some View {
        HStack {
            Text("KAYALICAST PRO").font(.title2.weight(.black)).foregroundStyle(gold)
            Spacer()
            Text(model.sending ? "YOUTUBE • " + (model.activeVisibility?.title.uppercased() ?? "") : "PROVA")
                .font(.caption.weight(.bold)).padding(8)
                .background(model.sending ? Color.red : Color.gray.opacity(0.3))
                .clipShape(Capsule())
        }
    }

    private var login: some View {
        VStack(spacing: 12) {
            Text("Yayın Stüdyosu • Kulüp yöneticisi").font(.headline)
            SecureField("Yönetici parolası", text: $password)
                .textContentType(.password).textFieldStyle(.roundedBorder)
            Button("Giriş yap") {
                let entered = password
                password = ""
                Task { await model.login(entered) }
            }.buttonStyle(.borderedProminent).disabled(password.isEmpty || model.busy)
            Link("Kulüp uygulamasını aç", destination: URL(string: ClubClient.origin)!)
        }.frame(maxWidth: 460).frame(maxWidth: .infinity)
    }

    private var studio: some View {
        HStack(alignment: .top, spacing: 14) {
            monitor
            if !fullMonitor { controls }
        }
    }

    private var monitor: some View {
        VStack {
            MTHKViewRepresentable(previewSource: model)
                .aspectRatio(16.0 / 9.0, contentMode: .fit)
                .background(Color.black).clipShape(RoundedRectangle(cornerRadius: 10))
            if model.preview { cameraZoomControls }
            HStack {
                Button(fullMonitor ? "Kontroller" : "Tam ekran") { fullMonitor.toggle() }
                    .buttonStyle(.bordered)
                Button(model.preview ? "Kamerayı kapat" : model.autoPrivateArmed ? "Kamera + Gizli yayın" : "Kamera provasını aç") {
                    Task {
                        if model.preview { await model.closePreview() }
                        else { await model.openPreview() }
                    }
                }.buttonStyle(.bordered).disabled(model.busy || model.sending)
                if model.sending {
                    Button("Gönderimi bitir", role: .destructive) {
                        Task { await model.stopYouTube() }
                    }.buttonStyle(.borderedProminent)
                }
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var cameraZoomControls: some View {
        VStack(spacing: 3) {
            HStack(spacing: 8) {
                Text(String(format: "%.1f×", model.cameraZoom)).font(.caption.monospacedDigit().weight(.bold))
                if model.cameraHasUltraWide && model.cameraZoomMinimum < 0.95 {
                    Button(String(format: "%.1f×", model.cameraZoomMinimum)) { model.setCameraZoom(model.cameraZoomMinimum) }
                        .buttonStyle(.bordered)
                }
                Button("1×") { model.setCameraZoom(1) }.buttonStyle(.bordered)
                    .disabled(model.cameraZoomMinimum > 1 || model.cameraZoomMaximum < 1)
                if model.cameraZoomMaximum > model.cameraZoomMinimum + 0.01 {
                    Slider(value: Binding(get: { model.cameraZoom }, set: { model.setCameraZoom($0) }),
                           in: model.cameraZoomMinimum...model.cameraZoomMaximum)
                        .accessibilityLabel("Kamera yakınlaştırması")
                }
                Text(String(format: "En çok %.1f×", model.cameraZoomMaximum)).font(.caption)
            }.disabled(model.busy)
            Text(model.cameraZoom > model.cameraZoomUpscale
                 ? "Sensör görüntüsü büyütülüyor; kalite kaybı olabilir."
                 : "Donanım aralığı • Optik/kayıpsız yakınlaştırma garanti edilmez.")
                .font(.caption2).foregroundStyle(.secondary)
            if !model.cameraHasUltraWide { Text("Bu kamera yapılandırmasında 0,5× yok.").font(.caption2).foregroundStyle(.secondary) }
        }
    }

    private var controls: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                directorControls
                matchControls
                if model.manualMode && !model.directorLocked { manualControls }

                graphicControls
                announcementControls
                if !model.sending { publishControls }
                Button("Kulüp verilerini yenile") { Task { await model.refresh() } }
                    .buttonStyle(.bordered)
                Button("Çıkış yap") {
                    visibility = .privateVideo; Task { await model.logout() }
                }.disabled(model.sending || model.busy)
            }.padding(.vertical, 4)
        }.frame(width: 290)
    }

    private var directorControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("UZAK REJİ • SALT OKUNUR").font(.caption.weight(.bold)).foregroundStyle(gold)
            if !model.directorLocked {
                SecureField("32 karakterli oda kodu", text: $roomCode)
                    .textFieldStyle(.roundedBorder).autocorrectionDisabled().textInputAutocapitalization(.never)
                Button("Rejiye bağlan") {
                    let code = roomCode; roomCode = ""
                    Task { await model.connectDirector(code) }
                }.buttonStyle(.borderedProminent).disabled(DirectorRoomCode.normalized(roomCode) == nil || model.busy)
            } else {
                Button("Rejiden ayrıl • Yerel kontrol") {
                    Task { await model.disconnectDirector() }
                }.buttonStyle(.bordered)
            }
            Text(model.directorStatus).font(.caption2).foregroundStyle(.secondary)
            Text("Oda yalnızca yayın grafiklerini okur. Kamera, mikrofon ve YouTube gönderimi bu iPhone’dan yönetilir.")
                .font(.caption2).foregroundStyle(.secondary)
        }
    }
    private var matchControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Yayın kalitesi", selection: $model.quality) {
                ForEach(StudioQuality.allCases) { Text($0.rawValue).tag($0) }
            }.disabled(model.preview || model.busy)
            Picker("Maç", selection: $model.selectedID) {
                Text("Maç seç").tag("")
                ForEach(model.matches) { Text($0.home + " – " + $0.away).tag($0.id) }
            }
            .disabled(model.directorLocked)
            Text(model.effectiveMatch?.score ?? "– : –").font(.title2.weight(.black))
            Toggle("Yerel skor / kronometre", isOn: $model.manualMode).disabled(model.directorLocked)
            Text(model.directorLocked ? "Skor ve grafikler uzaktaki rejiden okunur." : model.manualMode ? "Yalnızca yayın grafiği; kulüp maç kaydı değişmez." : "Kulübün maç kaydı otomatik okunur.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    private var manualControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            clockControls
            teamControls("home")
            teamControls("away")
            ForEach(Array(model.local.events.prefix(6))) { event in
                Text(event.minute + " • " + event.label + (event.side.map { $0 == "home" ? " · Ev sahibi" : " · Deplasman" } ?? ""))
                    .font(.caption2)
            }
        }
    }

    private var clockControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(model.localClock).font(.title3.monospacedDigit().weight(.bold)).foregroundStyle(gold)
            Button(model.local.running ? "⏸ Duraklat" : "▶ Kronometre") {
                Task { await model.toggleClock() }
            }.buttonStyle(.bordered)
            HStack {
                TextField("Dakika", text: $minute).keyboardType(.numberPad).textFieldStyle(.roundedBorder)
                Button("Ayarla") {
                    if let n = Int(minute) { Task { await model.setMinute(n) }; minute = "" }
                }.buttonStyle(.bordered)
            }
            HStack {
                Button("İlk yarı") { Task { await model.setPhase(.first) } }
                Button("Devre") { Task { await model.setPhase(.half) } }
            }.buttonStyle(.bordered)
            HStack {
                Button("2. yarı") { Task { await model.setPhase(.second) } }
                Button("Maç sonu") { Task { await model.setPhase(.end) } }
            }.buttonStyle(.bordered)
        }
    }

    private func teamControls(_ side: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(side == "home" ? (model.match?.home ?? "Ev sahibi") : (model.match?.away ?? "Deplasman"))
                .font(.caption.weight(.bold))
            TextField("Golcü (isteğe bağlı)", text: side == "home" ? $homeScorer : $awayScorer)
                .textFieldStyle(.roundedBorder)
            HStack {
                Button("⚽ Gol +") {
                    let scorer = side == "home" ? homeScorer : awayScorer
                    if side == "home" { homeScorer = "" } else { awayScorer = "" }
                    Task { await model.changeGoal(side, by: 1, scorer: scorer) }
                }.tint(.red)
                Button("− Düzelt") { Task { await model.changeGoal(side, by: -1) } }
            }.buttonStyle(.bordered)
            HStack {
                Button("🟨") { Task { await model.event(side, "Sarı kart") } }
                Button("🟥") { Task { await model.event(side, "Kırmızı kart") } }
                Button("⇄") { Task { await model.event(side, "Oyuncu değişikliği") } }
            }.buttonStyle(.bordered)
        }
    }

    private var graphicControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button(model.micMuted ? "🎙 Mikrofonu aç" : "🎙 Mikrofonu kapat") {
                Task { await model.toggleMicrophone() }
            }.buttonStyle(.bordered).disabled(model.announcementPlaying)
            Picker("Sahne", selection: $model.scene) {
                ForEach(StudioScene.allCases) { Text($0.rawValue).tag($0) }
            }
            .disabled(model.directorLocked)
            Picker("Sponsor", selection: $model.selectedSponsor) {
                Text("Yok").tag("")
                ForEach(model.sponsors) { Text($0.name).tag($0.id) }
            }
            .disabled(model.directorLocked)
            Button("Sponsor grafiğini kaldır") { model.selectedSponsor = "" }
                .buttonStyle(.bordered).disabled(model.directorLocked || model.selectedSponsor.isEmpty)
            Text("YouTube’da sponsor logo ve bildirimi yalnızca küçük statik grafik olarak görünür.")
                .font(.caption2).foregroundStyle(.secondary)
            Toggle("Skor tabelası", isOn: $model.showScore).disabled(model.directorLocked)
            Toggle("TV logosu", isOn: $model.showLogo).disabled(model.directorLocked)
        }
    }

    private var announcementControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Kulüp duyurusu videosu").font(.headline)
            Text("Yalnızca kulübün kendi editoryal görüntüsü. Reklamverenin sağladığı video reklamları / ticari araları YouTube’a eklemeyin. Video sessiz oynatılır; TV logosu kalır.")
                .font(.caption2).foregroundStyle(.secondary)
            Toggle("Kulüp kendi görüntüsünün tüm haklarına sahip; bu bir reklam videosu değil.", isOn: $confirmClipRights)
                .font(.caption2).disabled(model.announcementPlaying || model.busy)
            Button("Telefondan video seç") { showClipImporter = true }
                .buttonStyle(.bordered)
                .disabled(!confirmClipRights || model.announcementPlaying || model.busy)
                .fileImporter(isPresented: $showClipImporter, allowedContentTypes: [.movie]) { result in
                    let confirmed = confirmClipRights
                    confirmClipRights = false
                    if case .success(let url) = result {
                        Task { await model.importAnnouncement(url, rightsConfirmed: confirmed) }
                    }
                }
            if let clip = model.announcement {
                Text(clip.name).font(.caption).lineLimit(2)
                if model.announcementPlaying {
                    Button("Duyuruyu bitir, kameraya dön") { Task { await model.stopAnnouncement() } }
                        .buttonStyle(.borderedProminent)
                } else {
                    Button("Kulüp duyurusunu oynat") { confirmClipPlayback = true }
                        .buttonStyle(.borderedProminent).disabled(!model.preview || model.busy)
                        .confirmationDialog("Duyuru görüntüsü gösterilsin mi?", isPresented: $confirmClipPlayback, titleVisibility: .visible) {
                            Button("Oynat • Kulüp duyurusu") { Task { await model.playAnnouncement(confirmed: true) } }
                            Button("Vazgeç", role: .cancel) {}
                        } message: {
                            Text(model.sending ? "Video mevcut YouTube yayınına sessiz olarak eklenecek; mikrofon geçici kapanacak." : "Video yalnızca kamera provasında gösterilecek.")
                        }
                    Button("Videoyu kaldır") { model.removeAnnouncement() }.buttonStyle(.bordered)
                        .disabled(model.busy)
                }
            }
        }
    }

    private var publishControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("YouTube otomatik yayın").font(.headline)
            if !model.youtubeConfigured {
                Text("Google iOS OAuth yapılandırması eksik. Otomatik yayın kapalı; kulüp yetkilisinin Xcode yapılandırması gerekir.")
                    .font(.caption).foregroundStyle(.secondary)
            } else if let channel = model.youtubeChannel {
                Text("Kanal: " + channel.snippet.title).font(.caption.weight(.bold))
                Button("Google bağlantısını kaldır") { model.disconnectYouTubeAccount(); visibility = .privateVideo }
                    .buttonStyle(.bordered).disabled(model.busy)
                if model.autoPrivateArmed {
                    Button("Otomatik Gizli yayını iptal et") { model.disarmPrivateCameraStart() }
                        .buttonStyle(.bordered)
                } else {
                    Button("Kamera açılınca Gizli yayın başlat") { showAutoConfirmation = true }
                        .buttonStyle(.bordered)
                        .disabled(model.preview || model.busy || model.effectiveMatch == nil || model.directorConnecting)
                        .confirmationDialog("Bir sonraki kamera açılışı Gizli yayın başlatsın mı?", isPresented: $showAutoConfirmation, titleVisibility: .visible) {
                            Button("Bir kez izin ver • Gizli") { model.armPrivateCameraStart(confirmed: true) }
                            Button("Vazgeç", role: .cancel) {}
                        } message: {
                            Text(channel.snippet.title + " kanalında yalnızca bu kez kamera açıldığında Gizli YouTube yayını oluşturulur. Görünürlük YouTube’dan doğrulanır.")
                        }
                }
                Picker("Görünürlük", selection: $visibility) {
                    ForEach(BroadcastVisibility.allCases) { Text($0.title).tag($0) }
                }.disabled(model.busy)
                Text(visibility == .privateVideo ? "Gizli: YouTube görünürlüğü doğrulanmadan görüntü gönderilmez." : visibility == .unlisted ? "Liste dışı: bağlantısı olanlar izleyebilir." : "Herkese açık: tüm izleyiciler görebilir.")
                    .font(.caption).foregroundStyle(.secondary)
                Button("Yayını başlat") { showPublishConfirmation = true }
                    .buttonStyle(.borderedProminent).tint(.red)
                    .disabled(!model.preview || model.busy || model.effectiveMatch == nil || model.directorConnecting)
                    .confirmationDialog("YouTube yayını başlatılsın mı?", isPresented: $showPublishConfirmation, titleVisibility: .visible) {
                        Button(visibility.title + " yayını oluştur ve gönder", role: visibility == .publicVideo ? .destructive : nil) {
                            let selected = visibility
                            visibility = .privateVideo
                            Task { await model.startYouTube(visibility: selected, confirmed: true) }
                        }
                        Button("Vazgeç", role: .cancel) {}
                    } message: {
                        Text(channel.snippet.title + " kanalında " + visibility.title + " yayın oluşturulacak. Kamera ve mikrofon YouTube’a gönderilecek.")
                    }
            } else {
                Button("Google / YouTube hesabını bağla") { Task { await model.connectYouTubeAccount() } }
                    .buttonStyle(.borderedProminent).disabled(model.busy)
                Text("Google izin ekranı açılır. Hesabı bağlamak tek başına video göndermez.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
    }
}
