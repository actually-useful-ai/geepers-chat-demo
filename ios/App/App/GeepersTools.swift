// GeepersTools — native Apple Foundation Models `Tool` structs that let the
// on-device language model reach live data on the dreamer API gateway.
//
// File Purpose:
//   The on-device model is unreliable at *text-based* tool protocols (it
//   hallucinates JSON, forgets to close braces, invents tool names) but is
//   reliable with grammar-constrained NATIVE tools: Apple compiles each
//   `@Generable Arguments` struct into a sampling grammar, so the model can
//   only emit a well-formed call. Each tool here does one HTTPS GET to a
//   dreamer `/v1/data/...` (or `/v1/utils/...`) endpoint and returns a
//   concise text summary the model can quote back to the user.
//
// Primary Functions/Classes:
//   - WeatherTool   GET {base}/v1/data/weather/current?lat=&lon=
//   - ArxivTool     GET {base}/v1/data/arxiv/search?query=&max_results=3
//   - WikipediaTool GET {base}/v1/data/wikipedia/search?q=&limit=3
//   - NewsTool      GET {base}/v1/utils/news/search?q=&limit=3
//
// Inputs and Outputs (I/O):
//   - Input: model-supplied `@Generable Arguments` (grammar-constrained).
//   - Output: a short human-readable `String` summary (the `Tool` protocol's
//     Output is any `PromptRepresentable`; `String` conforms, so we return
//     prose directly rather than a second `@Generable` struct — the model
//     cites the prose verbatim).
//
// Injection:
//   The dreamer base URL and API key are CONSTRUCTOR params on every tool —
//   never hardcoded. `FoundationModelsPlugin` injects them per call from the
//   JS-supplied `dreamerApiUrl` / `dreamerApiKey`. All requests carry the
//   `X-API-Key` header.
//
// Availability:
//   Double-guarded with `#if canImport(FoundationModels)` +
//   `@available(iOS 26.0, *)` so the App target still compiles at its iOS 15.0
//   deployment floor and on SDKs without FoundationModels.

import Foundation

#if canImport(FoundationModels)
import FoundationModels

// MARK: - Shared dreamer HTTP client

/// Tiny GET-only helper shared by every Geepers tool. Holds the injected
/// base URL + API key, builds the `X-API-Key` request, and returns decoded
/// JSON (`Any`) or throws a `GeepersToolError` the tool body can summarize.
///
/// Not `@available`-gated itself (no FoundationModels symbols) so it can be
/// unit-tested independently, but it only ever ships inside the
/// `canImport(FoundationModels)` island here.
struct DreamerDataClient: Sendable {
    /// Base URL WITHOUT a trailing slash, e.g. "https://dr.eamer.dev".
    let baseURL: String
    /// Value sent as the `X-API-Key` header on every request.
    let apiKey: String

    /// Per-request wall-clock bound. The plugin also bounds the whole
    /// generation, but a tool call that wedges on the network should not
    /// eat the entire generation budget by itself.
    static let requestTimeout: TimeInterval = 12

    enum GeepersToolError: Error, LocalizedError {
        case badBaseURL
        case badStatus(Int)
        case notJSON

        var errorDescription: String? {
            switch self {
            case .badBaseURL: return "The data service URL is not configured."
            case .badStatus(let code): return "The data service returned HTTP \(code)."
            case .notJSON: return "The data service returned an unreadable response."
            }
        }
    }

    /// Issue a GET to `path` (a leading-slash path like "/v1/data/...") with
    /// the supplied query items, returning the parsed JSON object. Percent-
    /// encoding of query values is handled by `URLComponents`.
    func getJSON(path: String, query: [URLQueryItem]) async throws -> Any {
        let trimmedBase = baseURL.hasSuffix("/") ? String(baseURL.dropLast()) : baseURL
        guard var components = URLComponents(string: trimmedBase + path) else {
            throw GeepersToolError.badBaseURL
        }
        components.queryItems = query
        guard let url = components.url else {
            throw GeepersToolError.badBaseURL
        }

        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.timeoutInterval = Self.requestTimeout
        request.setValue(apiKey, forHTTPHeaderField: "X-API-Key")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            throw GeepersToolError.badStatus(http.statusCode)
        }
        guard let parsed = try? JSONSerialization.jsonObject(with: data) else {
            throw GeepersToolError.notJSON
        }
        return parsed
    }
}

