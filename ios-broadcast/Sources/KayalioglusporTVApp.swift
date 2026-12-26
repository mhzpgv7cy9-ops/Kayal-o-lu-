import SwiftUI
import HaishinKit
import UIKit

@main
struct KayalioglusporTVApp: App {
    var body: some Scene { WindowGroup { StudioView().preferredColorScheme(.dark) } }
}
struct StudioView: View {
    @StateObject private var model = StudioModel()
    @Environment(\.scenePhase) private var phase
    @State private var password = ""
    @State private var streamKey = ""
    @State private var testConfirmed = false
    private let gold = Color(red: 1, green: 0.8, blue: 0.15)
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("KAYALIOĞLUSPOR TV").font(.title2.weight(.black)).foregroundStyle(gold)
                Spacer()
                Text(model.sending ? "YOUTUBE GÖNDERİMİ" : "PROVA").font(.caption.weight(.bold)).padding(8).background(model.sending ? Color.red : Color.gray.opacity(0.3)).clipShape(Capsule())
            }
            if !model.authenticated {
                VStack(spacing: 12) {
                    Text("Yayın Stüdyosu • Kulüp yöneticisi").font(.headline)
                    SecureField("Yönetici parolası", text: $password).textContentType(.password).textFieldStyle(.roundedBorder)
                    Button("Giriş yap") { let entered = password; password = ""; Task { await model.login(entered) } }
                        .buttonStyle(.borderedProminent).disabled(password.isEmpty || model.busy)
                    Link("Kulüp uygulamasını aç", destination: URL(string: ClubClient.origin)!)
                }.frame(maxWidth: 460).frame(maxWidth: .infinity)
            } else {
                HStack(alignment: .top, spacing: 14) {
                    VStack {
                        MTHKViewRepresentable(previewSource: model).aspectRatio(16/9, contentMode: .fit)
                            .background(Color.black).clipShape(RoundedRectangle(cornerRadius: 10))
                        HStack {
                            Button(model.preview ? "Kamerayı kapat" : "Kamera provasını aç") {
                                Task { if model.preview { await model.closePreview() } else { await model.openPreview() } }
                            }.buttonStyle(.bordered).disabled(model.busy || model.sending)
                            if model.sending { Button("Gönderimi bitir", role: .destructive) { Task { await model.stopYouTube() } }.buttonStyle(.borderedProminent) }
                        }
                    }.frame(maxWidth: .infinity, maxHeight: .infinity)
                    ScrollView {
                        VStack(alignment: .leading, spacing: 8) {
                            Picker("Maç", selection: $model.selectedID) {
                                Text("Maç seç").tag("")
                                ForEach(model.matches) { Text($0.home + " – " + $0.away).tag($0.id) }
                            }
                            Text(model.match?.score ?? "– : –").font(.title2.weight(.black))
                            Picker("Sahne", selection: $model.scene) { ForEach(StudioScene.allCases) { Text($0.rawValue).tag($0) } }
                            Picker("Sponsor", selection: $model.selectedSponsor) { Text("Yok").tag(""); ForEach(model.sponsors) { Text($0.name).tag($0.id) } }
                            Toggle("Skor tabelası", isOn: $model.showScore)
                            Toggle("TV logosu", isOn: $model.showLogo)
                            if !model.sending {
                                SecureField("YouTube yayın anahtarı", text: $streamKey).textContentType(.password).textFieldStyle(.roundedBorder).autocorrectionDisabled().textInputAutocapitalization(.never)
                                Text("Önce YouTube Studio’da liste dışı yayın oluştur. Anahtar sadece telefonda kalır.").font(.caption).foregroundStyle(.secondary)
                                Toggle("Liste dışı yayın ayarını kontrol ettim", isOn: $testConfirmed).font(.caption)
                                Button("YouTube’a gönder") {
                                    let key = streamKey; streamKey = ""; testConfirmed = false
                                    Task { await model.startYouTube(key: key) }
                                }.buttonStyle(.borderedProminent).tint(.red).disabled(!model.preview || model.busy || model.match == nil || streamKey.isEmpty || !testConfirmed)
                            }
                            Button("Kulüp verilerini yenile") { Task { await model.refresh() } }.buttonStyle(.bordered)
                            Button("Çıkış yap") { streamKey = ""; Task { await model.logout() } }.disabled(model.sending || model.busy)
                        }.padding(.vertical, 4)
                    }.frame(width: 290)
                }
            }
            Text(model.message).font(.caption).foregroundStyle(.secondary).lineLimit(2)
        }.padding(12)
        .onChange(of: model.selectedID) { _ in Task { await model.updateOverlay() } }
        .onChange(of: model.selectedSponsor) { _ in Task { await model.changeSponsor() } }
        .onChange(of: model.scene) { _ in Task { await model.updateOverlay() } }
        .onChange(of: model.showScore) { _ in Task { await model.updateOverlay() } }
        .onChange(of: model.showLogo) { _ in Task { await model.updateOverlay() } }
        .onChange(of: phase) { value in if value == .background { streamKey = ""; testConfirmed = false; Task { await model.closePreview() } } }
    }
}
