import Foundation

// Public capability response; decode only the explicit graphics schema.
struct DirectorMatch: Decodable, Sendable {
    let id: String
    let home: String
    let away: String
    let homeScore: Int?
    let awayScore: Int?
    let minute: String
    let status: String
    let lineup: String
    let substitutes: String
    let homeLineup: String?
    let homeSubstitutes: String?
    let awayLineup: String?
    let awaySubstitutes: String?
}
struct DirectorState: Decodable, Sendable {
    let match: DirectorMatch?
    let homeColor: String
    let awayColor: String
    let running: Bool
    let seconds: Int
    let phase: String
    let scene: String
    let score: Bool
    let showLogo: Bool
    let showSponsor: Bool
    let sponsorName: String
    let sponsorImage: String
    let goalSide: String
    let goalText: String
    let eventText: String
    let eventUntil: Int64
    let lowerThird: String
    let graphic: String
    let updatedAt: Int64
    let homeCrest: String?
    let awayCrest: String?
    let youtubePrivacy: String? // requested by director; never authorizes or changes a native broadcast

    func elapsed(at timestamp: Int64) -> Int {
        guard running, phase != "half", phase != "end" else { return min(10800, max(0, seconds)) }
        // Millisecond server stamp avoids adding a full poll interval to the clock.
        return min(10800, max(0, seconds + Int(min(10_800_000, max(0, timestamp - updatedAt)) / 1000)))
    }
    func clock(at timestamp: Int64) -> String {
        if phase == "ready" { return "MAÇ ÖNCESİ" }
        if phase == "half" { return "DEVRE ARASI" }
        if phase == "end" { return "MAÇ SONU" }
        let n = elapsed(at: timestamp)
        return String(format: "%02d:%02d", n / 60, n % 60)
    }
    func eventActive(at timestamp: Int64) -> Bool { eventUntil > timestamp && eventUntil <= updatedAt + 10_000 }
    func goalAnimationProgress(at timestamp: Int64) -> Double? {
        guard eventActive(at: timestamp), ["home","away"].contains(goalSide),
              let match, CastTeam.isClubTeam(goalSide == "home" ? match.home : match.away) else { return nil }
        let deadline = max(0, eventUntil - 2_000)
        return CastGoalAnimation.progress(deadline: Double(deadline) / 1000, now: Double(timestamp) / 1000)
    }
    var valid: Bool {
        (0...10800).contains(seconds) && updatedAt > 0 &&
        updatedAt < 10_000_000_000_000 && eventUntil >= 0 &&
        ["ready","first","half","second","end"].contains(phase) &&
        ["camera","ready","lineup","half","sponsor","end"].contains(scene) &&
        ["classic","light"].contains(graphic) &&
        ["","home","away"].contains(goalSide) &&
        [homeColor,awayColor].allSatisfy { $0.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil }
    }
}
struct DirectorSnapshot: Decodable, Sendable {
    let room: String
    let revision: Int
    let state: DirectorState
    func valid(for code: String) -> Bool { room == code && revision > 0 && state.valid }
}
enum DirectorReadError: Error { case expired, invalid }
enum DirectorRoomCode {
    static func normalized(_ raw: String) -> String? {
        let code = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return code.range(of: "^[0-9a-f]{32}$", options: .regularExpression) == nil ? nil : code
    }
}


