#!/usr/bin/env bun
/**
 * Script to generate JSON files from boilerplate folders
 * Run with: bun scripts/generate-boilerplate-json.ts
 *
 * Generates separate JSON files for each boilerplate in src/main/boilerplate/
 * Output: boilerplate-jsons/<boilerplate-name>.json
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { join, relative } from 'path'

const BOILERPLATE_ROOT = join(import.meta.dir, '..', 'src', 'main', 'boilerplate')
const OUTPUT_DIR = join(import.meta.dir, '..', 'boilerplate-jsons')

// Directories and files to exclude
const EXCLUDE_NAMES = ['.next', 'node_modules', '.git', '.DS_Store']

// Binary file extensions that need base64 encoding
const BINARY_EXTENSIONS = ['.ico', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.ttf', '.eot']

interface BoilerplateJson {
  [filePath: string]: {
    content: string
    encoding: 'utf-8' | 'base64'
  }
}

function isBinaryFile(filePath: string): boolean {
  const ext = filePath.toLowerCase().slice(filePath.lastIndexOf('.'))
  return BINARY_EXTENSIONS.includes(ext)
}

function collectFiles(dir: string, baseDir: string): { relativePath: string; absolutePath: string }[] {
  const files: { relativePath: string; absolutePath: string }[] = []

  const entries = readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    const absolutePath = join(dir, entry.name)
    const relativePath = relative(baseDir, absolutePath)

    // Skip excluded names (applies to both files and directories)
    if (EXCLUDE_NAMES.includes(entry.name)) {
      continue
    }

    if (entry.isDirectory()) {
      files.push(...collectFiles(absolutePath, baseDir))
    } else {
      files.push({ relativePath, absolutePath })
    }
  }

  return files
}

function getBoilerplateDirectories(): string[] {
  const entries = readdirSync(BOILERPLATE_ROOT, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
}

function generateBoilerplateJson(boilerplateName: string): void {
  const boilerplateDir = join(BOILERPLATE_ROOT, boilerplateName)
  const outputFile = join(OUTPUT_DIR, `${boilerplateName}.json`)

  console.log(`\n📦 Processing: ${boilerplateName}`)
  console.log(`   Source: ${boilerplateDir}`)

  const files = collectFiles(boilerplateDir, boilerplateDir)
  console.log(`   Found ${files.length} files`)

  const boilerplate: BoilerplateJson = {}

  for (const file of files) {
    const isBinary = isBinaryFile(file.absolutePath)

    if (isBinary) {
      const content = readFileSync(file.absolutePath)
      boilerplate[file.relativePath] = {
        content: content.toString('base64'),
        encoding: 'base64'
      }
      console.log(`     [base64] ${file.relativePath}`)
    } else {
      const content = readFileSync(file.absolutePath, 'utf-8')
      boilerplate[file.relativePath] = {
        content,
        encoding: 'utf-8'
      }
      console.log(`     [utf-8]  ${file.relativePath}`)
    }
  }

  writeFileSync(outputFile, JSON.stringify(boilerplate, null, 2))
  console.log(`   ✅ Generated: ${outputFile}`)

  const stats = statSync(outputFile)
  console.log(`   Size: ${(stats.size / 1024).toFixed(2)} KB`)
}

function main(): void {
  // Ensure output directory exists
  if (!existsSync(OUTPUT_DIR)) {
    mkdirSync(OUTPUT_DIR, { recursive: true })
    console.log(`Created output directory: ${OUTPUT_DIR}`)
  }

  const boilerplates = getBoilerplateDirectories()
  console.log(`Found ${boilerplates.length} boilerplate(s): ${boilerplates.join(', ')}`)

  for (const boilerplate of boilerplates) {
    generateBoilerplateJson(boilerplate)
  }

  console.log(`\n🎉 All boilerplates generated successfully!`)
}

main()
