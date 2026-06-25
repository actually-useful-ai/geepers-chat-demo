import Capacitor
import Foundation

#if canImport(FoundationModels)
import FoundationModels
#endif

/// Capacitor bridge for Apple's on-device LLM (Foundation Models, iOS 26+).
///
/// Geepers chat is freeform text, so this is a LEAN, chat-only port of the
/// proven idea-tiles plugin: just `isAvailable` (capability probe) and
/// `generate` (one-shot text completion). There is no `@Generable`
/// grammar-constrained path — that only matters for the tile-grammar app.
///
/// The plugin returns `available: false` (instead of throwing) from
/// `isAvailable` when the framework or Apple Intelligence isn't usable, so
/// the JS side can fall back to its cloud LLM path. `generate` rejects with
/// a reason string on failure or timeout.
///
/// All FoundationModels code is double-guarded with
/// `#if canImport(FoundationModels)` + `if #available(iOS 26.0, *)` so the
/// file still COMPILES on the simulator and on older SDKs (deployment target
/// here is iOS 15.0) — it just reports `unsupportedOS` there.
///
/// Wired via `Main.storyboard` (bridge VC customClass = `App.AppViewController`)
/// and registered in `AppViewController.capacitorDidLoad()` — Capacitor only
/// auto-discovers SPM-loaded plugins, so app-local `.swift` plugins must be
/// registered manually.
@objc(FoundationModelsPlugin)
public class FoundationModelsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FoundationModelsPlugin"
    public let jsName = "FoundationModels"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "generate", returnType: CAPPluginReturnPromise),
    ]

    /// Capability probe. Resolves `{ available, reason?, transient }`.
    ///
    /// `reason` ∈ "deviceNotEligible" | "appleIntelligenceNotEnabled"
    ///            | "modelNotReady" | "unsupportedOS".
    /// `transient` is true ONLY for `modelNotReady` — the model assets
    /// rehydrate after a reboot/OS update and availability flips to
    /// `.available` on its own. The JS side must NOT latch "unavailable"
    /// for the session on a transient reason, or the UI tells the user
    /// Apple Intelligence is off when it's merely warming up.
    @objc func isAvailable(_ call: CAPPluginCall) {
        if #available(iOS 26.0, *) {
            #if canImport(FoundationModels)
            let model = SystemLanguageModel.default
            switch model.availability {
            case .available:
                call.resolve([
                    "available": true,
                    "transient": false,
                ])
            case .unavailable(let reason):
                let reasonName: String
                var transient = false
                switch reason {
                case .deviceNotEligible:
                    reasonName = "deviceNotEligible"
                case .appleIntelligenceNotEnabled:
                    reasonName = "appleIntelligenceNotEnabled"
                case .modelNotReady:
                    reasonName = "modelNotReady"
                    transient = true
                @unknown default:
                    // Unknown future reasons: assume transient so the JS
                    // side re-probes rather than latching off permanently.
                    reasonName = "modelNotReady"
                    transient = true
                }
                call.resolve([
                    "available": false,
                    "reason": reasonName,
                    "transient": transient,
                ])
            }
            #else
            // Framework not in the SDK at compile time → treat as the OS
            // not supporting it. Permanent for this build.
            call.resolve([
                "available": false,
                "reason": "unsupportedOS",
                "transient": false,
            ])
            #endif
        } else {
            call.resolve([
                "available": false,
                "reason": "unsupportedOS",
                "transient": false,
            ])
        }
    }

    /// One-shot freeform text completion. Resolves `{ text }`, or
    /// `{ text, toolEvents }` when native tool-calling is enabled.
    ///
    /// Builds a `LanguageModelSession(instructions:)` seeded with
    /// `systemPrompt` when present, runs a single `session.respond(to:options:)`
    /// with the requested temperature, and hard-bounds the call (15s without
    /// tools, 30s with tools — a tool turn may make several network round-trips
    /// to dreamer). Rejects with a reason string (one of the `isAvailable`
    /// reasons, or a timeout/failure message) so the JS layer can fall back to
    /// cloud.
    ///
    /// Tool-calling args (all optional; tools off when `enableTools` is absent
    /// or false — then this behaves exactly as the chat-only port did):
    ///   - `enableTools` (Bool): register the 4 Geepers data tools on the
    ///     session so the on-device model can fetch live weather/arxiv/
    ///     wikipedia/news from dreamer via grammar-constrained native calls.
    ///   - `dreamerApiUrl` (String): gateway base, e.g. "https://dr.eamer.dev".
    ///     REQUIRED when `enableTools` is true; the tools have nowhere to call
    ///     without it.
    ///   - `dreamerApiKey` (String): value sent as the `X-API-Key` header on
    ///     every tool request. REQUIRED when `enableTools` is true.
    ///
    /// When tools run, the resolved object adds `toolEvents`: an ordered array
    /// of `{ name, args, result }` extracted from the session transcript so the
    /// JS side can show provenance ("fetched weather", etc.) and the exact
    /// tool output the model was given.
    @objc func generate(_ call: CAPPluginCall) {
        guard let prompt = call.getString("prompt") else {
            call.reject("Missing required field: prompt")
            return
        }
        let systemPrompt = call.getString("systemPrompt")
        let temperature = call.getDouble("temperature") ?? 0.7
        let maxTokens = call.getInt("maxTokens") ?? 1024

        let enableTools = call.getBool("enableTools") ?? false
        let dreamerApiUrl = call.getString("dreamerApiUrl") ?? ""
        let dreamerApiKey = call.getString("dreamerApiKey") ?? ""

        // Tools need both a base URL and a key to reach dreamer. If asked to
        // enable tools without them, fail loudly rather than silently shipping
        // a session whose tools all 401/no-op — the JS side passed bad config.
        if enableTools && (dreamerApiUrl.isEmpty || dreamerApiKey.isEmpty) {
            call.reject("enableTools requires dreamerApiUrl and dreamerApiKey")
            return
        }

        if #available(iOS 26.0, *) {
            #if canImport(FoundationModels)
            Task {
                do {
                    let model = SystemLanguageModel.default
                    if case .unavailable(let reason) = model.availability {
                        // Reject with the stable reason string so the JS
                        // layer can distinguish transient `modelNotReady`
                        // (re-probe) from permanent negatives (latch cloud).
                        let reasonName: String
                        switch reason {
                        case .deviceNotEligible:
                            reasonName = "deviceNotEligible"
                        case .appleIntelligenceNotEnabled:
                            reasonName = "appleIntelligenceNotEnabled"
                        case .modelNotReady:
                            reasonName = "modelNotReady"
                        @unknown default:
                            reasonName = "modelNotReady"
                        }
                        call.reject(reasonName)
                        return
                    }

                    // Build the session WITH the Geepers data tools registered
                    // when asked. The model can only emit grammar-constrained
                    // calls to these; their results are summarized as plain
                    // text it cites back. Without tools, identical to before.
                    let tools: [any Tool] = enableTools
                        ? GeepersToolCatalog.dataTools(
                            dreamerBaseURL: dreamerApiUrl,
                            apiKey: dreamerApiKey
                          )
                        : []

                    let session: LanguageModelSession
                    if let sp = systemPrompt, !sp.isEmpty {
                        session = LanguageModelSession(
                            tools: tools,
                            instructions: Instructions { sp }
                        )
                    } else {
                        session = LanguageModelSession(tools: tools)
                    }

                    let options = GenerationOptions(
                        temperature: temperature,
                        maximumResponseTokens: maxTokens
                    )

                    // A tool turn can make several dreamer round-trips, so give
                    // it a larger budget than the pure-text path.
                    let timeoutSeconds: Double = enableTools ? 30 : 15

                    // Snapshot the transcript length before the turn so we can
                    // diff out exactly this turn's tool calls/outputs after.
                    let entriesBefore = enableTools
                        ? Array(session.transcript).count
                        : 0

                    // Hard-bound the Apple Intelligence call. Without this, a
                    // wedged framework (asset hydration, Apple Intelligence
                    // toggled mid-call, low-power throttle) would leave the JS
                    // side awaiting forever. The JS layer is expected to bound
                    // the round-trip independently too; this is the native
                    // guard for the case where the bridge swallows the
                    // rejection.
                    let text = try await Self.withTimeout(seconds: timeoutSeconds) {
                        let response = try await session.respond(to: prompt, options: options)
                        return response.content
                    }

                    if enableTools {
                        let toolEvents = Self.toolEvents(
                            from: session,
                            entriesBefore: entriesBefore
                        )
                        call.resolve([
                            "text": text,
                            "toolEvents": toolEvents,
                        ])
                    } else {
                        call.resolve(["text": text])
                    }
                } catch is FoundationModelsTimeout {
                    call.reject("modelNotReady")
                } catch {
                    call.reject("FoundationModels generation failed: \(error.localizedDescription)")
                }
            }
            #else
            call.reject("unsupportedOS")
            #endif
        } else {
            call.reject("unsupportedOS")
        }
    }

    #if canImport(FoundationModels)
    /// Diff the session transcript from `entriesBefore` to the end and turn
    /// each tool call (paired with its output) into a `{ name, args, result }`
    /// dictionary the JS side can render and audit.
    ///
    /// Mirrors alt-text-apple's `TranscriptToolRunExtractor`, but instead of a
    /// name-only provenance chip it also carries the JSON arguments the model
    /// generated and the tool's returned text — Geepers tools hit the network,
    /// so the UI wants to show *what* was fetched, not just *that* something
    /// was.
    ///
    /// Pairing is POSITIONAL by tool name, not by id: `Transcript.ToolCall`
    /// exposes only `toolName` and `arguments` publicly (no documented `id`
    /// getter), so we can't join on a stable key. The transcript is ordered —
    /// each `.toolCalls` entry is followed by the matching `.toolOutput`
    /// entries — so we keep a per-name FIFO of outputs and pop the next one
    /// when we reach each call. This is robust to multiple calls of the same
    /// tool in one turn and tolerant of a call whose output never arrived
    /// (result comes back empty rather than mismatched).
    @available(iOS 26.0, *)
    private static func toolEvents(
        from session: LanguageModelSession,
        entriesBefore: Int
    ) -> [[String: String]] {
        let entries = Array(session.transcript)
        guard entriesBefore < entries.count else { return [] }
        let newEntries = Array(entries.dropFirst(entriesBefore))

        // First pass: bucket tool outputs by tool name, preserving order, so
        // each call can claim the next output its tool produced.
        var outputsByName: [String: [String]] = [:]
        for entry in newEntries {
            if case .toolOutput(let output) = entry {
                outputsByName[output.toolName, default: []]
                    .append(segmentsText(output.segments))
            }
        }

        // Second pass: emit one event per call, in transcript order, popping
        // the front of that tool's output queue.
        var nextOutputIndex: [String: Int] = [:]
        var events: [[String: String]] = []
        for entry in newEntries {
            guard case .toolCalls(let calls) = entry else { continue }
            for toolCall in calls {
                let name = toolCall.toolName
                let idx = nextOutputIndex[name, default: 0]
                let queue = outputsByName[name] ?? []
                let result = idx < queue.count ? queue[idx] : ""
                nextOutputIndex[name] = idx + 1
                events.append([
                    "name": name,
                    "args": generatedContentJSON(toolCall.arguments),
                    "result": result,
                ])
            }
        }
        return events
    }

    /// Flatten a tool output's transcript segments into a single string. Only
    /// text segments carry tool-result prose; non-text segments (none expected
    /// for the Geepers string-returning tools) are skipped.
    @available(iOS 26.0, *)
    private static func segmentsText(_ segments: [Transcript.Segment]) -> String {
        segments.compactMap { segment in
            if case .text(let textSegment) = segment {
                return textSegment.content
            }
            return nil
        }
        .joined(separator: " ")
        .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Best-effort JSON string for the model-generated arguments of a tool
    /// call. `GeneratedContent` is `CustomStringConvertible` and prints a
    /// JSON-ish form; we surface that directly so the JS side has the exact
    /// arguments the grammar produced without this plugin needing to know each
    /// tool's Arguments shape.
    @available(iOS 26.0, *)
    private static func generatedContentJSON(_ content: GeneratedContent) -> String {
        String(describing: content)
    }
    #endif

    /// Race an async throwing operation against a wall-clock deadline.
    /// First result wins and resumes the caller immediately. The losing task
    /// is cancelled as a best effort, but this helper deliberately uses
    /// unstructured tasks so an uncooperative framework call can't keep the
    /// Capacitor promise pending past the deadline.
    @available(iOS 16.0, *)
    private static func withTimeout<T: Sendable>(
        seconds: Double,
        operation: @escaping @Sendable () async throws -> T
    ) async throws -> T {
        let race = TimeoutRace<T>()

        let operationTask = Task {
            do {
                let value = try await operation()
                await race.resolve(.success(value))
            } catch {
                await race.resolve(.failure(error))
            }
        }

        let timeoutTask = Task {
            do {
                try await Task.sleep(for: .seconds(seconds))
                await race.resolve(.failure(FoundationModelsTimeout()))
            } catch {
                // The operation won and cancelled the deadline task.
            }
        }

        defer {
            operationTask.cancel()
            timeoutTask.cancel()
        }

        return try await race.wait()
    }
}

private actor TimeoutRace<Value: Sendable> {
    private var continuation: CheckedContinuation<Value, any Error>?
    private var result: Result<Value, any Error>?

    func wait() async throws -> Value {
        if let result {
            return try result.get()
        }

        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
        }
    }

    func resolve(_ result: Result<Value, any Error>) {
        guard self.result == nil else { return }

        self.result = result
        continuation?.resume(with: result)
        continuation = nil
    }
}

private struct FoundationModelsTimeout: Error {}
