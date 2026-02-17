/**
 * Development server management
 */

import { spawn, type ChildProcess } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'
import { BrowserWindow } from 'electron'
import { networkInterfaces } from 'os'

// ============================================================================
// Types
// ============================================================================

export type Framework = 'nextjs' | 'expo'

export interface DevServerStatus {
  running: boolean
  url: string | null
  port: number | null
  directory: string | null
  framework?: Framework
  expoQrUrl?: string | null
}

export interface DevServerEvent {
  type: 'start' | 'ready' | 'output' | 'error' | 'exit'
  data: unknown
}

// ============================================================================
// Dev Server Manager
// ============================================================================

class DevServerManager {
  private process: ChildProcess | null = null
  private status: DevServerStatus = {
    running: false,
    url: null,
    port: null,
    directory: null,
    framework: undefined,
    expoQrUrl: null
  }
  private outputBuffer: string[] = []
  private readonly maxOutputLines = 500
  private detectedFramework: Framework | undefined = undefined

  /**
   * Start the development server
   */
  async start(directory: string): Promise<DevServerStatus> {
    // Stop existing server if running
    if (this.process) {
      await this.stop()
    }

    // Detect framework and determine the start command
    this.detectedFramework = this.detectFramework(directory)
    const { command, args } = this.getStartCommand(directory)

    // Get port and URLs based on framework
    const { port, url, expoQrUrl } = this.getServerUrls()

    this.status = {
      running: true,
      url,
      port,
      directory,
      framework: this.detectedFramework,
      expoQrUrl
    }

    this.outputBuffer = []
    this.sendEvent({ type: 'start', data: { directory, framework: this.detectedFramework } })

    return new Promise((resolve, reject) => {
      try {
        this.process = spawn(command, args, {
          cwd: directory,
          shell: true,
          env: {
            ...process.env,
            FORCE_COLOR: '1',
            NODE_ENV: 'development',
            BROWSER: 'none', // Prevent Expo from opening browser
            EXPO_NO_DEV_LAUNCHER: '1' // Prevent dev launcher popup
          }
        })

        let resolved = false

        // Resolve after a short delay to let the process start
        setTimeout(() => {
          if (!resolved) {
            resolved = true
            this.sendEvent({
              type: 'ready',
              data: { url: this.status.url, framework: this.detectedFramework, expoQrUrl: this.status.expoQrUrl }
            })
            resolve(this.status)
          }
        }, 2000)

        this.process.stdout?.on('data', (data: Buffer) => {
          const output = data.toString()
          this.addOutput(output)
          this.sendEvent({ type: 'output', data: { text: output, stream: 'stdout' } })
        })

        this.process.stderr?.on('data', (data: Buffer) => {
          const output = data.toString()
          this.addOutput(output)
          this.sendEvent({ type: 'output', data: { text: output, stream: 'stderr' } })
        })

        this.process.on('error', (error) => {
          this.status.running = false
          this.sendEvent({ type: 'error', data: { message: error.message } })
          if (!resolved) {
            resolved = true
            reject(error)
          }
        })

        this.process.on('exit', (code) => {
          this.status = {
            running: false,
            url: null,
            port: null,
            directory: null
          }
          this.sendEvent({ type: 'exit', data: { code } })
        })
      } catch (error) {
        this.status.running = false
        reject(error)
      }
    })
  }

  /**
   * Stop the development server
   */
  async stop(): Promise<void> {
    if (!this.process) {
      return
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        // Force kill if graceful shutdown fails
        this.process?.kill('SIGKILL')
        resolve()
      }, 5000)

      this.process?.on('exit', () => {
        clearTimeout(timeout)
        resolve()
      })

      // Try graceful shutdown first
      this.process?.kill('SIGTERM')
      this.process = null
      this.detectedFramework = undefined
      this.status = {
        running: false,
        url: null,
        port: null,
        directory: null,
        framework: undefined,
        expoQrUrl: null
      }
    })
  }

  /**
   * Get the current server status
   */
  getStatus(): DevServerStatus {
    return { ...this.status }
  }

  /**
   * Get the output buffer
   */
  getOutput(): string[] {
    return [...this.outputBuffer]
  }

  // ==========================================================================
  // Private Methods
  // ==========================================================================

  /**
   * Get server URLs based on detected framework
   */
  private getServerUrls(): { port: number; url: string; expoQrUrl: string | null } {
    if (this.detectedFramework === 'expo') {
      const port = 8081
      const localIp = this.getLocalIpAddress()
      return {
        port,
        url: `http://localhost:${port}`,
        expoQrUrl: `exp://${localIp}:${port}`
      }
    }

    // Next.js defaults to port 3000
    const port = 3000
    return {
      port,
      url: `http://localhost:${port}`,
      expoQrUrl: null
    }
  }

  /**
   * Get the local IP address for the machine
   */
  private getLocalIpAddress(): string {
    const nets = networkInterfaces()
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        // Skip internal and non-IPv4 addresses
        if (net.family === 'IPv4' && !net.internal) {
          return net.address
        }
      }
    }
    return 'localhost'
  }

  /**
   * Detect the framework based on package.json
   */
  private detectFramework(directory: string): Framework | undefined {
    const packageJsonPath = join(directory, 'package.json')
    if (existsSync(packageJsonPath)) {
      try {
        const packageJson = require(packageJsonPath)
        if (packageJson.dependencies?.['expo']) {
          return 'expo'
        }
        if (packageJson.dependencies?.['next']) {
          return 'nextjs'
        }
      } catch {
        // Ignore errors
      }
    }
    return undefined
  }

  private getStartCommand(directory: string): { command: string; args: string[] } {
    // Check for bun
    const bunLockExists = existsSync(join(directory, 'bun.lockb'))

    // Check for package.json
    const packageJsonPath = join(directory, 'package.json')
    let devScript = 'dev'

    if (existsSync(packageJsonPath)) {
      try {
        const packageJson = require(packageJsonPath)

        // Detect Expo project - start with web support for preview
        if (packageJson.dependencies?.['expo']) {
          return { command: 'npx', args: ['expo', 'start', '--web', '--port', '8081'] }
        }

        if (packageJson.scripts) {
          if (packageJson.scripts.dev) {
            devScript = 'dev'
          } else if (packageJson.scripts.start) {
            devScript = 'start'
          }
        }
      } catch {
        // Use default
      }
    }

    if (bunLockExists) {
      return { command: 'bun', args: ['run', devScript] }
    }

    // Default to npm
    return { command: 'npm', args: ['run', devScript] }
  }

  private addOutput(text: string): void {
    const lines = text.split('\n')
    this.outputBuffer.push(...lines)

    // Trim buffer if too large
    if (this.outputBuffer.length > this.maxOutputLines) {
      this.outputBuffer = this.outputBuffer.slice(-this.maxOutputLines)
    }
  }

  private sendEvent(event: DevServerEvent): void {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('devserver:event', event)
      }
    })
  }
}

// Singleton instance
export const devServer = new DevServerManager()
