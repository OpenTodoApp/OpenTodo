// Request and response types of the REST API, read from the generated description
// (src/generated/openapi.ts, `make openapi-types`). A shape the server changes then fails
// tsc here instead of drifting from a hand-written copy. Types only.
import type { paths } from '../generated/openapi'

type Json<R> = R extends { content: { 'application/json': infer T } } ? T : never
type Method<P extends keyof paths> = { [M in keyof paths[P]]: paths[P][M] extends { responses: unknown } ? M : never }[keyof paths[P]]

/**
 * The fields a response lists, each one present. The description lists a response's fields
 * without marking any required, while the server sends them all; a field it may leave out
 * keeps a hand-written type.
 */
type Present<T> = T extends readonly (infer E)[] ? Present<E>[]
  : T extends object ? { -readonly [K in keyof T]-?: Present<Exclude<T[K], undefined>> }
  : T

/** The success body of an operation: 200, or 201 for a create. */
export type Reply<P extends keyof paths, M extends Method<P>> = Present<
  paths[P][M] extends { responses: { 200: infer R } } ? Json<R>
    : paths[P][M] extends { responses: { 201: infer R } } ? Json<R> : never
>

/** The JSON body an operation takes. */
export type Body<P extends keyof paths, M extends Method<P>> = paths[P][M] extends { requestBody?: infer B } ? Json<NonNullable<B>> : never
