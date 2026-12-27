// Run on a Mac: swiftc Sources/RemoteDirector.swift Tests/RemoteDirectorCheck.swift -o /tmp/director-check && /tmp/director-check
import Foundation

@main
struct RemoteDirectorCheck {
    static func main() throws {
        precondition(CastTeam.short("Kayalıoğluspor") == "KAY")
        precondition(CastTeam.short("Karakurt") == "KRT")
        precondition(CastTeam.short("Karabulutspor") == "KAR")
        precondition(CastTeam.short("Gölmarmaraspor") == "GÖL")
        precondition(CastTeam.short("Kırkağaç Altay") == "KIR")
        precondition(CastTeam.short("Akhisar 1922") == "AKH")
        precondition(CastTeam.knownCrest("Kayalıoğluspor") == "/club-logo.png")
        precondition(CastTeam.knownCrest("Gölmarmaraspor") == "/crests/golmarmara.png")
        precondition(CastTeam.safeCrest("https://kayaliogluspor.vercel.app/crests/karakurt.png") == "/crests/karakurt.png")
        precondition(CastTeam.safeCrest("/api/club?action=image&id=" + String(repeating:"a", count:64)) != nil)
        precondition(CastTeam.safeCrest("https://evil.example/crests/karakurt.png") == nil)
        precondition(CastTeam.safeCrest("/api/club?action=session") == nil)
        precondition(CastTeam.contrast(1, 1, 1))
        precondition(!CastTeam.contrast(0, 0, 0))
        let code = String(repeating: "a", count: 32)
        precondition(DirectorRoomCode.normalized(code.uppercased()) == code)
        precondition(DirectorRoomCode.normalized("abc&action=castClose") == nil)
        let payload = """
        {"room":"\(code)","revision":1,"state":{
        "match":{"id":"m1","home":"Kayalıoğluspor","away":"Rakip","homeScore":2,"awayScore":0,"minute":"50","status":"live","lineup":"1 Kaleci","substitutes":"12 Yedek"},
        "homeColor":"#ff0000","awayColor":"#ffffff","running":true,"seconds":3000,"phase":"second","scene":"camera",
        "score":true,"showLogo":true,"showSponsor":false,"sponsorName":"","sponsorImage":"","goalSide":"home",
        "goalText":"GOL · Fırat Aydan","eventText":"","eventUntil":1800000005000,"lowerThird":"Maçın anlatımı","graphic":"classic","updatedAt":1800000000000}}
        """
        let snapshot = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(payload.utf8))
        precondition(snapshot.valid(for: code))
        precondition(!snapshot.valid(for: String(repeating: "b", count: 32)))
        precondition(snapshot.state.clock(at: 1800000002500) == "50:02")
        precondition(snapshot.state.eventActive(at: 1800000004999))
        precondition(!snapshot.state.eventActive(at: 1800000005000))
        // First five seconds use club-only animation; last two show scorer.
        let goalPayload = payload.replacingOccurrences(of: "1800000005000", with: "1800000007000")
        let goal = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(goalPayload.utf8)).state
        precondition(goal.goalAnimationProgress(at: 1800000000000) == 0)
        precondition(abs((goal.goalAnimationProgress(at: 1800000004000) ?? -1) - 0.8) < 0.0001)
        precondition(goal.goalAnimationProgress(at: 1800000005000) == nil)
        precondition(goal.eventActive(at: 1800000006999))
        precondition(goal.goalText == "GOL · Fırat Aydan")
        let repeatPayload = goalPayload.replacingOccurrences(of: #""updatedAt":1800000000000"#, with: #""updatedAt":1800000003000"#)
        let repeated = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(repeatPayload.utf8)).state
        precondition(repeated.goalAnimationProgress(at: 1800000004000) == goal.goalAnimationProgress(at: 1800000004000))
        let awayGoal = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(goalPayload.replacingOccurrences(of: #""goalSide":"home""#, with: #""goalSide":"away""#).utf8)).state
        precondition(awayGoal.goalAnimationProgress(at: 1800000000000) == nil)
        let legacy = CastLineups.resolve(awayTeam: "Kayalıoğluspor", legacyLineup: "Kayalı oyuncu", legacySubs: "Kayalı yedek", homeLineup: nil, homeSubs: nil, awayLineup: nil, awaySubs: nil)
        precondition(legacy.home.isEmpty && legacy.away == "Kayalı oyuncu" && legacy.awaySubs == "Kayalı yedek")
        let explicit = CastLineups.resolve(awayTeam: "Kayalıoğluspor", legacyLineup: "Ev", legacySubs: "Ev yedek", homeLineup: "Ev", homeSubs: "Ev yedek", awayLineup: "Kayalı", awaySubs: "Kayalı yedek")
        precondition(explicit.home == "Ev" && explicit.away == "Kayalı" && explicit.homeSubs == "Ev yedek" && explicit.awaySubs == "Kayalı yedek")
        let bounded = CastLineups.rows(Array(repeating:"Oyuncu",count:20).joined(separator:"\n"))
        precondition(bounded.count == 11)
        let ready = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(payload.replacingOccurrences(of: #""phase":"second""#, with: #""phase":"ready""#).utf8))
        precondition(ready.state.clock(at: 1800000002500) == "MAÇ ÖNCESİ")
        let invalid = payload.replacingOccurrences(of: #""scene":"camera""#, with: #""scene":"startYouTube""#)
        let bad = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(invalid.utf8))
        precondition(!bad.valid(for: code))
        print("Remote director decoding, capability, clock, goal timing, both-side rosters, event and scene checks passed.")
    }
}
