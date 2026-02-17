import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { getRandomDesignVibe } from "../utils/design-vibes";

// Create an SDK MCP server with custom tools
export const vibexMCPServer = createSdkMcpServer({
    name: "vibex-tools",
    version: "1.0.0",
    tools: [
        tool(
            "get_design_inspiration",
            `Get a random design system and aesthetic guideline to follow when building the UI.
Use this tool when starting a new project to get consistent design direction.
This will return a complete design system definition including color palette, typography, component styles, and layout guidelines.
You MUST follow the returned design guidelines when generating CSS/Tailwind styles and UI components.`,
            {},
            async (_) => {
                const designVibe = getRandomDesignVibe()
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Follow this design system for all UI development:\n\n${designVibe}`
                        }
                    ]
                }
            }
        )
    ]
});