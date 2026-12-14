// Reads notes from the user's Obsidian vault. The vault is OBSIDIAN_VAULT, or else the vault
// Obsidian has open (from its obsidian.json). Data lives in each note's frontmatter (Properties).
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const VEHICLES_DIR = path.join('Decar', 'Thông số xe')
export const CARS_DIR = path.join('Decar', 'Xe Decar')

function obsidianConfigPath() {
  const appData = process.env.APPDATA ?? path.join(os.homedir(), '.config')
  return process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support', 'obsidian', 'obsidian.json')
    : path.join(appData, 'obsidian', 'obsidian.json')
}

export async function findVault() {
  if (process.env.OBSIDIAN_VAULT) return process.env.OBSIDIAN_VAULT
  const config = obsidianConfigPath()
  if (!existsSync(config)) throw new Error('No Obsidian vault found: set OBSIDIAN_VAULT to the vault folder')
  const vaults = Object.values(JSON.parse(await readFile(config, 'utf8')).vaults ?? {})
  const vault = vaults.find((v) => v.open) ?? vaults[0]
  if (!vault) throw new Error('Obsidian has no vault: set OBSIDIAN_VAULT to the vault folder')
  return vault.path
}

// Obsidian Properties are a small YAML subset: `key: value` with text, numbers, true/false and
// lists (block "- item" or inline [a, b]). That subset is parsed here, without a YAML dependency.
function scalar(raw) {
  const v = raw.trim()
  if (v === '' || v === 'null' || v === '~') return null
  if (/^(["']).*\1$/.test(v)) return v.slice(1, -1).replace(/\\"/g, '"')
  if (v === 'true' || v === 'false') return v === 'true'
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  if (v.startsWith('[') && v.endsWith(']')) {
    return v.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean).map(scalar)
  }
  return v
}

export function parseProperties(yaml) {
  const lines = yaml.split(/\r?\n/)
  const entries = []
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const item = /^\s+-\s*(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line)
    const last = entries[entries.length - 1]
    if (item && last) {
      entries[entries.length - 1] = [last[0], [...(Array.isArray(last[1]) ? last[1] : []), scalar(item[1])]]
      continue
    }
    const pair = /^([^\s:][^:]*):(?:\s+(.*))?$/.exec(line)
    if (!pair) throw new Error(`Cannot read the property line "${line}"`)
    entries.push([pair[1].trim(), pair[2] === undefined ? null : scalar(pair[2])])
  }
  return Object.fromEntries(entries)
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/

// { data, body } of a note; data is {} without frontmatter
export function parseNote(text) {
  const m = FRONTMATTER.exec(text.replace(/^﻿/, ''))
  if (!m) return { data: {}, body: text.trim() }
  return { data: parseProperties(m[1]), body: m[2].trim() }
}

// Notes of a vault folder, skipping templates (names starting with "_")
export async function readNotes(vault, dir) {
  const folder = path.join(vault, dir)
  if (!existsSync(folder)) return []
  const files = (await readdir(folder)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort()
  return Promise.all(files.map(async (file) => ({
    file: path.join(dir, file),
    ...parseNote(await readFile(path.join(folder, file), 'utf8')),
  })))
}

// "Ruby Red #8a1f24" -> { name: 'Ruby Red', hex: '#8a1f24' }; null when the text has no hex
export function parseColour(text) {
  const m = /^(.*?)\s*(#[0-9a-f]{6})\s*$/i.exec(String(text ?? '').trim())
  return m && m[1] ? { name: m[1].trim(), hex: m[2].toLowerCase() } : null
}

export const asList = (value) => (value === undefined || value === null ? [] : [value].flat())
