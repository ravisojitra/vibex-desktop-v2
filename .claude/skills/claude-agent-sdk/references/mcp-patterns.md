# MCP Server Patterns

Common patterns for configuring and using MCP (Model Context Protocol) servers.

## Transport Types

### stdio (Local Process)

Most common for locally-installed MCP servers:

```typescript
mcpServers: {
  "github": {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    env: {
      GITHUB_TOKEN: process.env.GITHUB_TOKEN
    }
  }
}
```

### HTTP (Remote API)

For cloud-hosted MCP servers:

```typescript
mcpServers: {
  "api": {
    type: "http",
    url: "https://api.example.com/mcp",
    headers: {
      Authorization: `Bearer ${process.env.API_TOKEN}`
    }
  }
}
```

### SSE (Server-Sent Events)

For streaming connections:

```typescript
mcpServers: {
  "realtime": {
    type: "sse",
    url: "https://stream.example.com/mcp/sse",
    headers: {
      Authorization: `Bearer ${token}`
    }
  }
}
```

### SDK (In-Process)

For custom tools defined in your code:

```typescript
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";

const server = createSdkMcpServer({
  name: "my-tools",
  version: "1.0.0",
  tools: [/* ... */]
});

mcpServers: {
  "my-tools": server
}
```

## Common MCP Servers

### GitHub

```typescript
mcpServers: {
  "github": {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    env: { GITHUB_TOKEN: process.env.GITHUB_TOKEN }
  }
},
allowedTools: [
  "mcp__github__list_issues",
  "mcp__github__create_issue",
  "mcp__github__search_issues",
  "mcp__github__list_prs",
  "mcp__github__create_pr"
]
```

### Postgres Database

```typescript
mcpServers: {
  "postgres": {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", process.env.DATABASE_URL]
  }
},
allowedTools: ["mcp__postgres__query"]  // Read-only
```

### Filesystem

```typescript
mcpServers: {
  "filesystem": {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/directory"]
  }
},
allowedTools: ["mcp__filesystem__*"]
```

### Slack

```typescript
mcpServers: {
  "slack": {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-slack"],
    env: { SLACK_TOKEN: process.env.SLACK_TOKEN }
  }
},
allowedTools: [
  "mcp__slack__send_message",
  "mcp__slack__read_channel",
  "mcp__slack__list_channels"
]
```

### Puppeteer (Browser Automation)

```typescript
mcpServers: {
  "puppeteer": {
    command: "npx",
    args: ["-y", "@anthropic-ai/mcp-server-puppeteer"]
  }
},
allowedTools: ["mcp__puppeteer__*"]
```

### Memory (Persistent Storage)

```typescript
mcpServers: {
  "memory": {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"]
  }
},
allowedTools: ["mcp__memory__*"]
```

## Tool Permissions

### Wildcard Patterns

```typescript
// All tools from a server
allowedTools: ["mcp__github__*"]

// All MCP tools (any server)
allowedTools: ["mcp__*"]

// Specific tools only
allowedTools: [
  "mcp__github__list_issues",
  "mcp__github__search_issues"
]
```

### Permission Mode Alternative

Instead of listing tools, change permission mode:

```typescript
options: {
  mcpServers: { ... },
  permissionMode: "acceptEdits"  // Auto-approve tool usage
}
```

## Custom Tool Patterns

### Basic Custom Tool

```typescript
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const myTool = tool(
  "my_tool",                           // Tool name
  "Description of what it does",       // Description
  { arg1: z.string(), arg2: z.number() },  // Zod schema for args
  async (args) => ({                   // Handler function
    content: [{ type: "text", text: "Result" }]
  })
);

const server = createSdkMcpServer({
  name: "my-tools",
  version: "1.0.0",
  tools: [myTool]
});
```

### API Integration Tool

