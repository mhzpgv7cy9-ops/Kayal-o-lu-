import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

enum BroadcastVisibility: String, CaseIterable, Identifiable, Sendable {
    case privateVideo = "private", unlisted = "unlisted", publicVideo = "public"
    var id: String { rawValue }
    var title: String {
        switch self { case .privateVideo: return "Gizli"; case .unlisted: return "Liste dışı"; case .publicVideo: return "Herkese açık" }
    }
}
struct YouTubeChannel: Decodable, Sendable {
    let id: String
    let snippet: Snippet
    struct Snippet: Decodable, Sendable { let title: String }
}
struct YouTubePreparedBroadcast: Sendable {
    let id: String
    let ingestionURL: String
    let streamKey: String
    let visibility: BroadcastVisibility
}
enum YouTubeLiveError: LocalizedError {
    case configuration, authorization, invalidResponse, privacyMismatch, server(Int), badChannel
    var errorDescription: String? {
        switch self {
        case .configuration: return "Google iOS OAuth yapılandırması eksik. Otomatik yayın kapalı."
        case .authorization: return "Google yetkilendirmesi geçersiz veya iptal edildi. Yeniden bağlanın."
        case .invalidResponse: return "YouTube yayın yanıtı doğrulanamadı. Görüntü gönderilmedi."
        case .privacyMismatch: return "YouTube görünürlüğü veya yayın bağlantısı doğrulanamadı. Görüntü gönderilmedi."
        case .server(let status): return "YouTube API hatası (HTTP \(status)). Google izinlerini, kanalın canlı yayın yeterliliğini ve kotayı kontrol edin. Görüntü gönderilmedi."
        case .badChannel: return "Yetkili YouTube kanalı doğrulanamadı."
        }
    }
}
struct YouTubeLiveAPI {
    typealias Transport = (URLRequest) async throws -> (Data, URLResponse)
    private let transport: Transport
    private let token: String
    init(token: String, transport: Transport? = nil) {
        self.token = token
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 15
        let session = URLSession(configuration: config)
        self.transport = transport ?? { request in try await session.data(for: request) }
    }
    private struct List<T: Decodable>: Decodable { let items: [T] }
    private struct Broadcast: Decodable {
        let id: String
        let snippet: Snippet?
        let status: Status?
        let contentDetails: Details?
        struct Snippet: Decodable { let channelId: String? }
        struct Status: Decodable { let privacyStatus: String?; let lifeCycleStatus: String? }
        struct Details: Decodable { let boundStreamId: String?; let enableAutoStart: Bool?; let enableAutoStop: Bool?; let monitorStream: Monitor?; struct Monitor: Decodable { let enableMonitorStream: Bool? } }
    }
    private struct Stream: Decodable {
        let id: String
        let cdn: CDN?
        struct CDN: Decodable {
            let ingestionInfo: Ingest?
            struct Ingest: Decodable { let streamName: String; let rtmpsIngestionAddress: String }
        }
    }
    private func request<T: Decodable>(_ resource: String, method: String = "GET", query: [String: String], body: [String: Any]? = nil) async throws -> T {
        try Task.checkCancellation()
        guard !token.isEmpty, token.count < 8192 else { throw YouTubeLiveError.authorization }
        var parts = URLComponents(string: "https://youtube.googleapis.com/youtube/v3/" + resource)!
        parts.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        var req = URLRequest(url: parts.url!)
        req.httpMethod = method
        req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await transport(req)
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse,
              http.url?.host == "youtube.googleapis.com", data.count < 1_000_000 else { throw YouTubeLiveError.invalidResponse }
        guard (200...299).contains(http.statusCode) else { throw YouTubeLiveError.server(http.statusCode) }
        return try JSONDecoder().decode(T.self, from: data)
    }
    func channel() async throws -> YouTubeChannel {
        let list: List<YouTubeChannel> = try await request("channels", query: ["part":"id,snippet", "mine":"true"])
        guard list.items.count == 1, let channel = list.items.first, !channel.id.isEmpty else { throw YouTubeLiveError.badChannel }
        return channel
    }
    // No encoder transmission occurs here. Fresh non-reusable stream and
    // verified read-back of privacy + binding are required before returning a key.
    func prepare(title: String, channelID: String, visibility: BroadcastVisibility = .privateVideo, resolution: String, now: Date = Date()) async throws -> YouTubePreparedBroadcast {
        let name = String(title.trimmingCharacters(in: .whitespacesAndNewlines).prefix(100))
        guard !name.isEmpty, !channelID.isEmpty, ["720p","1080p"].contains(resolution) else { throw YouTubeLiveError.invalidResponse }
        let broadcast: Broadcast = try await request("liveBroadcasts", method: "POST", query: ["part":"id,snippet,status,contentDetails"], body:[
            "snippet":["title":name, "scheduledStartTime":ISO8601DateFormatter().string(from: now.addingTimeInterval(60))],
            "status":["privacyStatus":visibility.rawValue],
            "contentDetails":["enableAutoStart":true, "enableAutoStop":true, "monitorStream":["enableMonitorStream":false]]
        ])
        guard !broadcast.id.isEmpty, broadcast.status?.privacyStatus == visibility.rawValue,
              broadcast.snippet?.channelId == channelID else { throw YouTubeLiveError.privacyMismatch }
        let stream: Stream = try await request("liveStreams", method: "POST", query:["part":"id,snippet,cdn,contentDetails"], body:[
            "snippet":["title":name], "cdn":["ingestionType":"rtmp","resolution":resolution,"frameRate":"30fps"],
            "contentDetails":["isReusable":false]
        ])
        guard !stream.id.isEmpty, let ingest = stream.cdn?.ingestionInfo,
              Self.validIngest(ingest.rtmpsIngestionAddress, key: ingest.streamName) else { throw YouTubeLiveError.invalidResponse }
        let bound: Broadcast = try await request("liveBroadcasts/bind", method:"POST", query:["part":"id,snippet,status,contentDetails","id":broadcast.id,"streamId":stream.id])
        guard bound.id == broadcast.id, bound.contentDetails?.boundStreamId == stream.id else { throw YouTubeLiveError.privacyMismatch }
        let readback: List<Broadcast> = try await request("liveBroadcasts", query:["part":"id,snippet,status,contentDetails","id":broadcast.id])
        guard readback.items.count == 1, let verified = readback.items.first,
              verified.id == broadcast.id, verified.snippet?.channelId == channelID,
              verified.status?.privacyStatus == visibility.rawValue,
              verified.contentDetails?.boundStreamId == stream.id,
              verified.contentDetails?.enableAutoStart == true,
              verified.contentDetails?.enableAutoStop == true,
              verified.contentDetails?.monitorStream?.enableMonitorStream != true else { throw YouTubeLiveError.privacyMismatch }
        return YouTubePreparedBroadcast(id: broadcast.id, ingestionURL: ingest.rtmpsIngestionAddress, streamKey: ingest.streamName, visibility: visibility)
    }
    // Verify server-side live status before showing "canlı" in the native UI.
    func broadcastStatus(id: String, channelID: String, visibility: BroadcastVisibility) async throws -> String {
        let list: List<Broadcast> = try await request("liveBroadcasts",query:["part":"id,snippet,status","id":id])
        guard list.items.count == 1, let b=list.items.first, b.id==id,
              b.snippet?.channelId==channelID, b.status?.privacyStatus==visibility.rawValue else { throw YouTubeLiveError.privacyMismatch }
        guard let status=b.status?.lifeCycleStatus else { throw YouTubeLiveError.invalidResponse }
        return status
    }
    static func validIngest(_ address: String, key: String) -> Bool {
        guard let url = URLComponents(string: address), url.scheme == "rtmps",
              let host = url.host?.lowercased(), host.hasSuffix(".rtmps.youtube.com"),
              url.port == nil || url.port == 443, url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
              url.path == "/live2" || url.path == "/live2/" else { return false }
        return key.range(of: "^[A-Za-z0-9_-]{8,128}$", options: .regularExpression) != nil
    }
}
