// Simple password gate — POST { password } → { ok: true } or 401
export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  const { password } = req.body ?? {}
  const correct = process.env.APP_PASSWORD
  if (!correct) return res.status(500).json({ error: 'APP_PASSWORD not configured' })
  if (password === correct) return res.json({ ok: true })
  return res.status(401).json({ error: 'Wrong password' })
}