```typescript
const apiTool = tool(
  "fetch_user",
  "Fetch user information from the API",
  {
    userId: z.string().describe("The user ID to fetch")
  },
  async (args) => {
    const response = await fetch(`https://api.example.com/users/${args.userId}`, {
      headers: { Authorization: `Bearer ${process.env.API_KEY}` }
    });

    if (!response.ok) {
      return {
        content: [{ type: "text", text: `Error: ${response.status}` }],
        isError: true
      };
    }

    const user = await response.json();
    return {
      content: [{ type: "text", text: JSON.stringify(user, null, 2) }]
    };
  }
);
```

### Database Query Tool

```typescript
const dbTool = tool(
  "query_users",
  "Query users from the database",
  {
    filter: z.object({
      status: z.enum(["active", "inactive"]).optional(),
      role: z.string().optional()
    }).describe("Filter criteria")
  },
  async (args) => {
    const users = await db.users.findMany({
      where: args.filter
    });

    return {
      content: [{
        type: "text",
        text: `Found ${users.length} users:\n${JSON.stringify(users, null, 2)}`
      }]
    };
  }
);
```

### File Processing Tool

```typescript
const processTool = tool(
  "process_file",
  "Process and transform a file",
  {
    inputPath: z.string().describe("Path to input file"),
    format: z.enum(["json", "csv", "xml"]).describe("Output format")
  },
  async (args) => {
    const content = await fs.readFile(args.inputPath, 'utf-8');
    const data = JSON.parse(content);

    let output: string;
    switch (args.format) {
      case 'csv':
        output = convertToCSV(data);
        break;
      case 'xml':
        output = convertToXML(data);
        break;
      default:
        output = JSON.stringify(data, null, 2);
    }

    return {
      content: [{ type: "text", text: output }]
    };
  }
);
```

## Error Handling

### Check Connection Status

```typescript
for await (const message of query({ prompt: "...", options })) {
  if (message.type === "system" && message.subtype === "init") {
    const failedServers = message.mcp_servers.filter(
      s => s.status !== "connected"
    );

    if (failedServers.length > 0) {
      console.error("MCP servers failed to connect:", failedServers);
    }
  }
}
```

### Tool Error Handling

```typescript
const safeTool = tool(
  "safe_operation",
  "Performs an operation with error handling",
  { input: z.string() },
  async (args) => {
    try {
      const result = await riskyOperation(args.input);
      return {
        content: [{ type: "text", text: result }]
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Operation failed: ${error.message}`
        }],
        isError: true
      };
    }
  }
);
```

## MCP Tool Search

When you have many MCP tools, enable tool search to load them on-demand:

```typescript
options: {
  mcpServers: { ... },
  env: {
    ENABLE_TOOL_SEARCH: "auto"     // Default: activates at 10% context
    // ENABLE_TOOL_SEARCH: "auto:5"  // Custom threshold: 5%
    // ENABLE_TOOL_SEARCH: "true"    // Always enabled
    // ENABLE_TOOL_SEARCH: "false"   // Disabled
  }
}
```

## Config File Alternative

Instead of configuring in code, use `.mcp.json`:

```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_TOKEN": "${GITHUB_TOKEN}"
      }
    },
    "postgres": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-postgres", "${DATABASE_URL}"]
    }
  }
}
```

Variables like `${GITHUB_TOKEN}` expand from environment at runtime.

## Complete Example

```typescript
import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

// Custom tool
const searchDocs = tool(
  "search_docs",
  "Search internal documentation",
  { query: z.string(), limit: z.number().default(10) },
  async (args) => {
    const results = await vectorDB.search(args.query, args.limit);
    return {
      content: [{ type: "text", text: JSON.stringify(results) }]
    };
  }
);

const customServer = createSdkMcpServer({
  name: "internal-tools",
  version: "1.0.0",
  tools: [searchDocs]
});

// Multi-server setup
async function* messages() {
  yield {
    type: "user" as const,
    message: {
      role: "user" as const,
      content: "Find issues about auth bugs, check our internal docs, and create a PR"
    }
  };
}

for await (const message of query({
  prompt: messages(),
  options: {
    mcpServers: {
      // External MCP server
      "github": {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-github"],
        env: { GITHUB_TOKEN: process.env.GITHUB_TOKEN }
      },
      // Custom in-process server
      "internal-tools": customServer
    },
    allowedTools: [
      "mcp__github__*",
      "mcp__internal-tools__*",
      "Read", "Edit", "Bash"
    ]
  }
})) {
  if ("result" in message) {
    console.log(message.result);
  }
}
```
