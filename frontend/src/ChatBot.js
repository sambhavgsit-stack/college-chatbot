import { useState, useEffect, useRef } from "react";
import { api, streamChat, API_URL } from "./api";
import { shrinkImage } from "./image";
import { Download, ThumbsUp, ThumbsDown, Volume2, Image as ImageIcon, Camera, Mic, SendHorizontal, X, SquarePen } from "lucide-react";
import Crest from "./Crest";

const WELCOME = { sender: "bot", text: "Hello! I am your College Assistant. Ask in English, हिंदी or Hinglish.", welcome: true };
const SUGGESTIONS = ["When do the exams start?", "Fees kab tak jama karni hai?", "प्लेसमेंट के लिए क्या योग्यता है?"];
const SpeechRecognition = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

function loadMessages() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("chat"));
    return Array.isArray(saved) && saved.length ? saved : [WELCOME];
  } catch {
    return [WELCOME];
  }
}

function Sources({ sources }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="sources">
      <p>Sources</p>
      {sources.map(s => (
        <button key={s.n} className="source-chip" aria-expanded={open === s.n} onClick={() => setOpen(open === s.n ? null : s.n)}>
          [{s.n}] {s.name}{s.page ? ` · p.${s.page}` : ""}
        </button>
      ))}
      {open && <blockquote className="source-snippet">{sources.find(s => s.n === open)?.snippet}…</blockquote>}
    </div>
  );
}

function BotExtras({ message, onFeedback }) {
  function speak() {
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(message.text.replace(/\[\d+\]/g, ""));
    speech.lang = /[ऀ-ॿ]/.test(message.text) ? "hi-IN" : "en-IN";
    window.speechSynthesis.speak(speech);
  }
  return (
    <>
      {message.sources?.length > 0 && <Sources sources={message.sources} />}
      {message.docs?.length > 0 && (
        <div className="doc-suggestions">
          <p>Download</p>
          {message.docs.map(doc => (
            <button key={doc.id} className="doc-btn" onClick={() => window.open(`${API_URL}/download/${doc.id}`, "_blank", "noopener")}>
              <Download size={13} strokeWidth={1.6} /> {doc.name}
            </button>
          ))}
        </div>
      )}
      {message.questionId && (
        <div className="message-actions">
          <button aria-label="Helpful" aria-pressed={message.feedback === 1} onClick={() => onFeedback(1)}><ThumbsUp size={15} strokeWidth={1.6} /></button>
          <button aria-label="Not helpful" aria-pressed={message.feedback === -1} onClick={() => onFeedback(-1)}><ThumbsDown size={15} strokeWidth={1.6} /></button>
          {"speechSynthesis" in window && <button aria-label="Read aloud" onClick={speak}><Volume2 size={15} strokeWidth={1.6} /></button>}
        </div>
      )}
    </>
  );
}

