# MCP Browser Demo

A working demonstration of **MCP-powered browser automation** using [Playwright](https://playwright.dev) and the [Model Context Protocol](https://modelcontextprotocol.io).

The demo searches Hacker News for recent articles about MCP, extracts structured data from the results, and visits the top result — all through MCP tool calls. No login required, no API keys needed.

## What This Demonstrates

- **Real browser automation** via MCP tools (navigate, click, type, extract, screenshot)
- **Multi-step interaction**: search → parse results → follow link → extract content
- **Structured data extraction** from live web pages
- **MCP server/client architecture**: the browser server exposes tools, the demo client orchestrates them

## Quick Start

### Prerequisites

- **Node.js** ≥ 18
- **npm** ≥ 9

### Setup (3 steps)

```bash
# 1. Clone the repo
git clone https://github.com/hummer-netizen/mcp-browser-demo.git
cd mcp-browser-demo

# 2. Install dependencies (includes Playwright + Chromium)
npm install && npx playwright install chromium

# 3. Build and run the demo
npm run demo:live
```

That's it. The demo runs headlessly and prints structured results to your terminal.

## Output

The demo produces:
- **Terminal output** with step-by-step progress and extracted data
- **`demo-output.json`** with structured search results:

```json
{
  "timestamp": "2026-03-30T08:00:00.000Z",
  "query": "MCP model context protocol",
  "source": "Hacker News (Algolia)",
  "resultCount": 10,
  "topResults": [
    {
      "rank": 1,
      "title": "Anthropic's Model Context Protocol ...",
      "url": "https://...",
      "score": "342",
      "age": "3 days ago"
    }
  ]
}
```

## MCP Server — Available Tools

The browser MCP server (`src/server.ts`) exposes these tools:

| Tool | Description |
|------|-------------|
| `browse_navigate` | Navigate to a URL, return page title |
| `browse_click` | Click an element by CSS selector |
| `browse_type` | Type text into an input (optional submit) |
| `browse_extract` | Extract text or attributes from matching elements |
| `browse_screenshot` | Take a screenshot (base64 PNG) |
| `browse_evaluate` | Run JavaScript in the page context |

### Use with Claude Code or any MCP client

Add the server to your MCP client config:

```json
{
  "mcpServers": {
    "browser": {
      "command": "node",
      "args": ["dist/server.js"],
      "cwd": "/path/to/mcp-browser-demo"
    }
  }
}
```

Then ask Claude to browse the web:

> "Navigate to news.ycombinator.com, find the top 5 stories, and extract their titles and URLs."

## Project Structure

```
├── src/
│   ├── server.ts    # MCP browser server (Playwright tools)
│   └── demo.ts      # Demo client script
├── dist/            # Compiled JS (after build)
├── demo-output.json # Generated results (after run)
├── package.json
├── tsconfig.json
└── README.md
```

## License

MIT
