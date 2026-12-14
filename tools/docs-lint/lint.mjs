import fs from 'node:fs'
import path from 'node:path'
import { remark } from 'remark'
import mdx from 'remark-mdx'
import gfm from 'remark-gfm'
import frontmatter from 'remark-frontmatter'
import { visit } from 'unist-util-visit'
import { parse } from 'yaml'

process.chdir(process.argv[2])
const files = new Set(fs.readdirSync('.', {recursive:true}).map(String).filter(f =>
  !/(^|\/)(node_modules|\.[^/]+)\//.test(f) && fs.statSync(f).isFile()))
const pages = [...files].filter(f => f.endsWith('.mdx'))
const parser = remark().use(frontmatter).use(gfm).use(mdx)
const routes = new Map()
const sources = new Map()
let errors = 0
function error(file, line, rule, message) {
  console.error(file + ':' + line + ' [' + rule + '] ' + message)
  errors++
}

function link(file, line, url) {
  if (!url || /^(?:\w+:|\/\/|#)/.test(url)) return
  try {
    const dest = decodeURIComponent(url.split(/[?#]/)[0])
    if (!dest) return
    const base = dest.startsWith('/') ? '.' : path.dirname(file)
    const target = path.join(base, dest).replace(/\/$/, '')
    if (['', '.mdx', '/index.mdx'].some(ext => files.has(target + ext))) return
  } catch {}
  error(file, line, 'link', url)
}

function nav(node) {
  if (Array.isArray(node)) return node.forEach(nav)
  if (!node || typeof node !== 'object') return
  for (const page of node.pages ?? []) {
    if (typeof page === 'string') link('docs.json', 1, page)
  }
  if (node.href) link('docs.json', 1, node.href)
  Object.values(node).forEach(nav)
}

for (const file of files) {
  if (!file.endsWith('.json')) continue
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (file === 'docs.json') nav(data)
  } catch (e) { error(file, 1, 'JSON', e.message) }
}

for (const file of pages) {
  const source = fs.readFileSync(file,'utf8')
  sources.set(file,source)
  try {
    // Mintlify supports explicit heading IDs that vanilla MDX treats as JS.
    const tree = parser.parse(source.replace(/^(#{1,6} .+?) +\{#[\w-]+\} *$/gm, '$1'))
    visit(tree, node => {
      const line = node.position?.start.line ?? 1
      if (node.type === 'yaml') {
        const api = parse(node.value)?.api
        if (api) {
          if (!/^(GET|POST|PUT|DELETE|PATCH) \/open-api\/v1\/[\w/{}-]+$/.test(api))
            error(file,line,'api',api)
          const key = file.slice(0,2) + ' ' + api
          if (routes.has(key)) error(file,line,'duplicate',key)
          routes.set(key,file)
        }
      }
      if (node.url) link(file,line,node.url)
      for (const attr of node.attributes ?? []) {
        if (['href','src'].includes(attr.name) && typeof attr.value === 'string')
          link(file,line,attr.value)
      }
      if (node.type !== 'code') return
      const examples = node.lang?.toLowerCase() === 'json'
        ? [node.value]
        : Array.from(node.value.matchAll(/--data(?:-raw)?\s+'([^']*)'/g), m => m[1])
      for (const example of examples) {
        try {
          const json = JSON.parse(example)
          if (json === null || typeof json === 'object' && !Object.keys(json).length)
            error(file,line,'JSON','Empty example')
        } catch (e) { error(file,line,'JSON',e.message) }
      }
    })
  } catch (e) { error(file,e.line ?? 1,'MDX',e.message) }
}

const prefix = '/open-api/v1'
const declarations = new Map()
for (const [key,file] of routes) {
  const [lang,method,endpoint] = key.split(' ')
  declarations.set(file,{method,endpoint})
  const peer = lang === 'cn' ? 'en' : 'cn'
  if (routes.get(peer + key.slice(2)) !== peer + file.slice(2))
    error(file,1,'api','Missing or inconsistent translation: ' + key)
}

for (const [file,source] of sources) {
  if (!file.includes('/API/')) continue
  const lang = file.slice(0,2)
  const detail = declarations.get(file)
  const index = file.endsWith('/API/api-list.mdx')
  const listed = new Set()
  let section
  function check(line, method, endpoint, table = false) {
    if (table && index && !endpoint.startsWith('/open-api/') && /^\/[\w-]+$/.test(endpoint))
      endpoint = '/simulate' + endpoint
    if (!endpoint.startsWith('/open-api/')) endpoint = prefix + endpoint
    const key = [lang,method,endpoint].join(' ')
    if (!routes.has(key)) error(file,line,'api',key)
    if (table) listed.add(key)
  }
  const lines = source.split('\n')
  for (const [i,line] of lines.entries()) {
    const n = i + 1
    if (index || file.endsWith('/API/business-flow.mdx')) {
      if (line.startsWith('##')) section = undefined
      if (/^\*\*(GET|POST)\b/.test(line)) section = line.slice(2).split(' ')[0]
      const item = line.match(/^- `(\/[^`]+)`/)
      if (section && item) check(n,section,item[1])
      const row = line.match(/\|\s*(GET|POST|PATCH|PUT|DELETE)\s*\|\s*`?(\/[\w/{}.-]+)/)
      if (row) check(n,row[1],row[2],true)
      for (const m of line.matchAll(/\b(GET|POST|PATCH|PUT|DELETE) +(\/[\w/{}.-]+)/g))
        check(n,m[1],m[2])
    }
    if (detail) {
      const method = line.match(/curl\s+(?:--request|-X)\s+(\w+)/)?.[1]
      if (method && method !== detail.method) error(file,n,'curl',method)
      const url = line.match(/--url\s+['"]?https?:\/\/[^/]+(\/[^'"\s?]+)/)?.[1]
      if (url) {
        const parts = url.split('/')
        const expected = detail.endpoint.split('/')
        if (parts.length !== expected.length || expected.some((s,j) =>
          s.startsWith('{') ? !parts[j] : s !== parts[j]))
          error(file,n,'curl',url + ' expected ' + detail.endpoint)
      }
    }
  }
  if (index) {
    for (const key of routes.keys()) {
      // The simulation section intentionally lists only a subset of sandbox APIs.
      if (key.startsWith(lang + ' ') && !key.includes('/simulate/') && !listed.has(key))
        error(file,1,'api','Missing from table: ' + key)
    }
  }
}
console.log(pages.length,'pages,',routes.size,'API declarations,',errors,'errors')
if (errors) process.exitCode = 1