// Match the web broadcast scoreboard abbreviations, independent of UIKit.
enum CastTeam {
    static func isClubTeam(_ name: String?) -> Bool { knownCrest(name) == "/club-logo.png" }
    static func short(_ name: String?) -> String {
        let locale = Locale(identifier: "tr_TR")
        let value = name ?? ""
        let normalized = value.lowercased(with: locale).folding(options: .diacriticInsensitive, locale: locale)
            .replacingOccurrences(of: "ı", with: "i").filter { $0.isLetter || $0.isNumber }
        let aliases = [("kayalioglu","KAY"),("karabulut","KAR"),("karakurt","KRT"),("akhisar1922","AKH"),
                       ("kirkagac","KIR"),("turgutalp","TUR"),("golmarmara","GÖL")]
        for (key, abbreviation) in aliases where normalized.contains(key) { return abbreviation }
        let fallback = String(value.filter { !$0.isWhitespace }.prefix(3)).uppercased(with: locale)
        return fallback.isEmpty ? "—" : fallback
    }
    static func safeCrest(_ raw: String?) -> String? {
        guard let raw, !raw.isEmpty, raw.count <= 1200,
              let root = URL(string: "https://kayaliogluspor.vercel.app"),
              let url = URL(string: raw, relativeTo: root)?.absoluteURL,
              url.scheme == "https", url.host == root.host, url.port == nil,
              url.user == nil, url.password == nil, url.fragment == nil else { return nil }
        if url.path == "/club-logo.png", url.query == nil { return url.path }
        if url.path.range(of: "^/(crests|media)/[A-Za-z0-9_.-]+$", options: .regularExpression) != nil,
           !url.path.contains(".."), url.query == nil { return url.path }
        if url.path == "/api/club", let query = url.query,
           query.range(of: "^action=image&id=[a-f0-9]{64}$", options: .regularExpression) != nil {
            return url.path + "?" + query
        }
        return nil
    }
    static func knownCrest(_ name: String?) -> String? {
        let value = name ?? ""
        let locale = Locale(identifier: "tr_TR")
        let normalized = value.lowercased(with: locale).folding(options: .diacriticInsensitive, locale: locale)
            .replacingOccurrences(of: "ı", with: "i").filter { $0.isLetter || $0.isNumber }
        let paths = [("kayalioglu","/club-logo.png"),("karabulut","/crests/karabulut.png"),
                     ("karakurt","/crests/karakurt.png"),("akhisar1922","/crests/akhisar1922.png"),
                     ("kirkagac","/crests/kirkagac-altay.png"),("turgutalp","/crests/turgutalp.png"),
                     ("golmarmara","/crests/golmarmara.png")]
        return paths.first(where: { normalized.contains($0.0) })?.1
    }
    static func contrast(_ r: Double, _ g: Double, _ b: Double) -> Bool {
        func linear(_ x: Double) -> Double { x <= 0.04045 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
        let luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
        return luminance > 0.179
    }
}


// Pure timing utility: bounded 5-second, no restart on unrelated revisions.
enum CastGoalAnimation {
    static let duration = 5.0
    static func progress(deadline: Double, now: Double) -> Double? {
        guard deadline.isFinite, now.isFinite, deadline > now, deadline - now <= duration else { return nil }
        return max(0, min(1, 1 - (deadline - now) / duration))
    }
    static func frame(_ progress: Double?) -> String {
        progress.map { String(Int($0 * 20)) } ?? ""
    }
}


// v151 explicitly names home/away; older snapshots used lineup for the club itself.
struct CastLineups {
    let home: String
    let homeSubs: String
    let away: String
    let awaySubs: String
    static func resolve(awayTeam: String?, legacyLineup: String?, legacySubs: String?,
                        homeLineup: String?, homeSubs: String?, awayLineup: String?, awaySubs: String?) -> Self {
        let oldAway = homeLineup == nil && awayLineup == nil && CastTeam.isClubTeam(awayTeam)
        return Self(home: homeLineup ?? (oldAway ? "" : legacyLineup ?? ""),
                    homeSubs: homeSubs ?? (oldAway ? "" : legacySubs ?? ""),
                    away: awayLineup ?? (oldAway ? legacyLineup ?? "" : ""),
                    awaySubs: awaySubs ?? (oldAway ? legacySubs ?? "" : ""))
    }
    static func rows(_ text: String) -> [String] {
        text.split(whereSeparator: \.isNewline).map { String($0).trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.prefix(11).map { String($0.prefix(100)) }
    }
}
