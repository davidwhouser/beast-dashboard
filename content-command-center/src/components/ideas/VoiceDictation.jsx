import { useState, useRef } from 'react'
import { Mic, Square, Loader2 } from 'lucide-react'

async function transcribeAudio(blob, mimeType) {
  const form = new FormData()
  const ext  = mimeType.includes('mp4') ? 'mp4' : 'webm'
  form.append('file', blob, `recording.${ext}`)
  form.append('model', 'whisper-large-v3-turbo')
  form.append('language', 'en')

  const res = await fetch('/api/transcribe', { method: 'POST', body: form })
  if (!res.ok) throw new Error(`Transcription error ${res.status}`)
  const data = await res.json()
  return data.text?.trim() ?? ''
}

export default function VoiceDictation({ onTranscript }) {
  const [recording,     setRecording]     = useState(false)
  const [transcribing,  setTranscribing]  = useState(false)
  const [error,         setError]         = useState(null)
  const mediaRef   = useRef(null)
  const chunksRef  = useRef([])

  async function start() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/mp4'
      const rec = new MediaRecorder(stream, { mimeType })
      chunksRef.current = []
      rec.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        const blob = new Blob(chunksRef.current, { type: mimeType })
        setTranscribing(true)
        try {
          const text = await transcribeAudio(blob, mimeType)
          if (text) onTranscript(text)
        } catch (e) {
          setError('Transcription failed')
        } finally {
          setTranscribing(false)
        }
      }
      rec.start()
      mediaRef.current = rec
      setRecording(true)
    } catch {
      setError('Mic access denied')
    }
  }

  function stop() {
    mediaRef.current?.stop()
    setRecording(false)
  }

  if (transcribing) {
    return (
      <div className="flex items-center gap-2 text-xs text-tac-300 px-3 py-2">
        <Loader2 size={13} className="animate-spin text-flo" />
        Transcribing…
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={recording ? stop : start}
        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
          recording
            ? 'bg-red-500 text-white shadow-lg shadow-red-900/40'
            : 'bg-flo/10 border border-flo/25 text-flo hover:bg-flo/20'
        }`}
      >
        {recording ? <Square size={14} /> : <Mic size={14} />}
        {recording ? 'Stop' : 'Dictate'}
      </button>

      {recording && (
        <span className="flex gap-1">
          {[0, 1, 2].map(i => (
            <span key={i} className="w-1.5 h-1.5 rounded-full bg-red-400 animate-bounce"
              style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}
