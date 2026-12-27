import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

@main
struct YouTubeLiveCheck {
    static func main() async throws {
        precondition(BroadcastVisibility.privateVideo.rawValue == "private")
        precondition(YouTubeLiveAPI.validIngest("rtmps://a.rtmps.youtube.com:443/live2", key:"test-key-1234"))
        precondition(!YouTubeLiveAPI.validIngest("rtmp://a.rtmp.youtube.com/live2", key:"test-key-1234"))
        precondition(!YouTubeLiveAPI.validIngest("rtmps://a.rtmps.youtube.com.attacker.example/live2", key:"test-key-1234"))
        for visibility in BroadcastVisibility.allCases {
            try await simulate(selection: visibility, mismatch: false)
        }
        try await simulate(selection: .privateVideo, mismatch: true)
        print("YouTube private/unlisted/public creation, binding, verified privacy, RTMPS host and mismatch checks passed.")
    }
    static func simulate(selection: BroadcastVisibility, mismatch: Bool) async throws {
        var step = 0
        let api = YouTubeLiveAPI(token: "TEST-ONLY") { request in
            step += 1
            precondition(request.value(forHTTPHeaderField:"Authorization") == "Bearer TEST-ONLY")
            let url = request.url!
            let response = HTTPURLResponse(url:url, statusCode:200, httpVersion:nil, headerFields:nil)!
            func data(_ json: Any) throws -> Data { try JSONSerialization.data(withJSONObject:json) }
            var broadcast: [String: Any] = ["id":"broadcast","snippet":["channelId":"club"],"status":["privacyStatus":selection.rawValue,"lifeCycleStatus":"live"],
                                                      "contentDetails":["enableAutoStart":true,"enableAutoStop":true,"boundStreamId":"stream","monitorStream":["enableMonitorStream":false]]]
            switch step {
            case 1:
                precondition(url.path.hasSuffix("/channels") && request.httpMethod == "GET")
                return (try data(["items":[["id":"club","snippet":["title":"Kayalıoğluspor TV"]]]]),response)
            case 2:
                precondition(url.path.hasSuffix("/liveBroadcasts") && request.httpMethod == "POST")
                let payload = try JSONSerialization.jsonObject(with:request.httpBody!) as! [String: Any]
                precondition((payload["status"] as? [String:String])?["privacyStatus"] == selection.rawValue)
                precondition((payload["contentDetails"] as? [String:Any])?["enableAutoStart"] as? Bool == true)
                precondition((payload["contentDetails"] as? [String:Any])?["enableAutoStop"] as? Bool == true)
                return (try data(broadcast), response)
            case 3:
                precondition(url.path.hasSuffix("/liveStreams") && request.httpMethod == "POST")
                let payload = try JSONSerialization.jsonObject(with:request.httpBody!) as! [String:Any]
                precondition((payload["contentDetails"] as? [String:Bool])?["isReusable"] == false)
                return (try data(["id":"stream","cdn":["ingestionInfo":["streamName":"test-key-1234","rtmpsIngestionAddress":"rtmps://a.rtmps.youtube.com:443/live2"]]]),response)
            case 4:
                precondition(url.path.hasSuffix("/liveBroadcasts/bind") && request.httpMethod == "POST")
                let params = URLComponents(url:url,resolvingAgainstBaseURL:false)!.queryItems!
                precondition(params.contains(URLQueryItem(name:"streamId",value:"stream")))
                return (try data(broadcast),response)
            case 5:
                precondition(url.path.hasSuffix("/liveBroadcasts") && request.httpMethod == "GET")
                if mismatch { broadcast["status"] = ["privacyStatus":"public"] }
                return (try data(["items":[broadcast]]),response)
            case 6:
                precondition(url.path.hasSuffix("/liveBroadcasts") && request.httpMethod == "GET")
                return (try data(["items":[broadcast]]),response)
            default: fatalError("Unexpected request")
            }
        }
        let channel = try await api.channel()
        do {
            let prepared = try await api.prepare(title:"Match",channelID:channel.id,visibility:selection,resolution:"720p")
            precondition(!mismatch && prepared.visibility == selection)
            let status = try await api.broadcastStatus(id:prepared.id,channelID:channel.id,visibility:selection)
            precondition(status == "live")
        } catch YouTubeLiveError.privacyMismatch {
            precondition(mismatch)
        }
        precondition(step == (mismatch ? 5 : 6))
    }
}
