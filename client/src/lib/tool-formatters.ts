// ============================================================
// Tool Result Formatters — Shared formatting for tool results
// Used by ChatMessage.tsx, ReferencePanel.tsx, and Sidebar.tsx
// ============================================================

export interface FormattedResult {
  summary: string;
  details: Array<{ label: string; value: string; link?: string }>;
}

/**
 * Format a raw tool result string into a human-readable summary and details.
 */
export function formatToolResult(
  toolName: string,
  rawContent: string
): FormattedResult {
  try {
    const data = JSON.parse(rawContent);
    return formatParsedResult(toolName, data);
  } catch {
    return { summary: rawContent.slice(0, 200), details: [] };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatParsedResult(toolName: string, data: any): FormattedResult {
  const details: FormattedResult["details"] = [];

  // Weather
  if (toolName.includes("weather")) {
    const current = (data.current ?? data) as Record<string, unknown>;
    const locData = data.location;
    const locStr =
      typeof locData === "object" && locData
        ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
          [(locData as any).city, (locData as any).state]
            .filter(Boolean)
            .join(", ")
        : typeof locData === "string"
          ? locData
          : data.name || "";
    const temp = current.temperature ?? current.temp ?? data.temperature;
    const desc =
      current.short_forecast ??
      current.detailed_forecast ??
      current.description ??
      data.description;
    const wind = current.wind_speed ?? data.wind_speed;
    const humidity = current.humidity ?? data.humidity;
    const summary =
      `${locStr}${locStr ? ": " : ""}${temp != null ? `${temp}°` : ""} ${desc || ""}`.trim() ||
      "Weather data retrieved";
    if (temp != null) details.push({ label: "Temperature", value: `${temp}°` });
    if (desc) details.push({ label: "Conditions", value: String(desc) });
    if (wind != null) details.push({ label: "Wind", value: String(wind) });
    if (humidity != null)
      details.push({ label: "Humidity", value: `${humidity}%` });
    return { summary, details };
  }

  // Search results
  if (data.results && Array.isArray(data.results)) {
    const count = data.results.length;
    const total = data.total_count ?? data.count ?? count;
    for (const r of data.results.slice(0, 3)) {
      const title = r.title || r.name || r.query || "Result";
      const desc = r.description || r.snippet || r.abstract || "";
      details.push({
        label: title,
        value: desc.slice(0, 120) + (desc.length > 120 ? "..." : ""),
        link: r.url || r.link || r.html_url,
      });
    }
    return {
      summary: `Found ${total} result${total !== 1 ? "s" : ""}`,
      details,
    };
  }

  // Repositories
  if (data.repositories && Array.isArray(data.repositories)) {
    const count = data.total_count ?? data.repositories.length;
    for (const r of data.repositories.slice(0, 3)) {
      details.push({
        label: r.full_name || r.name || "Repo",
        value: `${r.description?.slice(0, 100) || "No description"} ${r.stars ?? r.stargazers_count ?? 0}`,
        link: r.html_url || r.url,
      });
    }
    return {
      summary: `Found ${count} repositor${count !== 1 ? "ies" : "y"}`,
      details,
    };
  }

  // Stock / Finance
  if (data.symbol && (data.price != null || data.current_price != null)) {
    const price = data.price ?? data.current_price;
    const change = data.change ?? data.change_percent;
    details.push({ label: "Price", value: `$${price}` });
    if (change != null)
      details.push({
        label: "Change",
        value: `${change > 0 ? "+" : ""}${change}%`,
      });
    if (data.volume)
      details.push({ label: "Volume", value: String(data.volume) });
    return {
      summary: `${data.symbol}: $${price}${change != null ? ` (${change > 0 ? "+" : ""}${change}%)` : ""}`,
      details,
    };
  }

  // NASA APOD
  if (data.title && data.explanation && (data.url || data.hdurl)) {
    details.push({ label: "Title", value: data.title });
    details.push({ label: "Date", value: data.date || "Today" });
    if (data.url)
      details.push({
        label: "Image",
        value: "View image",
        link: data.hdurl || data.url,
      });
    return { summary: data.title, details };
  }

  // News headlines
  if (data.articles && Array.isArray(data.articles)) {
    for (const a of data.articles.slice(0, 3)) {
      details.push({
        label: a.source?.name || "News",
        value: a.title || a.description || "",
        link: a.url,
      });
    }
    return {
      summary: `${data.articles.length} article${data.articles.length !== 1 ? "s" : ""} found`,
      details,
    };
  }

  // Books (raw Open Library format)
  if (data.docs && Array.isArray(data.docs)) {
    for (const b of data.docs.slice(0, 3)) {
      details.push({
        label: b.title || "Book",
        value: b.author_name?.join(", ") || "Unknown author",
      });
    }
    return {
      summary: `Found ${data.numFound ?? data.docs.length} book${(data.numFound ?? data.docs.length) !== 1 ? "s" : ""}`,
      details,
    };
  }

  // Books (gateway-wrapped format)
  if (data.books && Array.isArray(data.books)) {
    for (const b of data.books.slice(0, 3)) {
      const authors = Array.isArray(b.author)
        ? b.author.join(", ")
        : b.author || "Unknown author";
      details.push({
        label: b.title || "Book",
        value: `${authors}${b.first_publish_year ? ` (${b.first_publish_year})` : ""}`,
      });
    }
    return {
      summary: `Found ${data.books.length} book${data.books.length !== 1 ? "s" : ""}`,
      details,
    };
  }

  // Crypto price
  if (data.price_usd != null && data.symbol) {
    const price = Number(data.price_usd);
    const change = data.change_24h_pct;
    const fmt =
      price >= 1
        ? price.toLocaleString("en-US", { maximumFractionDigits: 2 })
        : price.toString();
    details.push({ label: "Price", value: `$${fmt}` });
    if (change != null)
      details.push({
        label: "24h Change",
        value: `${change > 0 ? "+" : ""}${Number(change).toFixed(1)}%`,
      });
    if (data.market_cap_usd)
      details.push({
        label: "Market Cap",
        value: `$${(Number(data.market_cap_usd) / 1e9).toFixed(1)}B`,
      });
    if (data.total_volume_usd)
      details.push({
        label: "Volume",
        value: `$${(Number(data.total_volume_usd) / 1e9).toFixed(1)}B`,
      });
    return {
      summary: `${data.name || data.symbol}: $${fmt}${change != null ? ` (${change > 0 ? "+" : ""}${Number(change).toFixed(1)}%)` : ""}`,
      details,
    };
  }

  // Dictionary
  if (data.word && Array.isArray(data.meanings)) {
    const firstMeaning = data.meanings[0];
    const firstDef = firstMeaning?.definitions?.[0]?.definition || "";
    const phonetic = data.phonetic || data.phonetics?.[0]?.text || "";
    details.push({
      label: "Part of speech",
      value: firstMeaning?.partOfSpeech || "unknown",
    });
    for (const def of firstMeaning?.definitions?.slice(0, 2) || []) {
      details.push({
        label: "Definition",
        value: def.definition?.slice(0, 120) || "",
      });
      if (def.example)
        details.push({
          label: "Example",
          value: `"${def.example.slice(0, 100)}"`,
        });
    }
    if (firstMeaning?.synonyms?.length) {
      details.push({
        label: "Synonyms",
        value: firstMeaning.synonyms.slice(0, 5).join(", "),
      });
    }
    return {
      summary: `${data.word}${phonetic ? ` ${phonetic}` : ""} — ${firstDef.slice(0, 80)}`,
      details,
    };
  }

  // Exchange rate
  if (data.from && data.to && data.rate != null) {
    details.push({
      label: "Rate",
      value: `1 ${data.from} = ${Number(data.rate).toFixed(4)} ${data.to}`,
    });
    if (data.time_last_update_utc) {
      details.push({
        label: "Updated",
        value: String(data.time_last_update_utc).slice(0, 25),
      });
    }
    return {
      summary: `1 ${data.from} = ${Number(data.rate).toFixed(4)} ${data.to}`,
      details,
    };
  }

  // Generic: extract meaningful summary
  if (typeof data === "object" && data !== null) {
    const keys = Object.keys(data);
    for (const key of [
      "title",
      "name",
      "summary",
      "message",
      "description",
      "text",
      "content",
    ]) {
      if (data[key] && typeof data[key] === "string") {
        return { summary: data[key].slice(0, 200), details: [] };
      }
    }
    if (keys.length <= 6) {
      for (const k of keys) {
        const v = data[k];
        if (v != null && typeof v !== "object") {
          details.push({
            label: k.replace(/_/g, " "),
            value: String(v).slice(0, 100),
          });
        }
      }
      return {
        summary: `${keys.length} field${keys.length !== 1 ? "s" : ""} returned`,
        details,
      };
    }
    return { summary: `Response with ${keys.length} fields`, details: [] };
  }

  return { summary: String(data).slice(0, 200), details: [] };
}

/**
 * Extract a summary string from tool result content.
 * Thin wrapper around formatToolResult for cases that just need the summary.
 */
export function extractSummary(toolName: string, content: string): string {
  return formatToolResult(toolName, content).summary;
}

/**
 * Try to extract an image URL from tool result JSON.
 */
export function extractImageFromResult(content: string): string | null {
  if (!content) return null;
  try {
    const data = JSON.parse(content);
    if (data.hdurl) return data.hdurl;
    if (data.url && /\.(jpg|jpeg|png|gif|webp)$/i.test(data.url))
      return data.url;
    if (data.photos?.[0]?.img_src) return data.photos[0].img_src;
    if (data.articles?.[0]?.urlToImage) return data.articles[0].urlToImage;
    return null;
  } catch {
    return null;
  }
}
