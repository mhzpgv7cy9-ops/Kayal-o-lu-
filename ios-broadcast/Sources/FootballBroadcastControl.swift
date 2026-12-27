import Foundation

struct FootballBroadcastControl: Sendable {
    enum Phase: String, Sendable { case ready, first, half, second, end }
    struct Event: Identifiable, Sendable {
        let id = UUID()
        let minute: String
        let label: String
        let side: String?
    }
    var home = 0
    var away = 0
    var phase: Phase = .ready
    var baseSeconds = 0
    var startedAt: TimeInterval?
    var events: [Event] = []
    var goal: (side: String, until: TimeInterval, scorer: String, celebrationUntil: TimeInterval)?
    var now: TimeInterval { ProcessInfo.processInfo.systemUptime }
    var running: Bool { startedAt != nil }
    var seconds: Int { min(10800, max(0, baseSeconds + Int(startedAt.map { max(0, now - $0) } ?? 0))) }
    var clock: String {
        if phase == .ready { return "MAÇ ÖNCESİ" }
        if phase == .half { return "DEVRE ARASI" }
        if phase == .end { return "MAÇ SONU" }
        return String(format: "%02d:%02d", seconds / 60, seconds % 60)
    }
    var activeGoal: String? { goal.flatMap { now < $0.until ? $0.side : nil } }
    mutating func reset(_ match: ClubMatch?) {
        self = FootballBroadcastControl()
        home = min(99, max(0, match?.homeScore ?? 0))
        away = min(99, max(0, match?.awayScore ?? 0))
        let minute = (match?.minute ?? "").split(separator: "+").compactMap { Int($0) }
        baseSeconds = min(10800, max(0, minute.reduce(0, +) * 60))
        if match?.status == "finished" { phase = .end }
        else if ["İY", "IY", "HT", "DEVRE ARASI"].contains(match?.minute ?? "") { phase = .half }
        else if match?.status == "live" { phase = .first }
        else { phase = .ready }
    }
    mutating func log(_ name: String, side: String? = nil) {
        events.insert(Event(minute: String(format: "%02d:%02d", seconds / 60, seconds % 60), label: name, side: side), at: 0)
        if events.count > 80 { events.removeLast() }
    }
    var activeGoalText: String? {
        guard let goal, now < goal.until, !goal.scorer.isEmpty else { return nil }
        return "GOL! · " + goal.scorer
    }
    var goalAnimationProgress: Double? {
        guard let goal, now < goal.until else { return nil }
        return CastGoalAnimation.progress(deadline: goal.celebrationUntil, now: now)
    }
    mutating func adjust(_ side: String, delta: Int, scorer: String = "", clubGoal: Bool = false) {
        guard ["home", "away"].contains(side), [-1, 1].contains(delta) else { return }
        let old = side == "home" ? home : away
        let score = min(99, max(0, old + delta))
        guard score != old else { return }
        if side == "home" { home = score } else { away = score }
        let name = String(scorer.trimmingCharacters(in: .whitespacesAndNewlines).prefix(100))
        log(delta > 0 ? (name.isEmpty ? "Gol" : "Gol · " + name) : "Gol düzeltildi", side: side)
        let stamp = now
        goal = delta > 0 ? (side, stamp + (clubGoal ? 7 : 3.5), name, clubGoal ? stamp + 5 : 0) : nil
    }
    mutating func toggle() {
        guard phase != .half, phase != .end else { return }
        if running { baseSeconds = seconds; startedAt = nil }
        else { if phase == .ready { phase = .first }; startedAt = now }
    }
    mutating func setMinute(_ value: Int) {
        guard (0...180).contains(value) else { return }
        baseSeconds = value * 60
        if running { startedAt = now }
    }
    mutating func setPhase(_ value: Phase) {
        let previous = seconds
        startedAt = nil
        goal = nil
        phase = value
        switch value {
        case .ready: baseSeconds = 0
        case .first: baseSeconds = 0; startedAt = now; log("İlk yarı başladı")
        case .half: baseSeconds = max(2700, previous); log("Devre arası")
        case .second: baseSeconds = 2700; startedAt = now; log("İkinci yarı başladı")
        case .end: baseSeconds = max(5400, previous); log("Maç sonu")
        }
    }
    func overlay(_ match: ClubMatch?) -> ClubMatch? {
        guard let match else { return nil }
        return ClubMatch(id: match.id, home: match.home, away: match.away, date: match.date,
            status: phase == .end ? "finished" : phase == .ready ? "scheduled" : "live",
            homeScore: home, awayScore: away, minute: clock, lineup: match.lineup, substitutes: match.substitutes, homeLineup: match.homeLineup, homeSubstitutes: match.homeSubstitutes, awayLineup: match.awayLineup, awaySubstitutes: match.awaySubstitutes)
    }
}
