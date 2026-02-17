import { useState, useCallback, useEffect, useRef } from 'react'
import { Loading03Icon, File01Icon, Image01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Editor, { Monaco, loader, OnMount, OnChange } from '@monaco-editor/react'
import type { editor } from 'monaco-editor'
import * as monaco from 'monaco-editor'

// Configure Monaco to use local bundled version (required for Electron CSP)
loader.config({ monaco })

interface CodeEditorProps {
  filePath: string | null
  content: string
  isLoading: boolean
  onSave: (content: string) => void
}

// File type categories
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'svg']
const UNSUPPORTED_EXTENSIONS = [
  'pdf',
  'ttf',
  'otf',
  'woff',
  'woff2',
  'eot',
  'mp3',
  'mp4',
  'wav',
  'avi',
  'mov',
  'zip',
  'tar',
  'gz',
  'rar',
  '7z',
  'exe',
  'dll',
  'so',
  'dylib'
]

const getFileExtension = (filename: string): string => {
  return filename.split('.').pop()?.toLowerCase() || ''
}

const isImageFile = (filename: string): boolean => {
  const ext = getFileExtension(filename)
  return IMAGE_EXTENSIONS.includes(ext)
}

const isUnsupportedFile = (filename: string): boolean => {
  const ext = getFileExtension(filename)
  return UNSUPPORTED_EXTENSIONS.includes(ext)
}

