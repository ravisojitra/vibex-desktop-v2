export const design_vibes = [
    `Here is the design system definition and the corresponding \`globals.css\` file tailored for Tailwind v4, based on the **The Resonance** studio website images you provided.
  
      ### Design System Definition
      
      * **Theme:** "Digital Biosphere" / Cyber-Industrial. A futuristic, high-tech aesthetic that blends organic digital elements with structured grids.
      * **Typography:** A strategic mix of a **Grotesque Sans-Serif** (e.g., *Inter*, *Switzer*) for the main immersive headlines to feel human and approachable, paired with a **Technical Monospace** (e.g., *JetBrains Mono*, *Space Mono*) for navigation, tags, and footer elements to provide a "code/system" undercurrent.
      * **Color Palette:**
      * **Backgrounds:** Deep, swampy Cyber-Black (\`#050A07\`) – not pure black, but a very dark, rich green-tinted charcoal.
      * **Primary Accent:** Bio-Luminescent Lime (\`#CCFF00\`) used for primary calls-to-action (buttons), text highlights, and logo elements.
      * **Grid/Borders:** Very low opacity dark teal/green lines used to create visible structure.
      
      
      * **Shapes:**
      * **Buttons:** Rectangular with small rounded corners (\`radius-sm\` or \`4px\`), evoking a software interface feel.
      * **Inputs:** Dark, recessed fields with subtle borders.
      
      
      * **Structure:** Heavily grid-reliant. Vertical column dividers are visible, creating a "blueprint" layout.
      
      ---
      
      ### \`globals.css\` (Tailwind v4)
      
      \`\`\`css
      @import "tailwindcss";
      @import "tw-animate-css";
      
      @custom-variant dark (&:where(.dark, .dark *));
      
      :root {
        /* The Resonance Dark Theme (Default) */
        --background: hsl(150 20% 3%); /* Deep Dark Green/Black */
        --foreground: hsl(0 0% 95%);
        --card: hsl(150 20% 5%);
        --card-foreground: hsl(0 0% 95%);
        --popover: hsl(150 20% 5%);
        --popover-foreground: hsl(0 0% 95%);
        --primary: hsl(75 100% 50%); /* Neon Bio-Lime */
        --primary-foreground: hsl(150 20% 3%); /* Dark text on neon buttons */
        --secondary: hsl(150 15% 10%); /* Slightly lighter dark for secondary elements */
        --secondary-foreground: hsl(0 0% 95%);
        --muted: hsl(150 15% 15%);
        --muted-foreground: hsl(150 10% 60%);
        --accent: hsl(150 15% 15%);
        --accent-foreground: hsl(75 100% 50%);
        --destructive: hsl(0 60% 50%);
        --destructive-foreground: hsl(0 0% 98%);
        --border: hsl(150 15% 15%); /* Subtle dark green grid lines */
        --input: hsl(150 20% 8%);
        --ring: hsl(75 100% 50%);
        --chart-1: hsl(75 100% 50%); /* Lime */
        --chart-2: hsl(160 60% 45%); /* Teal */
        --chart-3: hsl(0 0% 100%);   /* White */
        --chart-4: hsl(150 10% 60%);  /* Muted Green */
        --chart-5: hsl(300 50% 50%);
        --sidebar: hsl(150 20% 3%);
        --sidebar-foreground: hsl(0 0% 95%);
        --sidebar-primary: hsl(75 100% 50%);
        --sidebar-primary-foreground: hsl(150 20% 3%);
        --sidebar-accent: hsl(150 15% 10%);
        --sidebar-accent-foreground: hsl(0 0% 95%);
        --sidebar-border: hsl(150 15% 15%);
        --sidebar-ring: hsl(75 100% 50%);
        --font-sans: "Switzer", "Inter", sans-serif;
        --font-serif: "Switzer", "Inter", sans-serif; /* Unused, keeping consistent */
        --font-mono: "Space Mono", "JetBrains Mono", monospace;
        --radius: 0.25rem; /* 4px - Technical, tight corners */
        --shadow-x: 0px;
        --shadow-y: 1px;
        --shadow-blur: 0px;
        --shadow-spread: 0px;
        --shadow-opacity: 0;
        --shadow-color: hsl(0 0% 0%);
        --shadow-2xs: 0px 1px 0px 0px hsl(0 0% 0% / 0.05);
        --shadow-xs: 0px 1px 0px 0px hsl(0 0% 0% / 0.05);
        --shadow-sm: 0px 1px 2px 0px hsl(0 0% 0% / 0.5);
        --shadow: 0px 4px 6px -1px hsl(0 0% 0% / 0.5), 0px 2px 4px -1px hsl(0 0% 0% / 0.5);
        --shadow-md: 0px 6px 8px -1px hsl(0 0% 0% / 0.5);
        --shadow-lg: 0px 10px 15px -3px hsl(0 0% 0% / 0.5);
        --shadow-xl: 0px 20px 25px -5px hsl(0 0% 0% / 0.5);
        --shadow-2xl: 0px 25px 50px -12px hsl(0 0% 0% / 0.5);
        --tracking-normal: 0em;
        --spacing: 0.25rem;
      }
      
      .dark {
        /* The site is natively dark, but we keep this for consistency */
        --background: hsl(150 20% 3%);
        --foreground: hsl(0 0% 95%);
        --card: hsl(150 20% 5%);
        --card-foreground: hsl(0 0% 95%);
        --popover: hsl(150 20% 5%);
        --popover-foreground: hsl(0 0% 95%);
        --primary: hsl(75 100% 50%);
        --primary-foreground: hsl(150 20% 3%);
        --secondary: hsl(150 15% 10%);
        --secondary-foreground: hsl(0 0% 95%);
        --muted: hsl(150 15% 15%);
        --muted-foreground: hsl(150 10% 60%);
        --accent: hsl(150 15% 15%);
        --accent-foreground: hsl(75 100% 50%);
        --destructive: hsl(0 60% 50%);
        --destructive-foreground: hsl(0 0% 98%);
        --border: hsl(150 15% 15%);
        --input: hsl(150 20% 8%);
        --ring: hsl(75 100% 50%);
        --chart-1: hsl(75 100% 50%);
        --chart-2: hsl(160 60% 45%);
        --chart-3: hsl(0 0% 100%);
        --chart-4: hsl(150 10% 60%);
        --chart-5: hsl(300 50% 50%);
        --sidebar: hsl(150 20% 3%);
        --sidebar-foreground: hsl(0 0% 95%);
        --sidebar-primary: hsl(75 100% 50%);
        --sidebar-primary-foreground: hsl(150 20% 3%);
        --sidebar-accent: hsl(150 15% 10%);
        --sidebar-accent-foreground: hsl(0 0% 95%);
        --sidebar-border: hsl(150 15% 15%);
        --sidebar-ring: hsl(75 100% 50%);
        --font-sans: "Switzer", "Inter", sans-serif;
        --font-serif: "Switzer", "Inter", sans-serif;
        --font-mono: "Space Mono", "JetBrains Mono", monospace;
        --radius: 0.25rem;
        --shadow-x: 0px;
        --shadow-y: 1px;
        --shadow-blur: 0px;
        --shadow-spread: 0px;
        --shadow-opacity: 0;
        --shadow-color: hsl(0 0% 0%);
        --shadow-2xs: 0px 1px 0px 0px hsl(0 0% 0% / 0.05);
        --shadow-xs: 0px 1px 0px 0px hsl(0 0% 0% / 0.05);
        --shadow-sm: 0px 1px 2px 0px hsl(0 0% 0% / 0.5);
        --shadow: 0px 4px 6px -1px hsl(0 0% 0% / 0.5), 0px 2px 4px -1px hsl(0 0% 0% / 0.5);
        --shadow-md: 0px 6px 8px -1px hsl(0 0% 0% / 0.5);
        --shadow-lg: 0px 10px 15px -3px hsl(0 0% 0% / 0.5);
        --shadow-xl: 0px 20px 25px -5px hsl(0 0% 0% / 0.5);
        --shadow-2xl: 0px 25px 50px -12px hsl(0 0% 0% / 0.5);
      }
      
      @theme inline {
        --color-background: var(--background);
        --color-foreground: var(--foreground);
        --color-card: var(--card);
        --color-card-foreground: var(--card-foreground);
        --color-popover: var(--popover);
        --color-popover-foreground: var(--popover-foreground);
        --color-primary: var(--primary);
        --color-primary-foreground: var(--primary-foreground);
        --color-secondary: var(--secondary);
        --color-secondary-foreground: var(--secondary-foreground);
        --color-muted: var(--muted);
        --color-muted-foreground: var(--muted-foreground);
        --color-accent: var(--accent);
        --color-accent-foreground: var(--accent-foreground);
        --color-destructive: var(--destructive);
        --color-destructive-foreground: var(--destructive-foreground);
        --color-border: var(--border);
        --color-input: var(--input);
        --color-ring: var(--ring);
        --color-chart-1: var(--chart-1);
        --color-chart-2: var(--chart-2);
        --color-chart-3: var(--chart-3);
        --color-chart-4: var(--chart-4);
        --color-chart-5: var(--chart-5);
        --color-sidebar: var(--sidebar);
        --color-sidebar-foreground: var(--sidebar-foreground);
        --color-sidebar-primary: var(--sidebar-primary);
        --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
        --color-sidebar-accent: var(--sidebar-accent);
        --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
        --color-sidebar-border: var(--sidebar-border);
        --color-sidebar-ring: var(--sidebar-ring);
      
        --font-sans: var(--font-sans);
        --font-mono: var(--font-mono);
        --font-serif: var(--font-serif);
      
        --radius-sm: calc(var(--radius) - 4px);
        --radius-md: calc(var(--radius) - 2px);
        --radius-lg: var(--radius);
        --radius-xl: calc(var(--radius) + 4px);
      
        --shadow-2xs: var(--shadow-2xs);
        --shadow-xs: var(--shadow-xs);
        --shadow-sm: var(--shadow-sm);
        --shadow: var(--shadow);
        --shadow-md: var(--shadow-md);
        --shadow-lg: var(--shadow-lg);
        --shadow-xl: var(--shadow-xl);
        --shadow-2xl: var(--shadow-2xl);
      }
      
      \`\`\`
      
      ---
      
      ### Component Descriptions for Coding Agent
      
      **Layout:**
      The website is essentially a single immersive canvas with a deep dark green/black background (\`bg-background\`). It features a visible, full-height vertical grid system (using \`border-border\`) that spans the entire page, dividing content into regular columns to create a structured, "blueprint" feel underneath the organic 3D elements.
      
      **Header & Navigation:**
      The navigation bar is floating or sticky with a transparent or semi-transparent dark background. It uses a mix of fonts: the Logo is distinct, while the menu links ("SPRINTS", "WORK", "LEARN") use the **Monospace font** (\`font-mono\`) in uppercase, small text (\`text-xs\` or \`text-sm\`), giving it a technical console look.
      
      **Typography:**
      There is a clear distinction in type roles:
      
      * **Hero/Headlines:** Large, Sans-serif text (\`font-sans\`) with tight tracking. Key words (like "human", "AI era") are highlighted in the Neon Lime color (\`text-primary\`).
      * **Meta/Labels:** All secondary labels, footer headers (e.g., \`[ STUDIO ]\`, \`[ SUBSCRIBE ]\`), and navigation links use the **Monospace font**, often enclosed in brackets or styled as data points.
      
      **Buttons:**
      Primary action buttons (like "CONTACT" or "SUBSCRIBE") use the solid Neon Lime background (\`bg-primary\`) with black text (\`text-primary-foreground\`). They are rectangular with slightly softened corners (\`rounded-sm\`), appearing like high-contrast digital triggers.
      
      **Spacing & Footer:**
      The layout uses generous vertical spacing but rigid horizontal alignment due to the grid. The footer is massive, occupying a significant portion of the screen, and aligns its content (links, input forms) strictly to the vertical grid lines defined in the main layout, maintaining the "structured data" aesthetic.`
]

/**
 * Get a random design vibe from the collection.
 * Used when user hasn't provided specific design aesthetics.
 */
export function getRandomDesignVibe(): string {
    const randomIndex = Math.floor(Math.random() * design_vibes.length)
    return design_vibes[randomIndex]
}