// MARK: - WeatherTool

/// GET {base}/v1/data/weather/current?lat={lat}&lon={lon}
///
/// dreamer returns:
/// { "result": { "current": { "short_forecast", "temperature",
///   "temperature_unit", "detailed_forecast", "wind_direction",
///   "wind_speed" }, "location": { "city", "state" } } }
@available(iOS 26.0, *)
struct WeatherTool: Tool {
    let name = "get_weather"
    let description = """
        Get the CURRENT weather for a geographic coordinate. Returns the
        short forecast, temperature, and wind. Call this whenever the user
        asks about the weather, temperature, or conditions at a place — pass
        that place's latitude and longitude.
        """

    private let client: DreamerDataClient

    /// - Parameters:
    ///   - dreamerBaseURL: injected gateway base, e.g. "https://dr.eamer.dev".
    ///   - apiKey: injected `X-API-Key` value.
    init(dreamerBaseURL: String, apiKey: String) {
        self.client = DreamerDataClient(baseURL: dreamerBaseURL, apiKey: apiKey)
    }

    @Generable
    struct Arguments {
        @Guide(description: "Latitude in decimal degrees. Example: 47.6 for Seattle.")
        let lat: Double

        @Guide(description: "Longitude in decimal degrees. Example: -122.3 for Seattle.")
        let lon: Double
    }

    func call(arguments: Arguments) async throws -> String {
        do {
            let json = try await client.getJSON(
                path: "/v1/data/weather/current",
                query: [
                    URLQueryItem(name: "lat", value: String(arguments.lat)),
                    URLQueryItem(name: "lon", value: String(arguments.lon)),
                ]
            )

            guard
                let root = json as? [String: Any],
                let result = root["result"] as? [String: Any],
                let current = result["current"] as? [String: Any]
            else {
                return "No current weather was available for \(arguments.lat), \(arguments.lon)."
            }

            let location = result["location"] as? [String: Any]
            let place: String
            if let city = location?["city"] as? String, !city.isEmpty {
                if let state = location?["state"] as? String, !state.isEmpty {
                    place = "\(city), \(state)"
                } else {
                    place = city
                }
            } else {
                place = "(\(arguments.lat), \(arguments.lon))"
            }

            let short = (current["short_forecast"] as? String) ?? ""
            let unit = (current["temperature_unit"] as? String) ?? "F"
            let tempPart: String
            if let temp = current["temperature"] as? Int {
                tempPart = "\(temp)°\(unit)"
            } else if let temp = current["temperature"] as? Double {
                tempPart = "\(Int(temp.rounded()))°\(unit)"
            } else {
                tempPart = "temperature unavailable"
            }
            let windDir = (current["wind_direction"] as? String) ?? ""
            let windSpeed = (current["wind_speed"] as? String) ?? ""
            let wind = [windDir, windSpeed].filter { !$0.isEmpty }.joined(separator: " ")

            var summary = "Weather for \(place): \(tempPart)"
            if !short.isEmpty { summary += ", \(short)" }
            if !wind.isEmpty { summary += ". Wind \(wind)" }
            summary += "."
            if let detailed = current["detailed_forecast"] as? String, !detailed.isEmpty {
                summary += " \(detailed)"
            }
            return summary
        } catch {
            return "Could not retrieve the weather: \(error.localizedDescription)"
        }
    }
}

// MARK: - ArxivTool