// Vercel Theme Definition
const vercelTheme: monaco.editor.IStandaloneThemeData = {
  base: 'vs-dark',
  inherit: false,
  rules: [
    // Default
    { token: '', foreground: 'eeeeee', background: '000000' },

    // Comments
    { token: 'comment', foreground: 'a0a0a0' },
    { token: 'comment.block', foreground: 'a0a0a0' },
    { token: 'comment.line', foreground: 'a0a0a0' },
    { token: 'comment.block.documentation', foreground: 'a0a0a0' },

    // Strings
    { token: 'string', foreground: '00cb50' },
    { token: 'string.quoted', foreground: '00cb50' },
    { token: 'string.template', foreground: '00cb50' },
    { token: 'string.regexp', foreground: '00cb50' },
    { token: 'string.interpolated', foreground: '00cb50' },

    // Numbers
    { token: 'number', foreground: 'ffffff' },
    { token: 'number.float', foreground: 'ffffff' },
    { token: 'number.hex', foreground: 'ffffff' },
    { token: 'constant.numeric', foreground: 'ffffff' },

    // Constants
    { token: 'constant', foreground: 'ffffff' },
    { token: 'constant.language', foreground: 'ffffff' },
    { token: 'constant.language.boolean', foreground: 'ffffff' },
    { token: 'constant.language.null', foreground: 'ffffff' },
    { token: 'constant.language.undefined', foreground: 'ffffff' },
    { token: 'constant.character', foreground: 'A6B5FF' },
    { token: 'constant.other', foreground: '47a8ff' },

    // Keywords
    { token: 'keyword', foreground: 'ff4d8d' },
    { token: 'keyword.control', foreground: 'ff4d8d' },
    { token: 'keyword.operator', foreground: 'ff4d8d' },
    { token: 'keyword.other', foreground: 'ff4d8d' },

    // Storage/Types
    { token: 'storage', foreground: 'ff4d8d' },
    { token: 'storage.type', foreground: 'ff4d8d' },
    { token: 'storage.modifier', foreground: 'ff4d8d' },

    // Types
    { token: 'type', foreground: 'C473FC' },
    { token: 'type.identifier', foreground: 'C473FC' },
    { token: 'support.type', foreground: '47a8ff' },
    { token: 'support.type.primitive', foreground: '47a8ff' },
    { token: 'entity.name.type', foreground: 'C473FC' },
    { token: 'entity.name.class', foreground: 'C473FC' },

    // Functions
    { token: 'entity.name.function', foreground: 'c473fc' },
    { token: 'support.function', foreground: 'c473fc' },
    { token: 'meta.function-call', foreground: 'c473fc' },

    // Variables
    { token: 'variable', foreground: 'eeeeee' },
    { token: 'variable.parameter', foreground: 'eeeeee' },
    { token: 'variable.other', foreground: 'eeeeee' },
    { token: 'variable.other.readwrite', foreground: 'eeeeee' },
    { token: 'variable.other.object', foreground: '47a8ff' },
    { token: 'variable.other.constant', foreground: '47a8ff' },
    { token: 'variable.language', foreground: 'A6B5FF' },
    { token: 'variable.language.this', foreground: 'A6B5FF' },

    // Tags (HTML/XML/JSX)
    { token: 'tag', foreground: '00cb50' },
    { token: 'tag.id', foreground: '00cb50' },
    { token: 'tag.class', foreground: '00cb50' },
    { token: 'metatag', foreground: '00cb50' },
    { token: 'metatag.html', foreground: '00cb50' },
    { token: 'metatag.xml', foreground: '00cb50' },

    // Tag attributes
    { token: 'attribute.name', foreground: 'c473fc' },
    { token: 'attribute.value', foreground: '00cb50' },

    // JSX/TSX Component
    { token: 'type.identifier.jsx', foreground: '47a8ff' },
    { token: 'type.identifier.tsx', foreground: '47a8ff' },

    // Punctuation
    { token: 'delimiter', foreground: 'eeeeee' },
    { token: 'delimiter.bracket', foreground: 'eeeeee' },
    { token: 'delimiter.parenthesis', foreground: 'eeeeee' },
    { token: 'delimiter.square', foreground: 'eeeeee' },
    { token: 'delimiter.curly', foreground: 'eeeeee' },
    { token: 'delimiter.angle', foreground: 'eeeeee' },

    // Operators
    { token: 'operator', foreground: 'ff4d8d' },

    // Invalid
    { token: 'invalid', foreground: 'ff0000' },

    // Markdown
    { token: 'markup.heading', foreground: 'c473fc', fontStyle: 'bold' },
    { token: 'markup.bold', foreground: 'ff4d8d', fontStyle: 'bold' },
    { token: 'markup.italic', fontStyle: 'italic' },
    { token: 'markup.underline.link', foreground: '00cb50' },
    { token: 'markup.raw', foreground: '00cb50' },
    { token: 'markup.quote', foreground: 'a0a0a0', fontStyle: 'italic' },

    // JSON
    { token: 'string.key.json', foreground: 'ff4d8d' },
    { token: 'string.value.json', foreground: '00cb50' },
    { token: 'number.json', foreground: '47a8ff' },

    // CSS
    { token: 'attribute.name.css', foreground: '47a8ff' },
    { token: 'attribute.value.css', foreground: '47a8ff' },
    { token: 'tag.css', foreground: 'c473fc' },
    { token: 'tag.id.css', foreground: 'c473fc' },
    { token: 'tag.class.css', foreground: 'c473fc' },

    // YAML
    { token: 'tag.yaml', foreground: '47a8ff' },
    { token: 'type.yaml', foreground: 'ff4d8d' }
  ],
  colors: {
    'editor.background': '#0a0a0a',
    'editor.foreground': '#eeeeee',
    'editorCursor.foreground': '#eeeeee',
    'editor.selectionBackground': '#1f3e70',
    'editor.selectionHighlightBackground': '#1f3e7050',
    'editor.lineHighlightBackground': '#141414',
    'editor.lineHighlightBorder': '#141414',
    'editorLineNumber.foreground': '#525252',
    'editorLineNumber.activeForeground': '#a0a0a0',
    'editorGutter.background': '#0a0a0a',
    'editorIndentGuide.background': '#262626',
    'editorIndentGuide.activeBackground': '#404040',
    'editorWhitespace.foreground': '#262626',
    'editorBracketMatch.background': '#1f3e70',
    'editorBracketMatch.border': '#47a8ff',
    'scrollbar.shadow': '#000000',
    'scrollbarSlider.background': '#26262680',
    'scrollbarSlider.hoverBackground': '#40404080',
    'scrollbarSlider.activeBackground': '#52525280',
    'editorWidget.background': '#141414',
    'editorWidget.border': '#262626',
    'editorSuggestWidget.background': '#141414',
    'editorSuggestWidget.border': '#262626',
    'editorSuggestWidget.foreground': '#eeeeee',
    'editorSuggestWidget.selectedBackground': '#1f3e70',
    'editorSuggestWidget.highlightForeground': '#47a8ff',
    'editorHoverWidget.background': '#141414',
    'editorHoverWidget.border': '#262626',
    'list.hoverBackground': '#1a1a1a',
    'list.activeSelectionBackground': '#1f3e70',
    'list.focusBackground': '#1f3e70',
    'focusBorder': '#47a8ff',
    'input.background': '#141414',
    'input.border': '#262626',
    'input.foreground': '#eeeeee',
    'inputOption.activeBorder': '#47a8ff'
  }
}

