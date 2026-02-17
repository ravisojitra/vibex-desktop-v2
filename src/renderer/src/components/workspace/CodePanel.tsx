// Code panel - file tree sidebar + Monaco editor in resizable panels

import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle
} from '@renderer/components/ui/resizable'
import { FileTree } from './FileTree'
import { CodeEditor } from './CodeEditor'
import type { FileNode } from './../../../../preload/index.d'

interface CodePanelProps {
  files: FileNode[]
  filesLoading: boolean
  selectedFile: string | null
  fileContent: string
  isLoadingFile: boolean
  onSelectFile: (path: string) => void
  onSaveFile: (content: string) => void
  onRefreshFiles: () => void
}

export function CodePanel({
  files,
  filesLoading,
  selectedFile,
  fileContent,
  isLoadingFile,
  onSelectFile,
  onSaveFile,
  onRefreshFiles
}: CodePanelProps): React.JSX.Element {
  return (
    <ResizablePanelGroup direction="horizontal" className="h-full">
      {/* File tree sidebar */}
      <ResizablePanel defaultSize={25} >
        <div className="h-full bg-card/30">
          <FileTree
            files={files}
            loading={filesLoading}
            selectedFile={selectedFile}
            onSelectFile={onSelectFile}
            onRefresh={onRefreshFiles}
          />
        </div>
      </ResizablePanel>

      <ResizableHandle withHandle />

      {/* Monaco editor */}
      <ResizablePanel defaultSize={75}>
        <CodeEditor
          filePath={selectedFile}
          content={fileContent}
          isLoading={isLoadingFile}
          onSave={onSaveFile}
        />
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
