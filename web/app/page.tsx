'use client'
import { useEffect, useRef, useState } from 'react'

type Doc = { id: string; name: string; pages: number; chunks: number }
type Src = { n: number; file: string; page: number; quote: string }
type Msg = { q: string; a?: string | null; sources?: Src[]; note?: string; err?: string }

async function api(path: string, init?: RequestInit) {
  const r = await fetch('/api/' + path, init)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status })
  return j
}

export default function Home() {
  const [user, setUser] = useState<string | null | undefined>(undefined)
  useEffect(() => { api('me').then(u => setUser(u.email), () => setUser(null)) }, [])
  if (user === undefined) return null
  return user ? <App email={user} onOut={() => setUser(null)} /> : <Auth onIn={setUser} />
}

function Auth({ onIn }: { onIn: (e: string) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup')
  const [email, setEmail] = useState(''); const [password, setPw] = useState(''); const [err, setErr] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('')
    try { onIn((await api(mode, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).email) }
    catch (x: any) { setErr(x.message) }
  }
  return (
    <main className="mx-auto max-w-sm px-6 pt-28">
      <h1 className="text-4xl font-bold">Document Chat</h1>
      <p className="mt-3 text-lg">Upload your documents. Ask in plain language. Every answer shows the exact passage it came from.</p>
      <form onSubmit={submit} className="mt-8 space-y-3 font-ui">
        <input className="w-full border border-rule bg-white px-3 py-2" type="email" required placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
        <input className="w-full border border-rule bg-white px-3 py-2" type="password" required minLength={8} placeholder="Password (8+ characters)" value={password} onChange={e => setPw(e.target.value)} />
        {err && <p role="alert" className="text-sm text-flag">{err}</p>}
        <button className="w-full bg-mark px-3 py-2 font-semibold text-white">{mode === 'signup' ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="text-sm underline" onClick={() => setMode(mode === 'signup' ? 'login' : 'signup')}>
          {mode === 'signup' ? 'I already have an account' : 'Create a new account'}</button>
      </form>
    </main>
  )
}

function App({ email, onOut }: { email: string; onOut: () => void }) {
  const [docs, setDocs] = useState<Doc[]>([]); const [msgs, setMsgs] = useState<Msg[]>([])
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [status, setStatus] = useState('')
  const [similar, setSimilar] = useState<{ id: string; name: string }[]>([])
  const fileRef = useRef<HTMLInputElement>(null); const end = useRef<HTMLDivElement>(null)
  const load = () => api('docs').then(setDocs).catch(() => onOut())
  useEffect(() => { load() }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  const up = async (f?: File) => {
    if (!f) return
    const fd = new FormData(); fd.append('file', f); setStatus(`Reading ${f.name}…`)
    try {
      const d = await api('docs', { method: 'POST', body: fd })
      setStatus(`${d.name} added (${d.pages} pages).${d.replaced ? ' The older copy with the same name was replaced.' : ''}`)
      setSimilar(d.similar)
    } catch (x: any) { setStatus(x.message); setSimilar([]) }
    if (fileRef.current) fileRef.current.value = ''; load()
  }
  const del = async (d: Doc) => {
    if (!confirm(`Permanently delete ${d.name} and everything extracted from it?`)) return
    await api('docs/' + d.id, { method: 'DELETE' }); setSimilar(s => s.filter(x => x.id !== d.id)); load()
  }
  const ask = async (e: React.FormEvent) => {
    e.preventDefault(); const question = q.trim(); if (!question || busy) return
    setQ(''); setBusy(true); setMsgs(m => [...m, { q: question }])
    try {
      const r = await api('chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) })
      setMsgs(m => [...m.slice(0, -1), { q: question, a: r.answer, sources: r.sources, note: r.message }])
    } catch (x: any) { setMsgs(m => [...m.slice(0, -1), { q: question, err: x.message }]) }
    setBusy(false)
  }

  return (
    <div className="mx-auto grid min-h-screen max-w-6xl gap-10 px-6 py-8 md:grid-cols-[18rem_1fr]">
      <aside className="font-ui">
        <div className="flex items-baseline justify-between"><span className="text-xl font-bold font-sans">Document Chat</span>
          <button className="text-sm underline" onClick={async () => { await api('logout', { method: 'POST' }); onOut() }}>Sign out</button></div>
        <p className="truncate text-sm text-ink/60">{email}</p>
        <label className="mt-6 block cursor-pointer border border-dashed border-mark px-3 py-5 text-center text-sm text-mark hover:bg-white">
          Add a PDF, .txt or .md file
          <input ref={fileRef} type="file" accept=".pdf,.txt,.md" className="sr-only" onChange={e => up(e.target.files?.[0])} />
        </label>
        {status && <p role="status" className="mt-2 text-sm">{status}</p>}
        {similar.map(s => (
          <p key={s.id} role="alert" className="mt-2 border-l-4 border-flag pl-2 text-sm">You also have <b>{s.name}</b>, which looks like another version of this file. Answers may use both.{' '}
            <button className="underline" onClick={() => del({ id: s.id, name: s.name, pages: 0, chunks: 0 })}>Delete it</button></p>))}
        <ul className="mt-6 divide-y divide-rule border-y border-rule">
          {docs.length === 0 && <li className="py-3 text-sm text-ink/60">No documents yet. Add one to start asking questions.</li>}
          {docs.map(d => (
            <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0"><span className="block truncate">{d.name}</span><span className="text-ink/60">{d.pages} p.</span></span>
              <button className="text-flag underline" onClick={() => del(d)}>Delete</button>
            </li>))}
        </ul>
      </aside>
      <main className="flex min-h-[80vh] flex-col">
        <div className="flex-1 space-y-8">
          {msgs.length === 0 && <p className="text-lg text-ink/70">Ask something your documents can answer. If they can’t, you’ll be told so rather than given a guess.</p>}
          {msgs.map((m, i) => (
            <section key={i}>
              <p className="font-ui text-sm font-semibold">{m.q}</p>
              {m.a === undefined && !m.err && !m.note ? <p className="mt-2 text-ink/60">Searching your documents…</p> :
                m.err ? <p role="alert" className="mt-2 text-flag">{m.err}</p> :
                m.a == null ? <p className="mt-2 border-l-4 border-flag pl-3">{m.note}</p> : (
                  <>
                    <p className="mt-2 whitespace-pre-wrap text-lg leading-relaxed">{m.a}</p>
                    <ol className="mt-3 space-y-2 border-l-4 border-mark pl-3 font-ui text-sm">
                      {m.sources!.map((s, j) => (
                        <li key={j}><span className="font-semibold">[{s.n}] {s.file}, page {s.page}</span>
                          <blockquote className="font-sans italic text-ink/80">“{s.quote}”</blockquote></li>))}
                    </ol>
                  </>)}
            </section>))}
          <div ref={end} />
        </div>
        <form onSubmit={ask} className="sticky bottom-0 mt-6 flex gap-2 bg-paper pb-2 pt-3 font-ui">
          <input className="flex-1 border border-rule bg-white px-3 py-2" placeholder="Ask about your documents" value={q} maxLength={1000} onChange={e => setQ(e.target.value)} />
          <button disabled={busy || docs.length === 0} className="bg-mark px-4 py-2 font-semibold text-white disabled:opacity-40">Ask</button>
        </form>
      </main>
    </div>
  )
}