// Common editor options
const commonEditorOptions: monaco.editor.IStandaloneEditorConstructionOptions = {
  fontFamily: 'Geist Mono, JetBrains Mono, Menlo, Monaco, monospace',
  fontSize: 12,
  lineHeight: 18,
  fontLigatures: true,
  minimap: { enabled: false },
  scrollbar: {
    vertical: 'visible',
    horizontal: 'visible',
    verticalScrollbarSize: 10,
    horizontalScrollbarSize: 10
  },
  padding: { top: 16, bottom: 16 },
  lineNumbers: 'on',
  glyphMargin: false,
  folding: true,
  lineDecorationsWidth: 8,
  renderLineHighlight: 'line',
  wordWrap: 'on',
  suggest: {
    showKeywords: true,
    showSnippets: true,
    showClasses: true,
    showFunctions: true,
    showConstants: true,
    showProperties: true,
    showWords: true
  },
  quickSuggestions: {
    other: true,
    comments: true,
    strings: true
  },
  acceptSuggestionOnCommitCharacter: true,
  acceptSuggestionOnEnter: 'on',
  inlayHints: {
    enabled: 'on'
  },
  formatOnType: true,
  formatOnPaste: true,
  autoClosingBrackets: 'always',
  autoClosingQuotes: 'always',
  autoIndent: 'full',
  autoSurround: 'languageDefined',
  bracketPairColorization: {
    enabled: true
  },
  guides: {
    bracketPairs: true,
    indentation: true
  },
  renderWhitespace: 'selection',
  renderControlCharacters: false,
  automaticLayout: true,
  largeFileOptimizations: true,
  linkedEditing: true,
  scrollBeyondLastLine: false,
  smoothScrolling: true,
  cursorBlinking: 'smooth',
  cursorSmoothCaretAnimation: 'on',
  tabSize: 2,
  insertSpaces: true
}