function ChatBot() {
  const [messages, setMessages] = useState(loadMessages);
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [reading, setReading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState("en-IN");
  const [notice, setNotice] = useState("");
  const boxRef = useRef(null);
  const fileRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
    if (!loading) {
      try { sessionStorage.setItem("chat", JSON.stringify(messages.slice(-30))); } catch {}
    }
  }, [messages, loading]);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  async function sendMessage(text = input) {
    const question = text.trim() || (attachment ? "What does this say?" : "");
    if (!question || loading || reading) return;
    const history = messages
      .filter(m => !m.welcome && !m.error)
      .slice(-6)
      .map(m => ({ role: m.sender === "user" ? "user" : "assistant", content: m.text }));
    const base = [...messages, { sender: "user", text: question, file: attachment?.name }];
    setMessages(base);
    setInput("");
    setNotice("");
    setLoading(true);
    // The free server sleeps when idle, so the first reply can be slow.
    const timer = setTimeout(() => setSlow(true), 6000);

    let streamed = "";
    try {
      const result = await streamChat({ message: question, history, attachment: attachment?.text }, token => {
        streamed += token;
        clearTimeout(timer);
        setSlow(false);
        setMessages([...base, { sender: "bot", text: streamed }]);
      });
      setMessages([...base, {
        sender: "bot", text: result.reply, sources: result.sources, docs: result.suggestedDocs, questionId: result.questionId,
      }]);
    } catch (error) {
      const message = error instanceof TypeError ? "Cannot reach the server. Please try again." : error.message;
      setMessages([...base, { sender: "bot", text: message, error: true }]);
    }
    clearTimeout(timer);
    setSlow(false);
    setLoading(false);
  }

  async function attachImage(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setReading(true);
    setNotice("");
    const body = new FormData();
    body.append("image", await shrinkImage(file));
    try {
      const { text } = await api("/ocr", { body });
      setAttachment({ name: file.name, text });
    } catch (error) {
      setNotice(error.message);
    }
    setReading(false);
  }

  function toggleVoice() {
    if (listening) return recognitionRef.current?.stop();
    const recognition = new SpeechRecognition();
    recognition.lang = voiceLang;
    recognition.onresult = e => setInput(e.results[0][0].transcript);
    recognition.onerror = () => setNotice("Could not hear you. Check microphone permission.");
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  function sendFeedback(index, value) {
    const { questionId } = messages[index];
    setMessages(messages.map((m, i) => (i === index ? { ...m, feedback: value } : m)));
    api("/feedback", { json: { questionId, value } }).catch(() => setNotice("Could not save feedback."));
  }

  const waiting = loading && messages[messages.length - 1].sender === "user";

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h2>How can I help you today?</h2>
        <p>Ask about timetables, notices, fees, placements and more</p>
      </div>

      <div className="chat-box" ref={boxRef} aria-live="polite">
        {messages.map((msg, index) => (
          <div key={index} className={"message-wrapper " + msg.sender}>
            {msg.sender === "bot" && <div className="bot-avatar"><Crest size={20} /></div>}
            <div className={"message-bubble " + msg.sender}>
              {msg.file && <div className="attached-name"><ImageIcon size={13} strokeWidth={1.6} /> {msg.file}</div>}
              <div className="message-text">{msg.text}</div>
              {msg.sender === "bot" && <BotExtras message={msg} onFeedback={v => sendFeedback(index, v)} />}
            </div>
          </div>
        ))}
        {waiting && (
          <div className="message-wrapper bot">
            <div className="bot-avatar"><Crest size={20} /></div>
            <div className="message-bubble bot">
              <div className="typing-indicator"><div className="typing-dot" /><div className="typing-dot" /><div className="typing-dot" /></div>
              {slow && <div className="slow-note">Waking up the server, this can take a minute…</div>}
            </div>
          </div>
        )}
        {messages.length === 1 && (
          <div className="suggestions">
            {SUGGESTIONS.map(s => <button key={s} className="doc-btn" onClick={() => sendMessage(s)}>{s}</button>)}
          </div>
        )}
      </div>

      {(attachment || reading || notice) && (
        <div className="chat-status">
          {reading && <span>Reading your image…</span>}
          {attachment && (
            <span>
              <ImageIcon size={13} strokeWidth={1.6} /> {attachment.name} attached
              <button onClick={() => setAttachment(null)} aria-label="Remove image"><X size={13} /></button>
            </span>
          )}
          {notice && <span role="alert">{notice}</span>}
        </div>
      )}

      <div className="chat-input-area">
        <button className="btn-icon" onClick={() => fileRef.current.click()} disabled={reading} aria-label="Attach a photo of a notice" title="Attach a photo of a notice"><Camera size={18} strokeWidth={1.6} /></button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={attachImage} hidden />
        {SpeechRecognition && (
          <>
            <button className={"btn-icon" + (listening ? " listening" : "")} onClick={toggleVoice} aria-label="Speak your question" title="Speak your question"><Mic size={18} strokeWidth={1.6} /></button>
            <button className="btn-icon btn-lang" onClick={() => setVoiceLang(voiceLang === "en-IN" ? "hi-IN" : "en-IN")} title="Voice language">
              {voiceLang === "en-IN" ? "EN" : "हि"}
            </button>
          </>
        )}
        <input
          className="chat-input"
          type="text"
          maxLength={1000}
          placeholder="Type your question..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !e.nativeEvent.isComposing && sendMessage()}
        />
        <button className="btn-send" onClick={() => sendMessage()} disabled={loading || reading}><SendHorizontal size={18} strokeWidth={1.6} /><span>{loading ? "Sending" : "Send"}</span></button>
      </div>

      {messages.length > 1 && (
        <button className="btn-new-chat" disabled={loading} onClick={() => { setMessages([WELCOME]); setAttachment(null); }}><SquarePen size={13} strokeWidth={1.6} /> Start a new chat</button>
      )}
    </div>
  );
}

export default ChatBot;
