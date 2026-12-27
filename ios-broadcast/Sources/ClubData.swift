import Foundation
import UIKit

struct ClubMatch: Decodable, Identifiable, Sendable {
    let id: String
    let home: String
    let away: String
    let date: String
    let status: String
    let homeScore: Int?
    let awayScore: Int?
    let minute: String?
    let lineup: String?
    let substitutes: String?
    let homeLineup: String?
    let homeSubstitutes: String?
    let awayLineup: String?
    let awaySubstitutes: String?
    var rosters: CastLineups {
        CastLineups.resolve(awayTeam: away, legacyLineup: lineup, legacySubs: substitutes, homeLineup: homeLineup,
                            homeSubs: homeSubstitutes, awayLineup: awayLineup, awaySubs: awaySubstitutes)
    }
    var score: String { "\(homeScore.map(String.init) ?? "–") : \(awayScore.map(String.init) ?? "–")" }
    var clock: String {
        switch status {
        case "scheduled": return "MAÇ ÖNCESİ"
        case "finished": return "MAÇ SONU"
        default: return minute?.isEmpty == false ? minute! : "CANLI"
        }
    }
}
struct ClubSponsor: Decodable, Identifiable, Sendable {
    let id: String
    let name: String
    let image: String?
}
struct ClubContent: Decodable, Sendable {
    let matches: [ClubMatch]
    let sponsors: [ClubSponsor]
}
private struct ClubResponse: Decodable { let data: ClubContent }
private struct AuthResponse: Decodable { let authenticated: Bool }

enum StudioError: LocalizedError {
    case auth, invalidKey, noCamera, invalidResponse
    var errorDescription: String? {
        switch self {
        case .auth: return "Yönetici oturumu açılamadı veya süresi doldu."
        case .invalidKey: return "YouTube Studio yayın anahtarını kontrol edin."
        case .noCamera: return "Kamera veya mikrofon izni gerekiyor."
        case .invalidResponse: return "Kulüp verileri alınamadı."
        }
    }
}
actor ClubClient {
    static let origin = "https://kayaliogluspor.vercel.app"
    private let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = true
        configuration.httpCookieAcceptPolicy = .always
        configuration.timeoutIntervalForRequest = 12
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: configuration)
    }()
    private let directorSession: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = false
        configuration.httpCookieStorage = nil
        configuration.timeoutIntervalForRequest = 8
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: configuration)
    }()
    func directorRoom(_ code: String) async throws -> DirectorSnapshot {
        guard DirectorRoomCode.normalized(code) == code,
              let url = URL(string: Self.origin + "/api/club?action=castRead&room=" + code) else { throw DirectorReadError.invalid }
        let (data, response) = try await directorSession.data(from: url)
        guard let http = response as? HTTPURLResponse, http.url?.host == "kayaliogluspor.vercel.app" else { throw DirectorReadError.invalid }
        if http.statusCode == 404 { throw DirectorReadError.expired }
        guard http.statusCode == 200, data.count <= 32_000 else { throw DirectorReadError.invalid }
        let snapshot = try JSONDecoder().decode(DirectorSnapshot.self, from: data)
        guard snapshot.valid(for: code) else { throw DirectorReadError.invalid }
        return snapshot
    }
    func directorSponsor(_ source: String) async -> Data? {
        guard !source.isEmpty, let url = URL(string: source, relativeTo: URL(string: Self.origin))?.absoluteURL,
            url.scheme == "https", url.host == "kayaliogluspor.vercel.app", url.user == nil, url.password == nil else { return nil }
        guard let (data, response) = try? await directorSession.data(from: url),
              let http = response as? HTTPURLResponse, http.statusCode == 200,
              http.url?.host == "kayaliogluspor.vercel.app", data.count <= 5_000_000 else { return nil }
        return data
    }
    private func get(_ path: String) async throws -> Data {
        let (data, response) = try await session.data(from: URL(string: Self.origin + path)!)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw StudioError.invalidResponse }
        return data
    }
    func login(password: String) async throws {
        var request = URLRequest(url: URL(string: Self.origin + "/api/club?action=login")!)
        request.httpMethod = "POST"
        request.setValue(Self.origin, forHTTPHeaderField: "Origin")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["password": password])
        let (data, response) = try await session.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              try JSONDecoder().decode(AuthResponse.self, from: data).authenticated else { throw StudioError.auth }
        guard try await authenticated() else { throw StudioError.auth }
    }
    func authenticated() async throws -> Bool {
        try JSONDecoder().decode(AuthResponse.self, from: await get("/api/club?action=session")).authenticated
    }
    func content() async throws -> ClubContent {
        try JSONDecoder().decode(ClubResponse.self, from: await get("/api/club?public=1")).data
    }
    func sponsorImage(_ source: String?) async -> Data? {
        guard let source, let url = URL(string: source, relativeTo: URL(string: Self.origin))?.absoluteURL, url.scheme == "https",
              url.host == "kayaliogluspor.vercel.app" else { return nil }
        let result = try? await session.data(from: url)
        guard let (data, response) = result, let http = response as? HTTPURLResponse, http.statusCode == 200,
              http.url?.host == "kayaliogluspor.vercel.app", data.count <= 5_000_000 else { return nil }
        return data
    }
    func logout() async {
        var request = URLRequest(url: URL(string: Self.origin + "/api/club?action=logout")!)
        request.httpMethod = "POST"
        request.setValue(Self.origin, forHTTPHeaderField: "Origin")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data("{}".utf8)
        _ = try? await session.data(for: request)
        if let storage = session.configuration.httpCookieStorage {
            for cookie in storage.cookies ?? [] { storage.deleteCookie(cookie) }
        }
    }
}