// Configure Monaco before mount
function beforeMount(monacoInstance: Monaco): void {
  // Register Vercel theme
  monacoInstance.editor.defineTheme('vercel', vercelTheme)

  // Enable eager model sync for better IntelliSense
  monacoInstance.languages.typescript.javascriptDefaults.setEagerModelSync(true)

  // Set TypeScript configuration
  monacoInstance.languages.typescript.typescriptDefaults.setCompilerOptions({
    target: monacoInstance.languages.typescript.ScriptTarget.ESNext,
    allowNonTsExtensions: true,
    moduleResolution: monacoInstance.languages.typescript.ModuleResolutionKind.NodeJs,
    module: monacoInstance.languages.typescript.ModuleKind.ESNext,
    noEmit: true,
    esModuleInterop: true,
    jsx: monacoInstance.languages.typescript.JsxEmit.ReactJSX,
    jsxFactory: 'React.createElement',
    reactNamespace: 'React',
    allowJs: true,
    typeRoots: ['node_modules/@types'],
    strict: true,
    skipLibCheck: true,
    forceConsistentCasingInFileNames: true,
    resolveJsonModule: true,
    isolatedModules: true,
    allowSyntheticDefaultImports: true,
    jsxImportSource: 'react',
    types: ['react', 'node'],
    jsxFragmentFactory: 'React.Fragment'
  })

  monacoInstance.languages.typescript.javascriptDefaults.setCompilerOptions({
    allowNonTsExtensions: true,
    allowJs: true,
    checkJs: true
  })

  // Add React type definitions
  monacoInstance.languages.typescript.typescriptDefaults.addExtraLib(
    `
    declare module "react" {
        export = React;
        export as namespace React;
        namespace React {
            type ReactNode = string | number | boolean | null | undefined | React.ReactElement | React.ReactFragment | React.ReactPortal;
            interface ReactElement<P = any, T extends string | JSXElementConstructor<any> = string | JSXElementConstructor<any>> {
                type: T;
                props: P;
                key: Key | null;
            }
            type ComponentType<P = {}> = ComponentClass<P> | FunctionComponent<P>;
            interface FunctionComponent<P = {}> {
                (props: P, context?: any): ReactElement<any, any> | null;
                displayName?: string;
            }
            type JSXElementConstructor<P> = ((props: P) => ReactElement | null) | (new (props: P) => Component<P, any>);
            type Key = string | number;
        }
    }
    `,
    'react-types.d.ts'
  )

  // Add common module declarations
  monacoInstance.languages.typescript.typescriptDefaults.addExtraLib(
    `
    declare module "*.css" {
        const content: { [className: string]: string };
        export default content;
    }
    declare module "*.svg" {
        const content: React.FC<React.SVGProps<SVGSVGElement>>;
        export default content;
    }
    declare module "*.png" {
        const content: string;
        export default content;
    }
    declare module "*.jpg" {
        const content: string;
        export default content;
    }
    `,
    'global.d.ts'
  )

  // Configure diagnostics
  monacoInstance.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: true,
    noSuggestionDiagnostics: false,
    diagnosticCodesToIgnore: [8006, 8010]
  })

  monacoInstance.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false
  })
}

