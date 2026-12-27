import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

@MainActor
final class GoogleYouTubeAuth: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var webSession: ASWebAuthenticationSession?
    private let scope = "https://www.googleapis.com/auth/youtube.force-ssl"
    static var clientID: String? {
        guard let id = Bundle.main.object(forInfoDictionaryKey: "GoogleIOSOAuthClientID") as? String,
              id.range(of: "^[A-Za-z0-9-]+\\.apps\\.googleusercontent\\.com$", options: .regularExpression) != nil else { return nil }
        return id
    }
    static var redirectScheme: String? {
        guard let id = clientID else { return nil }
        let reversed = id.split(separator: ".").reversed().joined(separator: ".")
        let types = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]] ?? []
        guard types.contains(where: { ($0["CFBundleURLSchemes"] as? [String])?.contains(reversed) == true }) else { return nil }
        return reversed
    }
    static var configured: Bool { clientID != nil && redirectScheme != nil }
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }.first(where: { $0.isKeyWindow }) ?? ASPresentationAnchor()
    }
    func cancel() { webSession?.cancel(); webSession = nil }
    private func random() -> String {
        // 64 random octets, base64url encoded, within RFC 7636's 43–128 characters.
        let data = Data((0..<64).map { _ in UInt8.random(in: .min ... .max) })
        return base64URL(data)
    }
    private func base64URL(_ bytes: Data) -> String {
        bytes.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    func authorize() async throws -> String {
        guard let client = Self.clientID, let scheme = Self.redirectScheme else { throw YouTubeLiveError.configuration }
        let redirect = scheme + ":/oauthredirect"
        let verifier = random(), state = random()
        let challenge = base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        url.queryItems = ["client_id":client,"redirect_uri":redirect,"response_type":"code","scope":scope,
                          "state":state,"code_challenge":challenge,"code_challenge_method":"S256",
                          "access_type":"online","prompt":"select_account consent"].map { URLQueryItem(name:$0.key,value:$0.value) }
        let callback: URL = try await withCheckedThrowingContinuation { continuation in
            let session = ASWebAuthenticationSession(url: url.url!, callbackURLScheme: scheme) { callback, error in
                if let callback, error == nil { continuation.resume(returning: callback) }
                else { continuation.resume(throwing: YouTubeLiveError.authorization) }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = true
            webSession = session
            if !session.start() { webSession = nil; continuation.resume(throwing: YouTubeLiveError.authorization) }
        }
        webSession = nil
        try Task.checkCancellation()
        guard callback.scheme == scheme, callback.path == "/oauthredirect",
              let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems,
              items.filter({ $0.name == "state" }).count == 1, items.first(where: { $0.name == "state" })?.value == state,
              items.filter({ $0.name == "code" }).count == 1,
              let code = items.first(where: { $0.name == "code" })?.value, !code.isEmpty else { throw YouTubeLiveError.authorization }
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 15
        var req = URLRequest(url: URL(string:"https://oauth2.googleapis.com/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField:"Content-Type")
        let fields = ["client_id":client, "code":code, "code_verifier":verifier, "redirect_uri":redirect, "grant_type":"authorization_code"]
        let safe = CharacterSet.alphanumerics.union(CharacterSet(charactersIn:"-._~"))
        req.httpBody = Data(fields.map { $0.key + "=" + ($0.value.addingPercentEncoding(withAllowedCharacters:safe) ?? "") }.joined(separator:"&").utf8)
        let (data,response) = try await URLSession(configuration:config).data(for:req)
        try Task.checkCancellation()
        struct Token: Decodable { let access_token: String; let token_type: String; let scope: String }
        guard let http = response as? HTTPURLResponse, http.statusCode == 200, http.url?.host == "oauth2.googleapis.com",
              data.count < 64_000, let token = try? JSONDecoder().decode(Token.self, from:data),
              token.token_type.lowercased() == "bearer", token.scope.split(separator:" ").contains(Substring(scope)), !token.access_token.isEmpty else { throw YouTubeLiveError.authorization }
        return token.access_token
    }
}
