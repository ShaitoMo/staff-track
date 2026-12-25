import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const API_DIR = join(process.cwd(), 'src/app/api')

/** Handlers that write but leave nothing worth an entry: a renewed token, an upload link, an unsaved proposal. */
const NOT_RECORDED = [
    'auth/refresh POST',
    'branch-sections/[branchSectionId]/guide-images/photo-upload POST',
    'schedule-builder/propose POST',
    'task-instances/[instanceId]/photo-upload POST',
]

/** Every exported POST/PUT/PATCH/DELETE, with its source up to the next exported handler. */
function writeHandlers(): { name: string; source: string }[] {
    return readdirSync(API_DIR, { recursive: true, encoding: 'utf-8' })
        .map((path) => path.replaceAll('\\', '/'))
        .filter((path) => path.endsWith('/route.ts'))
        .flatMap((path) => readFileSync(join(API_DIR, path), 'utf-8')
            .split(/^(?=export )/m)
            .flatMap((source) => {
                const method = /^export (?:async function|const) (POST|PUT|PATCH|DELETE)\b/.exec(source)?.[1]
                return method ? [{ name: `${path.replace('/route.ts', '')} ${method}`, source }] : []
            }))
}

describe('every route that changes something', () => {
    it('records it in the audit log, or is listed here as not worth an entry', () => {
        const handlers = writeHandlers()
        const silent = handlers.filter(({ source }) => !source.includes('recordAudit(')).map(({ name }) => name).sort()

        expect(handlers.length).toBeGreaterThan(NOT_RECORDED.length)
        expect(silent).toEqual(NOT_RECORDED)
    })
})
