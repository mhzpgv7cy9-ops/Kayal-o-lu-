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
        let ready = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(payload.replacingOccurrences(of: #""phase":"second""#, with: #""phase":"ready""#).utf8))
        precondition(ready.state.clock(at: 1800000002500) == "MAÇ ÖNCESİ")
        let invalid = payload.replacingOccurrences(of: #""scene":"camera""#, with: #""scene":"startYouTube""#)
        let bad = try JSONDecoder().decode(DirectorSnapshot.self, from: Data(invalid.utf8))
        precondition(!bad.valid(for: code))
        print("Remote director decoding, capability, clock, event and scene checks passed.")
    }
}