/// GET {base}/v1/data/arxiv/search?query={query}&max_results=3
///
/// dreamer returns:
/// { "count", "query", "results": [ { "title", "authors": [String],
///   "arxiv_id", "pdf_url", ... } ] }
@available(iOS 26.0, *)
struct ArxivTool: Tool {
    let name = "search_arxiv"
    let description = """
        Search arXiv for recent academic preprints on a topic. Returns the
        top 3 papers with title and authors. Call this when the user asks
        about research, papers, or the state of the art on a scientific or
        technical subject.
        """

    private let client: DreamerDataClient

    init(dreamerBaseURL: String, apiKey: String) {
        self.client = DreamerDataClient(baseURL: dreamerBaseURL, apiKey: apiKey)
    }

    @Generable
    struct Arguments {
        @Guide(description: "The research topic or keywords to search arXiv for. Example: diffusion models.")
        let query: String
    }

    func call(arguments: Arguments) async throws -> String {
        do {
            let json = try await client.getJSON(
                path: "/v1/data/arxiv/search",
                query: [
                    URLQueryItem(name: "query", value: arguments.query),
                    URLQueryItem(name: "max_results", value: "3"),
                ]
            )

            guard
                let root = json as? [String: Any],
                let results = root["results"] as? [[String: Any]],
                !results.isEmpty
            else {
                return "No arXiv papers were found for \"\(arguments.query)\"."
            }

            var lines: [String] = ["arXiv results for \"\(arguments.query)\":"]
            for (index, paper) in results.prefix(3).enumerated() {
                let title = (paper["title"] as? String)?
                    .trimmingCharacters(in: .whitespacesAndNewlines) ?? "Untitled"
                let authors = (paper["authors"] as? [String]) ?? []
                let authorText: String
                if authors.isEmpty {
                    authorText = ""
                } else if authors.count <= 3 {
                    authorText = " — \(authors.joined(separator: ", "))"
                } else {
                    authorText = " — \(authors.prefix(3).joined(separator: ", ")) et al."
                }
                lines.append("\(index + 1). \(title)\(authorText)")
            }
            return lines.joined(separator: "\n")
        } catch {
            return "Could not search arXiv: \(error.localizedDescription)"
        }
    }
}

// MARK: - WikipediaTool

/// GET {base}/v1/data/wikipedia/search?q={query}&limit=3
///
/// dreamer returns a DOUBLY-nested shape:
/// { "results": { "count", "query", "results": [ { "title",
///   "description", "url" } ] } }
@available(iOS 26.0, *)
struct WikipediaTool: Tool {
    let name = "search_wikipedia"
    let description = """
        Search Wikipedia for articles matching a query. Returns the top 3
        matching article titles with a short description. Call this when the
        user asks who or what something is, or wants background on a person,
        place, or concept.
        """

    private let client: DreamerDataClient

    init(dreamerBaseURL: String, apiKey: String) {
        self.client = DreamerDataClient(baseURL: dreamerBaseURL, apiKey: apiKey)
    }

    @Generable
    struct Arguments {
        @Guide(description: "The person, place, or topic to look up on Wikipedia. Example: James Webb Space Telescope.")
        let query: String
    }

    func call(arguments: Arguments) async throws -> String {
        do {
            let json = try await client.getJSON(
                path: "/v1/data/wikipedia/search",
                query: [
                    URLQueryItem(name: "q", value: arguments.query),
                    URLQueryItem(name: "limit", value: "3"),
                ]
            )

            // The gateway nests the article list one level deeper than the
            // other data endpoints: root.results.results.
            guard let root = json as? [String: Any] else {
                return "No Wikipedia articles were found for \"\(arguments.query)\"."
            }
            let inner = (root["results"] as? [String: Any])
            let articles = (inner?["results"] as? [[String: Any]])
                ?? (root["results"] as? [[String: Any]])  // tolerate a flatter future shape
                ?? []

            guard !articles.isEmpty else {
                return "No Wikipedia articles were found for \"\(arguments.query)\"."
            }

            var lines: [String] = ["Wikipedia results for \"\(arguments.query)\":"]
            for (index, article) in articles.prefix(3).enumerated() {
                let title = (article["title"] as? String) ?? "Untitled"
                let desc = (article["description"] as? String)?
                    .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                if desc.isEmpty {
                    lines.append("\(index + 1). \(title)")
                } else {
                    lines.append("\(index + 1). \(title) — \(desc)")
                }
            }
            return lines.joined(separator: "\n")
        } catch {
            return "Could not search Wikipedia: \(error.localizedDescription)"
        }
    }
}

