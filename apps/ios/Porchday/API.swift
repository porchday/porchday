import Foundation

actor API {
    static let shared = API()
    let baseURL = ServerConfiguration.origin
    private let session: URLSession
    private var cookies: [String: String] = [:]
    private let reads = NativeReadCache()
    private var sessionGeneration = 0
    func invalidateReads() async { await reads.invalidate() }
    func readGeneration() async -> Int { await reads.generation }
    init() {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil; config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.httpCookieStorage = nil; config.httpShouldSetCookies = false
        session = URLSession(configuration: config, delegate: SameOriginRedirects(origin: ServerConfiguration.origin), delegateQueue: nil)
        if let data = try? SecureStore.read("session"), let loaded = try? JSONDecoder().decode([String: String].self, from: data) { cookies = loaded }
    }
    func request(_ path: String, method: String = "GET", body: JSON? = nil) async throws -> JSON {
        let data = try await bytes(path, method: method, body: body.map { try JSONEncoder().encode($0) }, contentType: "application/json")
        if data.isEmpty { return .object([:]) }; return try JSONDecoder().decode(JSON.self, from: data)
    }
    func bytes(_ path: String, method: String = "GET", body: Data? = nil, contentType: String = "application/octet-stream") async throws -> Data {
        if method == "GET", body == nil, NativeReadCache.permits(path) {
            return try await reads.read(path) { try await self.networkBytes(path, method: method, body: body, contentType: contentType) }
        }
        let invalidates = method != "GET" && !["/api/v1/feed/read", "/api/v1/feed/read-all"].contains(path)
        if invalidates {
            if path.hasPrefix("/api/auth/") { sessionGeneration += 1 }
            await reads.invalidate()
        }
        do {
            let result = try await networkBytes(path, method: method, body: body, contentType: contentType)
            if invalidates { await reads.invalidate() }
            return result
        } catch {
            if invalidates { await reads.invalidate() }
            throw error
        }
    }
    private func networkBytes(_ path: String, method: String, body: Data?, contentType: String) async throws -> Data {
        let generation = sessionGeneration
        guard path.hasPrefix("/api/"), let url = URL(string: path, relativeTo: baseURL)?.absoluteURL, ServerConfiguration.permits(url, origin: baseURL) else { throw PorchError.message("Untrusted server address.") }
        var req = URLRequest(url: url); req.httpMethod = method; req.httpBody = body
        req.setValue(baseURL.absoluteString, forHTTPHeaderField: "Origin")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if body != nil { req.setValue(contentType, forHTTPHeaderField: "Content-Type") }
        if !cookies.isEmpty { req.setValue(cookies.map { "\($0.key)=\($0.value)" }.joined(separator: "; "), forHTTPHeaderField: "Cookie") }
        let (data, response) = try await session.data(for: req)
        guard generation == sessionGeneration else { throw CancellationError() }
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse else { throw PorchError.message("No server response. Try again when connected.") }
        let headers = Dictionary(uniqueKeysWithValues: http.allHeaderFields.compactMap { key, value -> (String, String)? in guard let key = key as? String, let value = value as? String else { return nil }; return (key, value) })
        let previousCookies = cookies
        for cookie in HTTPCookie.cookies(withResponseHeaderFields: headers, for: url) {
            if cookie.expiresDate.map({ $0 <= Date() }) == true || cookie.value.isEmpty { cookies.removeValue(forKey: cookie.name) } else { cookies[cookie.name] = cookie.value }
        }
        if cookies != previousCookies { try SecureStore.write(JSONEncoder().encode(cookies), account: "session") }
        guard (200..<300).contains(http.statusCode) else {
            if [401, 403].contains(http.statusCode) { await reads.invalidate() }
            let error = (try? JSONDecoder().decode(JSON.self, from: data)) ?? .null
            let message = error["error"]["message"].string ?? error["message"].string ?? error["error"]["code"].string ?? "This action is unavailable. Please try again."
            throw PorchError.api(code:error["error"]["code"].string ?? error["code"].string ?? "REQUEST_FAILED",message:message.replacingOccurrences(of:"_",with:" "),details:error["error"]["details"])
        }
        return data
    }
    /// Bounds the response while reading it, including a missing/dishonest
    /// Content-Length header. Video data never passes through the JSON decoder.
    func videoChunk(_ path:String,expectedSize:Int) async throws -> Data {
        guard (17...4_194_320).contains(expectedSize),(path.hasPrefix("/api/v1/videos/")||path.hasPrefix("/api/v1/exports/")),let url=URL(string:path,relativeTo:baseURL)?.absoluteURL,ServerConfiguration.permits(url,origin:baseURL) else { throw VideoV2Error.integrity }
        let generation = sessionGeneration
        var request=URLRequest(url:url);request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue(baseURL.absoluteString,forHTTPHeaderField:"Origin")
        if !cookies.isEmpty { request.setValue(cookies.map { "\($0.key)=\($0.value)" }.joined(separator:"; "),forHTTPHeaderField:"Cookie") }
        let (stream,response)=try await session.bytes(for:request)
        guard generation == sessionGeneration else { throw CancellationError() }
        try Task.checkCancellation()
        guard let http=response as? HTTPURLResponse,http.statusCode==200,
              response.expectedContentLength<0 || response.expectedContentLength==Int64(expectedSize) else { throw VideoV2Error.integrity }
        let headers=Dictionary(uniqueKeysWithValues:http.allHeaderFields.compactMap{key,value -> (String,String)? in guard let key=key as? String,let value=value as? String else{return nil};return(key,value)})
        let previousCookies = cookies
        for cookie in HTTPCookie.cookies(withResponseHeaderFields:headers,for:url) { if cookie.expiresDate.map({$0<=Date()})==true || cookie.value.isEmpty {cookies.removeValue(forKey:cookie.name)} else {cookies[cookie.name]=cookie.value} }
        if cookies != previousCookies { try SecureStore.write(JSONEncoder().encode(cookies),account:"session") }
        var data=Data();data.reserveCapacity(expectedSize)
        for try await byte in stream { if data.count>=expectedSize { throw VideoV2Error.integrity };data.append(byte) }
        guard data.count==expectedSize else { throw VideoV2Error.integrity };return data
    }
    func social(_ path: String, method: String = "GET", body: JSON? = nil) async throws -> JSON { try await request("/api/v1" + path, method: method, body: body) }
    func auth(_ path: String, body: JSON? = nil, method: String = "POST") async throws -> JSON {
        let prepared: JSON?
        if let body { prepared = try await PasswordAccess.body(path, body, api: self) } else { prepared = nil }
        return try await request("/api/auth/" + path, method: method, body: prepared)
    }
    func clearSession() async { sessionGeneration += 1; cookies = [:]; SecureStore.delete("session"); await reads.invalidate() }
}

private final class SameOriginRedirects:NSObject,URLSessionTaskDelegate,@unchecked Sendable {
    private let origin: URL
    init(origin: URL) { self.origin = origin; super.init() }
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void) {
        completionHandler(request.url.map { ServerConfiguration.permits($0, origin: origin) } == true ? request:nil)
    }
}
