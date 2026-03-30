#!/usr/bin/env node
/**
 * MCP Browser Demo — standalone script that drives the MCP browser server
 * to perform a multi-step Hacker News automation:
 *
 *   1. Navigate to Hacker News
 *   2. Search for "MCP" (Model Context Protocol)
 *   3. Extract top search results with titles, URLs, and scores
 *   4. Visit the top result and extract its content
 *   5. Output structured JSON summary
 *
 * This demonstrates the value of MCP-powered browser automation:
 * real navigation, interaction, and data extraction on a live site.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

interface SearchResult {
  rank: number;
  title: string;
  url: string;
  score: string;
  age: string;
}

async function callTool(client: Client, name: string, args: Record<string, unknown>): Promise<string> {
  const result = await client.callTool({ name, arguments: args });
  const textContent = (result.content as Array<{ type: string; text?: string }>).find(
    (c) => c.type === "text"
  );
  return textContent?.text ?? "";
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║   MCP Browser Demo — Hacker News Search & Extract      ║");
  console.log("║   Powered by Playwright + Model Context Protocol       ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log();

  // Start MCP server as subprocess
  const transport = new StdioClientTransport({
    command: "node",
    args: [join(__dirname, "server.js")],
  });

  const client = new Client({ name: "demo-client", version: "1.0.0" });
  await client.connect(transport);

  console.log("✓ Connected to MCP browser server\n");

  // List available tools
  const { tools } = await client.listTools();
  console.log(`Available tools: ${tools.map((t) => t.name).join(", ")}\n`);

  try {
    // Step 1: Navigate to Hacker News
    console.log("━━━ Step 1: Navigate to Hacker News ━━━");
    const nav = await callTool(client, "browse_navigate", {
      url: "https://news.ycombinator.com",
    });
    console.log(nav);
    console.log();

    // Step 2: Search for MCP using Algolia HN search (more reliable than site search)
    console.log("━━━ Step 2: Search for 'MCP' via HN Search ━━━");
    await callTool(client, "browse_navigate", {
      url: "https://hn.algolia.com/?q=MCP+model+context+protocol&dateRange=pastMonth&type=story",
    });
    console.log("Navigated to HN Algolia search for 'MCP model context protocol'\n");

    // Step 3: Extract search results
    console.log("━━━ Step 3: Extract search results ━━━");

    // Extract titles (first link in each .Story_title is the HN item title)
    const titlesRaw = await callTool(client, "browse_extract", {
      selector: ".Story_title > a:first-child",
      limit: 10,
    });
    console.log("Titles:\n" + titlesRaw);
    console.log();

    // Extract external URLs (the .Story_link is the external URL)
    const urlsRaw = await callTool(client, "browse_extract", {
      selector: ".Story_title a.Story_link",
      limit: 10,
      attribute: "href",
    });

    // Extract metadata (points, age)
    const metaRaw = await callTool(client, "browse_extract", {
      selector: ".Story_meta",
      limit: 10,
    });

    // Parse into structured data
    const titles = parseBracketedList(titlesRaw);
    const urls = parseBracketedList(urlsRaw);
    const metas = parseBracketedList(metaRaw);

    const results: SearchResult[] = titles.map((title, i) => ({
      rank: i + 1,
      title,
      url: urls[i] ?? "",
      score: extractScore(metas[i] ?? ""),
      age: extractAge(metas[i] ?? ""),
    }));

    console.log("\n━━━ Step 4: Structured Results ━━━\n");
    console.log(JSON.stringify(results.slice(0, 5), null, 2));

    // Step 5: Visit top result and extract content
    if (results.length > 0 && results[0].url) {
      console.log(`\n━━━ Step 5: Deep-dive into top result ━━━`);
      console.log(`Visiting: ${results[0].title}`);
      console.log(`URL: ${results[0].url}\n`);

      try {
        await callTool(client, "browse_navigate", { url: results[0].url });

        // Try common content selectors (GitHub README, article body, main content)
        const selectors = [
          "article.markdown-body",     // GitHub README
          "article",                    // Generic article
          "main p",                     // Main content paragraphs
          "#content p",                 // Content div paragraphs
        ];

        let extracted = false;
        for (const sel of selectors) {
          const text = await callTool(client, "browse_extract", { selector: sel, limit: 3 });
          if (!text.includes("Found 0 elements")) {
            const preview = text.slice(0, 2000);
            console.log(`Content (via "${sel}"):`);
            console.log(preview);
            if (text.length > 2000) console.log("\n... (truncated)");
            extracted = true;
            break;
          }
        }
        if (!extracted) {
          // Fallback: page title + evaluate for meta description
          const titleResult = await callTool(client, "browse_evaluate", {
            expression: "document.title",
          });
          console.log(`Page title: ${titleResult}`);
        }
      } catch {
        console.log("(Could not load external URL — may require auth or have bot protection)");
      }
    }

    // Summary
    console.log("\n╔══════════════════════════════════════════════════════════╗");
    console.log("║   Demo Complete                                         ║");
    console.log("╠══════════════════════════════════════════════════════════╣");
    console.log(`║   Total results found: ${results.length.toString().padEnd(33)}║`);
    console.log(`║   Search query: MCP model context protocol              ║`);
    console.log(`║   Source: Hacker News (via Algolia)                     ║`);
    console.log("╚══════════════════════════════════════════════════════════╝");

    // Write output JSON
    const output = {
      timestamp: new Date().toISOString(),
      query: "MCP model context protocol",
      source: "Hacker News (Algolia)",
      resultCount: results.length,
      topResults: results.slice(0, 5),
    };

    const fs = await import("fs");
    fs.writeFileSync(join(__dirname, "..", "demo-output.json"), JSON.stringify(output, null, 2));
    console.log("\n✓ Results saved to demo-output.json");
  } finally {
    await client.close();
  }
}

function parseBracketedList(raw: string): string[] {
  const lines = raw.split("\n");
  const items: string[] = [];
  for (const line of lines) {
    const match = line.match(/^\[\d+\]\s*(.+)$/);
    if (match) items.push(match[1].trim());
  }
  return items;
}

function extractScore(meta: string): string {
  const match = meta.match(/(\d+)\s*points?/i);
  return match ? match[1] : "N/A";
}

function extractAge(meta: string): string {
  const match = meta.match(/(\d+\s*(?:hours?|days?|minutes?|months?|years?)\s*ago)/i);
  return match ? match[1] : "N/A";
}

main().catch((err) => {
  console.error("Demo error:", err);
  process.exit(1);
});