// MARK: - NewsTool

/// GET {base}/v1/utils/news/search?q={query}&limit=3
///
/// Confirmed path (2026-06-24) via `dreamer endpoints | grep -i news` →
/// `/v1/utils/news/search`, and `dreamer get v1/utils/news/search q=...` →
/// the search param is `q` (passing `query=` returns
/// `{"error":"q (query) parameter required"}`). NOTE: news lives under
/// `/v1/utils/`, not `/v1/data/` like the other three sources.
///
/// dreamer returns:
/// { "articles": [ { "title", "source", "description", "url",
///   "published_at", "author", "content" } ] }
@available(iOS 26.0, *)
struct NewsTool: Tool {
    let name = "search_news"
    let description = """
        Search recent news articles for a topic. Returns the top 3 headlines
        with their source. Call this when the user asks what is happening,
        for the latest news, or about current events on a subject.
        """

    private let client: DreamerDataClient

    init(dreamerBaseURL: String, apiKey: String) {
        self.client = DreamerDataClient(baseURL: dreamerBaseURL, apiKey: apiKey)
    }

    @Generable
    struct Arguments {
        @Guide(description: "The news topic or keywords to search for. Example: renewable energy.")
        let query: String
    }

    func call(arguments: Arguments) async throws -> String {
        do {
            let json = try await client.getJSON(
                path: "/v1/utils/news/search",
                query: [
                    URLQueryItem(name: "q", value: arguments.query),
                    URLQueryItem(name: "limit", value: "3"),
                ]
            )

            guard
                let root = json as? [String: Any],
                let articles = root["articles"] as? [[String: Any]],
                !articles.isEmpty
            else {
                return "No news articles were found for \"\(arguments.query)\"."
            }

            var lines: [String] = ["News results for \"\(arguments.query)\":"]
            for (index, article) in articles.prefix(3).enumerated() {
                let title = (article["title"] as? String)?
                    .trimmingCharacters(in: .whitespacesAndNewlines) ?? "Untitled"
                let source = (article["source"] as? String) ?? ""
                if source.isEmpty {
                    lines.append("\(index + 1). \(title)")
                } else {
                    lines.append("\(index + 1). \(title) (\(source))")
                }
            }
            return lines.joined(separator: "\n")
        } catch {
            return "Could not search the news: \(error.localizedDescription)"
        }
    }
}

// MARK: - Catalog

/// Build the four Geepers data tools with the injected dreamer base URL and
/// API key. `FoundationModelsPlugin` calls this when `enableTools` is true and
/// registers the result on the `LanguageModelSession`. Mirrors
/// alt-text-apple's `ChatToolCatalog`, but every tool takes injected
/// credentials instead of being parameterless.
@available(iOS 26.0, *)
enum GeepersToolCatalog {
    static func dataTools(dreamerBaseURL: String, apiKey: String) -> [any Tool] {
        [
            WeatherTool(dreamerBaseURL: dreamerBaseURL, apiKey: apiKey),
            ArxivTool(dreamerBaseURL: dreamerBaseURL, apiKey: apiKey),
            WikipediaTool(dreamerBaseURL: dreamerBaseURL, apiKey: apiKey),
            NewsTool(dreamerBaseURL: dreamerBaseURL, apiKey: apiKey),
        ]
    }
}

#endif
