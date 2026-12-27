import UIKit
import CoreImage
import HaishinKit

enum StudioScene: String, CaseIterable, Identifiable, Sendable {
    case camera = "Kamera", ready = "Maç öncesi", lineup = "İlk 11", half = "Devre arası", sponsor = "Sponsor", end = "Maç sonu"
    static func director(_ value: String) -> Self? {
        switch value {
        case "camera": return .camera
        case "ready": return .ready
        case "lineup": return .lineup
        case "half": return .half
        case "sponsor": return .sponsor
        case "end": return .end
        default: return nil
        }
    }
    var id: String { rawValue }
}

// A transparent raster overlay is mixed into the actual outgoing video, not a
// separate SwiftUI decoration. Render once per changed state or clock update.
@MainActor
enum StudioGraphics {
    static let size = CGSize(width: 1280, height: 720)
    static func asset(_ name: String) -> UIImage? {
        Bundle.main.url(forResource: name, withExtension: "png").flatMap { UIImage(contentsOfFile: $0.path) }
    }
    static func make(match: ClubMatch?, scene: StudioScene, showScore: Bool, showLogo: Bool,
                     sponsorName: String, sponsorData: Data?, rehearsal: Bool, goalSide: String? = nil, renderScale: CGFloat = 1, director: DirectorState? = nil, directorTime: Int64 = 0, clockOverride: String? = nil) -> Data? {
        let format = UIGraphicsImageRendererFormat()
        format.scale = renderScale
        format.opaque = false
        let burgundy = UIColor(red: 0.64, green: 0.05, blue: 0.16, alpha: 1)
        let gold = UIColor(red: 1, green: 0.8, blue: 0.14, alpha: 1)
        func kit(_ hex: String?, fallback: UIColor) -> UIColor {
            guard let hex, let rgb = UInt32(hex.dropFirst(), radix: 16) else { return fallback }
            return UIColor(red: CGFloat((rgb >> 16) & 255) / 255,
                           green: CGFloat((rgb >> 8) & 255) / 255,
                           blue: CGFloat(rgb & 255) / 255, alpha: 1)
        }
        let homeColor = kit(director?.homeColor, fallback: CastTeam.short(match?.home) == "KAY" ? burgundy : UIColor(white: 0.15, alpha: 1))
        let awayColor = kit(director?.awayColor, fallback: CastTeam.short(match?.away) == "KAY" ? burgundy : .white)
        let purple = UIColor(red: 0.2235, green: 0.0784, blue: 0.298, alpha: 1)
        func ink(_ color: UIColor) -> UIColor {
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            if color.getRed(&r, green: &g, blue: &b, alpha: &a) {
                return CastTeam.contrast(Double(r), Double(g), Double(b)) ? .black : .white
            }
            var white: CGFloat = 0
            if color.getWhite(&white, alpha: &a) {
                let value = Double(white)
                return CastTeam.contrast(value, value, value) ? .black : .white
            }
            return .white
        }
        let light = director?.graphic == "light"
        let foreground: UIColor = light ? .black : .white
        let panel: UIColor = light ? UIColor(white: 0.96, alpha: 0.98) : UIColor(white: 0.08, alpha: 0.98)
        func box(_ rect: CGRect, _ color: UIColor) { color.setFill(); UIBezierPath(rect: rect).fill() }
        func title(_ value: String, _ rect: CGRect, _ size: CGFloat, _ color: UIColor = .white, centered: Bool = false) {
            let paragraph = NSMutableParagraphStyle()
            paragraph.alignment = centered ? .center : .left
            paragraph.lineBreakMode = .byTruncatingTail
            (value as NSString).draw(with: rect, options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine],
                attributes: [.font: UIFont.systemFont(ofSize: size, weight: .heavy),
                             .foregroundColor: color, .paragraphStyle: paragraph], context: nil)
        }
        func image(_ im: UIImage?, in rect: CGRect) {
            guard let im, im.size.width > 0, im.size.height > 0 else { return }
            let scale = min(rect.width / im.size.width, rect.height / im.size.height)
            let w = im.size.width * scale, h = im.size.height * scale
            im.draw(in: CGRect(x: rect.midX - w / 2, y: rect.midY - h / 2, width: w, height: h))
        }
        return UIGraphicsImageRenderer(size: size, format: format).pngData { _ in
            if scene != .camera {
                box(CGRect(origin: .zero, size: size), burgundy)
                box(CGRect(x: 0, y: 0, width: 1280, height: 8), gold)
                if showLogo { image(asset("club-logo"), in: CGRect(x: 540, y: 130, width: 200, height: 122)) }
                title(scene.rawValue.uppercased(with: Locale(identifier: "tr_TR")), CGRect(x: 0, y: 266, width: 1280, height: 76), 52, gold, centered: true)
                if scene == .lineup {
                    let rows = (match?.lineup ?? "").split(separator: "\n").prefix(11)
                    let substitutes = (director?.match?.substitutes ?? "").split(separator: "\n").prefix(11)
                    if rows.isEmpty { title("Onaylı ilk 11 henüz girilmedi", CGRect(x: 0, y: 380, width: 1280, height: 50), 28, .white, centered: true) }
                    if !substitutes.isEmpty {
                        title("İLK 11", CGRect(x: 70, y: 328, width: 550, height: 30), 24, gold)
                        title("YEDEKLER", CGRect(x: 680, y: 328, width: 550, height: 30), 24, gold)
                        for (index, row) in rows.enumerated() { title(String(row), CGRect(x: 70, y: 360 + index * 26, width: 550, height: 27), 20) }
                        for (index, row) in substitutes.enumerated() { title(String(row), CGRect(x: 680, y: 360 + index * 26, width: 550, height: 27), 20) }
                    } else {
                        for (index, row) in rows.enumerated() {
                            title(String(row), CGRect(x: 80 + (index / 6) * 620, y: 346 + (index % 6) * 49, width: 580, height: 45), 25)
                        }
                    }
                } else if scene == .sponsor {
                    if !sponsorName.isEmpty {
                        image(sponsorData.flatMap { UIImage(data: $0) }, in: CGRect(x: 390, y: 355, width: 500, height: 180))
                        title(sponsorName, CGRect(x: 60, y: 555, width: 1160, height: 65), 36, .white, centered: true)
                    }
                } else { title((match?.home ?? "Ev sahibi") + " – " + (match?.away ?? "Deplasman"), CGRect(x: 60, y: 365, width: 1160, height: 60), 37, .white, centered: true) }
            }
            if showScore {
                box(CGRect(x: 32, y: 28, width: 135, height: 48), homeColor)
                box(CGRect(x: 167, y: 28, width: 132, height: 48), light ? UIColor(white: 0.96, alpha: 1) : purple)
                box(CGRect(x: 299, y: 28, width: 135, height: 48), awayColor)
                title(CastTeam.short(match?.home), CGRect(x: 36, y: 36, width: 127, height: 36), 27, ink(homeColor), centered: true)
                title(match?.score ?? "– : –", CGRect(x: 170, y: 34, width: 126, height: 40), 30, foreground, centered: true)
                title(CastTeam.short(match?.away), CGRect(x: 303, y: 36, width: 127, height: 36), 27, ink(awayColor), centered: true)
                box(CGRect(x: 167, y: 76, width: 132, height: 30), purple)
                let clock = clockOverride ?? match?.clock ?? "MAÇ SEÇİN"
                title(clock, CGRect(x: 170, y: 81, width: 126, height: 25), clock.count > 10 ? 13 : 17, .white, centered: true)
            }
            if showLogo {
                image(asset("tv-logo"), in: CGRect(x: 1170, y: 24, width: 76, height: 76))
            }
            if !sponsorName.isEmpty && scene != .sponsor && scene != .lineup {
                box(CGRect(x: 924, y: 592, width: 326, height: 90), .white)
                let im = sponsorData.flatMap { UIImage(data: $0) }
                image(im, in: CGRect(x: 931, y: 600, width: 155, height: 72))
                title(sponsorName, CGRect(x: im == nil ? 937 : 1093, y: 622, width: im == nil ? 300 : 150, height: 36), 20, burgundy, centered: im == nil)
            }
            if let goalSide, ["home", "away"].contains(goalSide), scene == .camera {
                let goalColor = goalSide == "home" ? homeColor : awayColor
                let goalTeam = goalSide == "home" ? match?.home ?? "" : match?.away ?? ""
                let label = director.flatMap { $0.goalText.isEmpty ? nil : $0.goalText } ?? ("GOL! · " + goalTeam)
                box(CGRect(x: 32, y: 116, width: 402, height: 42), goalColor)
                title(label, CGRect(x: 47, y: 124, width: 372, height: 34), 23, ink(goalColor))
                box(CGRect(x: 32, y: 158, width: 402, height: 39), purple)
                title((match?.score ?? "– : –") + " • " + goalTeam, CGRect(x: 47, y: 165, width: 372, height: 30), 21)
            }
            if let director, scene == .camera {
                if director.eventActive(at: directorTime), !director.eventText.isEmpty, goalSide != "home", goalSide != "away" {
                    box(CGRect(x: 32, y: 116, width: 510, height: 54), purple)
                    box(CGRect(x: 32, y: 116, width: 7, height: 54), gold)
                    title(director.eventText, CGRect(x: 48, y: 127, width: 479, height: 35), 23)
                }
                if !director.lowerThird.isEmpty {
                    box(CGRect(x: 32, y: 578, width: 860, height: 62), panel)
                    title(director.lowerThird, CGRect(x: 52, y: 591, width: 820, height: 48), 29, foreground)
                }
            }
            if rehearsal {
                box(CGRect(x: 32, y: 653, width: 272, height: 35), burgundy)
                title("DENEME • YAYIN YOK", CGRect(x: 44, y: 657, width: 260, height: 32), 20)
            }
        }
    }
}

@ScreenActor
func setBroadcastOverlay(_ data: Data, mixer: MediaMixer) async throws {
    guard let image = CIImage(data: data) else { throw StudioError.invalidResponse }
    let screen = await mixer.screen
    screen.size = image.extent.size
    let id = "club-operator-overlay"
    if let existing = screen.findById(id) as? ImageScreenObject {
        existing.size = image.extent.size
        existing.ciImage = image
        return
    }
    let overlay = ImageScreenObject(id: id)
    overlay.size = image.extent.size
    overlay.horizontalAlignment = .left
    overlay.verticalAlignment = .top
    overlay.ciImage = image
    try screen.addChild(overlay)
}
