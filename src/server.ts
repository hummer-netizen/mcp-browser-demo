#!/usr/bin/env node
/**
 * MCP Browser Server — exposes Playwright browser automation as MCP tools.
 *
 * Tools:
 *   - browse_navigate: Navigate to a URL
 *   - browse_click: Click an element by CSS selector
 *   - browse_type: Type text into an element
 *   - browse_extract: Extract text/HTML from elements matching a selector
 *   - browse_screenshot: Take a screenshot (returned as base64 PNG)
 *   - browse_evaluate: Run arbitrary JS in the page context
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { chromium, Browser, Page } from "playwright";

let browser: Browser | null = null;
let page: Page | null = null;

async function ensurePage(): Promise<Page> {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });
  }
  if (!page || page.isClosed()) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    });
    page = await ctx.newPage();
  }
  return page;
}

const server = new McpServer({
  name: "mcp-browser-demo",
  version: "1.0.0",
});

// --- Tool: navigate ---
server.tool(
  "browse_navigate",
  "Navigate the browser to a URL and return the page title",
  { url: z.string().url().describe("The URL to navigate to") },
  async ({ url }) => {
    const p = await ensurePage();
    await p.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    const title = await p.title();
    return { content: [{ type: "text", text: `Navigated to: ${url}\nTitle: ${title}` }] };
  }
);

// --- Tool: click ---
server.tool(
  "browse_click",
  "Click an element on the page by CSS selector",
  { selector: z.string().describe("CSS selector of the element to click") },
  async ({ selector }) => {
    const p = await ensurePage();
    await p.click(selector, { timeout: 10_000 });
    await p.waitForLoadState("domcontentloaded");
    const title = await p.title();
    return { content: [{ type: "text", text: `Clicked: ${selector}\nCurrent title: ${title}` }] };
  }
);

// --- Tool: type ---
server.tool(
  "browse_type",
  "Type text into an input element",
  {
    selector: z.string().describe("CSS selector of the input"),
    text: z.string().describe("Text to type"),
    submit: z.boolean().optional().describe("Press Enter after typing (default false)"),
  },
  async ({ selector, text, submit }) => {
    const p = await ensurePage();
    await p.fill(selector, text);
    if (submit) await p.press(selector, "Enter");
    await p.waitForLoadState("domcontentloaded");
    return { content: [{ type: "text", text: `Typed "${text}" into ${selector}${submit ? " and submitted" : ""}` }] };
  }
);

// --- Tool: extract ---
server.tool(
  "browse_extract",
  "Extract text content from elements matching a CSS selector",
  {
    selector: z.string().describe("CSS selector to match elements"),
    limit: z.number().optional().describe("Max number of elements to extract (default 20)"),
    attribute: z.string().optional().describe("Extract an attribute value instead of text (e.g. 'href')"),
  },
  async ({ selector, limit, attribute }) => {
    const p = await ensurePage();
    const maxItems = limit ?? 20;
    const elements = await p.$$(selector);
    const results: string[] = [];
    for (let i = 0; i < Math.min(elements.length, maxItems); i++) {
      const el = elements[i];
      if (attribute) {
        const val = await el.getAttribute(attribute);
        results.push(val ?? "(null)");
      } else {
        const text = (await el.textContent())?.trim() ?? "";
        results.push(text);
      }
    }
    return {
      content: [
        {
          type: "text",
          text: `Found ${elements.length} elements (showing ${results.length}):\n\n${results.map((r, i) => `[${i + 1}] ${r}`).join("\n")}`,
        },
      ],
    };
  }
);

// --- Tool: screenshot ---
server.tool(
  "browse_screenshot",
  "Take a screenshot of the current page",
  { fullPage: z.boolean().optional().describe("Capture full page (default false)") },
  async ({ fullPage }) => {
    const p = await ensurePage();
    const buf = await p.screenshot({ fullPage: fullPage ?? false });
    return {
      content: [
        {
          type: "image",
          data: buf.toString("base64"),
          mimeType: "image/png",
        },
      ],
    };
  }
);

// --- Tool: evaluate ---
server.tool(
  "browse_evaluate",
  "Execute JavaScript in the browser page and return the result",
  { expression: z.string().describe("JavaScript expression to evaluate") },
  async ({ expression }) => {
    const p = await ensurePage();
    const result = await p.evaluate(expression);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// --- Start ---
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.on("SIGINT", async () => {
    if (browser) await browser.close();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error("Server error:", err);
  process.exit(1);
});