export function CodeEditor({ filePath, content, isLoading, onSave }: CodeEditorProps) {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)
  const [hasChanges, setHasChanges] = useState(false)
  const [currentContent, setCurrentContent] = useState(content)
  const [imageLoadError, setImageLoadError] = useState(false)

  // Reset when file changes
  useEffect(() => {
    setCurrentContent(content)
    setHasChanges(false)
    setImageLoadError(false)
  }, [content, filePath])

  const handleEditorMount: OnMount = useCallback(
    (editorInstance, monacoInstance) => {
      editorRef.current = editorInstance

      // Add save shortcut
      editorInstance.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS, () => {
        const value = editorInstance.getValue()
        onSave(value)
        setHasChanges(false)
      })
    },
    [onSave]
  )

  const handleChange: OnChange = useCallback(
    (value) => {
      setCurrentContent(value || '')
      setHasChanges(value !== content)
    },
    [content]
  )

  const handleSave = useCallback(() => {
    onSave(currentContent)
    setHasChanges(false)
  }, [currentContent, onSave])

  // No file selected
  if (!filePath) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center text-muted-foreground bg-[#0a0a0a]">
        <HugeiconsIcon icon={File01Icon} className="size-12 text-muted-foreground/30 mb-3" />
        <p className="text-sm">Select a file to edit</p>
        <p className="text-xs mt-1 text-muted-foreground/60">Click on a file in the sidebar</p>
      </div>
    )
  }

  // Loading
  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0a0a0a]">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
          <span>Loading file...</span>
        </div>
      </div>
    )
  }

  const fileName = filePath.split('/').pop() || filePath
  const fileExtension = getFileExtension(fileName)

  // Handle image files
  if (isImageFile(fileName)) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#0a0a0a]">
        {/* Editor header */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/30 bg-[#0a0a0a] px-3">
          <span className="text-xs text-foreground/80">{fileName}</span>
        </div>

        {/* Image preview */}
        <div className="flex-1 flex items-center justify-center p-8">
          {!imageLoadError && content ? (
            <img
              src={
                fileExtension === 'svg'
                  ? `data:image/svg+xml,${encodeURIComponent(content)}`
                  : `data:image/${fileExtension === 'ico' ? 'x-icon' : fileExtension};base64,${content}`
              }
              alt={fileName}
              className={
                fileExtension === 'svg'
                  ? 'max-w-[400px] max-h-[400px] object-contain'
                  : 'max-w-full max-h-full object-contain'
              }
              onError={() => setImageLoadError(true)}
            />
          ) : (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-[#141414] flex items-center justify-center">
                <HugeiconsIcon icon={Image01Icon} className="size-8 text-muted-foreground/50" />
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-foreground/80">{fileName}</h3>
                <p className="text-xs text-muted-foreground">Preview not available for this image</p>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Handle unsupported files
  if (isUnsupportedFile(fileName)) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#0a0a0a]">
        {/* Editor header */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/30 bg-[#0a0a0a] px-3">
          <span className="text-xs text-foreground/80">{fileName}</span>
        </div>

        {/* Unsupported file message */}
        <div className="flex-1 flex flex-col items-center justify-center p-8">
          <div className="flex flex-col items-center gap-4 text-center max-w-md">
            <div className="w-16 h-16 rounded-full bg-[#141414] flex items-center justify-center">
              <HugeiconsIcon icon={File01Icon} className="size-8 text-muted-foreground/50" />
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-foreground/80">{fileName}</h3>
              <p className="text-xs text-muted-foreground">
                This file type ({fileExtension.toUpperCase()}) cannot be displayed in the editor.
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0a0a0a]">
      {/* Editor header */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/30 bg-[#0a0a0a] px-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-foreground/80">{fileName}</span>
          {hasChanges && <span className="size-1.5 rounded-full bg-amber-500" title="Unsaved changes" />}
        </div>
        {hasChanges && (
          <button
            type="button"
            onClick={handleSave}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Save
          </button>
        )}
      </div>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <Editor
          key={filePath}
          height="100%"
          language={getLanguageFromPath(filePath)}
          value={currentContent}
          theme="vercel"
          onChange={handleChange}
          onMount={handleEditorMount}
          beforeMount={beforeMount}
          options={commonEditorOptions}
          loading={
            <div className="flex h-full items-center justify-center bg-[#0a0a0a]">
              <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin text-muted-foreground" />
            </div>
          }
        />
      </div>
    </div>
  )
}

function getLanguageFromPath(path: string): string {
  // Get just the filename from the path
  const filename = path.split('/').pop() || path

  // Check for exact filename matches first (for dotfiles and special files)
  const filenameMap: Record<string, string> = {
    '.gitignore': 'ignore',
    '.dockerignore': 'ignore',
    '.prettierignore': 'ignore',
    '.eslintignore': 'ignore',
    '.npmignore': 'ignore',
    'Dockerfile': 'dockerfile',
    'Makefile': 'makefile',
    '.prettierrc': 'json',
    '.eslintrc': 'json',
    'tsconfig.json': 'json',
    'package.json': 'json'
  }

  if (filenameMap[filename]) {
    return filenameMap[filename]
  }

  // Check for .env files (handles .env, .env.local, .env.development, etc.)
  if (filename.startsWith('.env')) {
    return 'dotenv'
  }

  // Get extension for regular files
  const ext = filename.split('.').pop()?.toLowerCase() || ''

  const languageMap: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    json: 'json',
    jsonc: 'json',
    html: 'html',
    htm: 'html',
    css: 'css',
    scss: 'scss',
    less: 'less',
    md: 'markdown',
    mdx: 'markdown',
    yaml: 'yaml',
    yml: 'yaml',
    xml: 'xml',
    sql: 'sql',
    sh: 'shell',
    bash: 'shell',
    zsh: 'shell',
    py: 'python',
    rb: 'ruby',
    go: 'go',
    rs: 'rust',
    java: 'java',
    kt: 'kotlin',
    swift: 'swift',
    c: 'c',
    cpp: 'cpp',
    h: 'c',
    hpp: 'cpp',
    php: 'php',
    vue: 'vue',
    svelte: 'svelte',
    graphql: 'graphql',
    gql: 'graphql',
    prisma: 'prisma',
    toml: 'toml',
    ini: 'ini',
    conf: 'ini',
    env: 'dotenv'
  }

  return languageMap[ext] || 'plaintext'
}
