import UIKit
import CoreImage
import HaishinKit

enum StudioScene: String, CaseIterable, Identifiable, Sendable {
    case camera = "Kamera", lineup = "İlk 11", half = "Devre arası", end = "Maç sonu"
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
                     sponsorName: String, sponsorData: Data?, rehearsal: Bool, goalSide: String? = nil, renderScale: CGFloat = 1) -> Data? {
        let format = UIGraphicsImageRendererFormat()
        format.scale = renderScale
        format.opaque = false
        let burgundy = UIColor(red: 0.64, green: 0.05, blue: 0.16, alpha: 1)
        let gold = UIColor(red: 1, green: 0.8, blue: 0.14, alpha: 1)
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
                image(asset("club-logo"), in: CGRect(x: 540, y: 130, width: 200, height: 122))
                title(scene.rawValue.uppercased(with: Locale(identifier: "tr_TR")), CGRect(x: 0, y: 266, width: 1280, height: 76), 52, gold, centered: true)
                if scene == .lineup {
                    let rows = (match?.lineup ?? "").split(separator: "\n").prefix(11)
                    if rows.isEmpty { title("Onaylı ilk 11 henüz girilmedi", CGRect(x: 0, y: 380, width: 1280, height: 50), 28, .white, centered: true) }
                    for (index, row) in rows.enumerated() {
                        title(String(row), CGRect(x: 80 + (index / 6) * 620, y: 346 + (index % 6) * 49, width: 580, height: 45), 25)
                    }
                } else { title((match?.home ?? "Ev sahibi") + " – " + (match?.away ?? "Deplasman"), CGRect(x: 60, y: 365, width: 1160, height: 60), 37, .white, centered: true) }
            }
            if showScore {
                box(CGRect(x: 32, y: 28, width: 640, height: 106), UIColor(white: 0.08, alpha: 0.98))
                box(CGRect(x: 32, y: 28, width: 640, height: 6), burgundy)
                box(CGRect(x: 285, y: 34, width: 174, height: 66), gold)
                title(match?.home ?? "EV SAHİBİ", CGRect(x: 44, y: 52, width: 237, height: 39), 23)
                title(match?.score ?? "– : –", CGRect(x: 285, y: 46, width: 174, height: 50), 32, .black, centered: true)
                title(match?.away ?? "DEPLASMAN", CGRect(x: 471, y: 52, width: 190, height: 39), 23, .white, centered: true)
                title(match?.clock ?? "MAÇ SEÇİN", CGRect(x: 32, y: 103, width: 640, height: 31), 20, .white, centered: true)
            }
            if showLogo {
                box(CGRect(x: 1040, y: 29, width: 210, height: 70), UIColor(white: 0.08, alpha: 0.95))
                image(asset("tv-logo") ?? asset("club-logo"), in: CGRect(x: 1045, y: 34, width: 62, height: 60))
                title("KAYALIOĞLU", CGRect(x: 1110, y: 40, width: 135, height: 24), 15, gold)
                title("SPOR TV", CGRect(x: 1110, y: 64, width: 135, height: 28), 20)
            }
            if !sponsorName.isEmpty {
                box(CGRect(x: 924, y: 592, width: 326, height: 90), .white)
                let im = sponsorData.flatMap { UIImage(data: $0) }
                image(im, in: CGRect(x: 931, y: 600, width: 155, height: 72))
                title(sponsorName, CGRect(x: im == nil ? 937 : 1093, y: 622, width: im == nil ? 300 : 150, height: 36), 20, burgundy, centered: im == nil)
            }
            if let goalSide, scene == .camera {
                box(CGRect(x: 32, y: 148, width: 638, height: 78), burgundy)
                box(CGRect(x: 32, y: 148, width: 10, height: 78), gold)
                title("GOL!  " + (goalSide == "home" ? match?.home ?? "" : match?.away ?? ""), CGRect(x: 56, y: 163, width: 600, height: 60), 36)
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
