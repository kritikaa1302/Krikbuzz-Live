import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, ArrowDown, ArrowUpRight, Bot, Check, ChevronRight, CircleHelp, Crown, LogIn, LogOut, MessageCircle, Radio, Send, ShieldCheck, Sparkles, Trophy, UserRound, Wifi, WifiOff, Zap } from 'lucide-react';
import { api, API_URL, MATCH_ID, getErrorMessage } from './lib/api';
import type { Ball, ChatMessage } from './types';

type Tab = 'live' | 'predictions' | 'chat';

function App() {
  const [tab, setTab] = useState<Tab>('live');
  const [token, setToken] = useState(localStorage.getItem('krikbuzz_token') || '');
  const [userName, setUserName] = useState(localStorage.getItem('krikbuzz_name') || 'Guest');
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [balls, setBalls] = useState<Ball[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [question, setQuestion] = useState('Who is the top scorer?');
  const [answer, setAnswer] = useState('');
  const [askBusy, setAskBusy] = useState(false);
  const [predictionBucket, setPredictionBucket] = useState('0-5');
  const [predictionBusy, setPredictionBusy] = useState(false);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [predictionInfo, setPredictionInfo] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const latest = balls[balls.length - 1];
  const currentInningsBalls = useMemo(() => latest ? balls.filter(b => b.innings === latest.innings) : [], [balls, latest]);
  const recentBalls = currentInningsBalls.slice(-12).reverse();
  const overs = latest ? `${Math.floor((latest.legalBalls || 0) / 6)}.${(latest.legalBalls || 0) % 6}` : '0.0';

  const loadBalls = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/matches/${MATCH_ID}/balls?since=0`);
      const list = Array.isArray(data) ? data : data.balls || data.data || [];
      setBalls(list);
    } catch (error) {
      setNotice(`Could not load match feed: ${getErrorMessage(error)}`);
    } finally { setLoading(false); }
  }, []);

  const loadChat = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/matches/${MATCH_ID}/chat`);
      setMessages(data.messages || []);
    } catch { /* Chat history is optional until the route is available. */ }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/matches/${MATCH_ID}/leaderboard`);
      setLeaderboard(data.leaderboard || data.entries || data || []);
    } catch { setLeaderboard([]); }
  }, []);

  useEffect(() => { void loadBalls(); void loadChat(); void loadLeaderboard(); }, [loadBalls, loadChat, loadLeaderboard]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      const wsUrl = API_URL.replace(/^http/, 'ws') + `/ws?matchId=${encodeURIComponent(MATCH_ID)}&since=0`;
      socket = new WebSocket(wsUrl);
      socket.onopen = () => setConnected(true);
      socket.onclose = () => { setConnected(false); if (!stopped) retry = setTimeout(connect, 2500); };
      socket.onerror = () => setConnected(false);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'commentary') {
            setBalls(prev => prev.map(b => b.seq === payload.seq ? { ...b, commentary: payload.commentary } : b));
          } else if (payload.type === 'ball') {
            setBalls(prev => {
              if (prev.some(b => b.seq === payload.seq)) return prev;
              return [...prev, payload].slice(-500);
            });
          } else if (payload.type === 'chat' && payload.message) {
            setMessages(prev => {
              const id = payload.message.id || payload.message._id;
              if (id && prev.some(m => (m.id || m._id) === id)) return prev;
              return [...prev, payload.message].slice(-100);
            });
          }
        } catch { /* Ignore malformed socket messages. */ }
      };
    };
    connect();
    return () => { stopped = true; clearTimeout(retry); socket?.close(); };
  }, []);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function submitAuth(e: FormEvent) {
    e.preventDefault(); setAuthBusy(true); setAuthError('');
    try {
      const path = authMode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const body = authMode === 'login' ? { email, password } : { name, email, password };
      const { data } = await api.post(path, body);
      const newToken = data.token || data.accessToken || data.data?.token;
      if (!newToken) throw new Error('Login response did not include a token. Check your backend auth response.');
      const displayName = data.user?.name || data.name || name || email.split('@')[0];
      localStorage.setItem('krikbuzz_token', newToken);
      localStorage.setItem('krikbuzz_name', displayName);
      setToken(newToken); setUserName(displayName); setShowAuth(false); setPassword(''); setNotice('Signed in successfully.');
    } catch (error) { setAuthError(getErrorMessage(error)); }
    finally { setAuthBusy(false); }
  }

  async function sendChat(e: FormEvent) {
    e.preventDefault(); if (!chatText.trim()) return;
    if (!token) { setShowAuth(true); setNotice('Sign in to join the fan chat.'); return; }
    setChatBusy(true);
    try {
      const { data } = await api.post(`/api/matches/${MATCH_ID}/chat`, { text: chatText.trim() });
      const saved = data.data || data.messageData;
      if (saved && typeof saved === 'object') setMessages(prev => { const id = saved.id || saved._id; if (id && prev.some(m => (m.id || m._id) === id)) return prev; return [...prev, saved].slice(-100); });
      else await loadChat();
      setChatText(''); setNotice('Message sent.');
    } catch (error) { setNotice(getErrorMessage(error)); }
    finally { setChatBusy(false); }
  }

  async function askMatch(e: FormEvent) {
    e.preventDefault(); if (!question.trim()) return;
    setAskBusy(true); setAnswer('');
    try {
      const { data } = await api.post(`/api/matches/${MATCH_ID}/ask`, { question });
      setAnswer(data.answer || 'No answer returned.');
    } catch (error) { setAnswer(getErrorMessage(error)); }
    finally { setAskBusy(false); }
  }

  async function submitPrediction(e: FormEvent) {
    e.preventDefault();
    if (!token) { setShowAuth(true); setPredictionInfo('Sign in to submit a prediction.'); return; }
    if (!latest) { setPredictionInfo('Waiting for match data.'); return; }
    setPredictionBusy(true); setPredictionInfo('');
    const targetOver = latest.over + 1;
    try {
      await api.post(`/api/matches/${MATCH_ID}/predictions`, { innings: latest.innings, over: targetOver, bucket: predictionBucket });
      setPredictionInfo(`Prediction submitted for over ${targetOver + 1}.`);
      await loadLeaderboard();
    } catch (error) { setPredictionInfo(getErrorMessage(error)); }
    finally { setPredictionBusy(false); }
  }

  function logout() {
    localStorage.removeItem('krikbuzz_token'); localStorage.removeItem('krikbuzz_name');
    setToken(''); setUserName('Guest'); setNotice('You have signed out.');
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top"><span className="brand-mark"><Activity size={21}/></span><span>KRIK<span className="brand-accent">BUZZ</span><small>LIVE CRICKET CENTRE</small></span></a>
      <nav className="desktop-nav"><button className={tab === 'live' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('live')}>Live Match</button><button className={tab === 'predictions' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('predictions')}>Predictions</button><button className={tab === 'chat' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('chat')}>Fan Zone</button></nav>
      <div className="top-actions"><span className={connected ? 'connection on' : 'connection'}>{connected ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{connected ? 'LIVE' : 'CONNECTING'}</span></span>{token ? <button className="user-pill" onClick={logout}><UserRound size={15}/>{userName}<LogOut size={14}/></button> : <button className="sign-in" onClick={() => setShowAuth(true)}><LogIn size={15}/> Sign in</button>}</div>
    </header>

    <main id="top" className="main-wrap">
      <div className="page-heading"><div><div className="eyebrow"><span className="live-dot"/> MATCH CENTRE <span className="eyebrow-divider">/</span> DEMO FIXTURE</div><h1>Every ball. <em>Every moment.</em></h1><p>Live cricket, sharp insights and fans in one place.</p></div><div className="date-chip"><Radio size={15}/> REAL-TIME SIMULATION</div></div>
      {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice('')}>Dismiss</button></div>}

      <section className="hero-grid">
        <div className="score-card panel">
          <div className="card-top"><span className="live-label"><i/> LIVE NOW</span><span className="match-id">MATCH #{MATCH_ID.toUpperCase()}</span></div>
          <div className="teams-row"><div className="team"><div className="team-crest india">IN</div><div><strong>IND</strong><small>India</small></div></div><div className="versus">VS</div><div className="team team-right"><div className="team-crest aus">AU</div><div><strong>AUS</strong><small>Australia</small></div></div></div>
          <div className="score-main"><div><span className="score-caption">CURRENT INNINGS · {latest?.innings || 1}</span><div className="score-number">{loading ? '—' : `${latest?.totalRuns ?? 0}`}<span>/{latest?.totalWickets ?? 0}</span></div><div className="score-sub">Overs <b>{overs}</b> <span>·</span> CRR <b>{latest?.runRate?.toFixed?.(2) ?? latest?.runRate ?? '0.00'}</b></div></div><div className="run-rate"><span>LAST DELIVERY</span><strong>{latest ? (latest.wicket ? 'W' : latest.runs === 0 ? '•' : `+${latest.runs}`) : '—'}</strong><small>{latest?.batsman || 'Waiting for ball'}</small></div></div>
          <div className="score-footer"><span><Activity size={14}/> BALL-BY-BALL UPDATES</span><span>{latest ? `SEQ ${latest.seq}` : 'AWAITING DATA'}</span></div>
        </div>
        <div className="ask-card panel"><div className="ask-heading"><div className="ai-icon"><Sparkles size={18}/></div><div><span className="section-kicker">POWERED BY GROQ AI</span><h2>Ask the Match</h2></div><span className="beta-tag">AI</span></div><p className="ask-description">Your match analyst, ready with answers backed by live match data.</p><form onSubmit={askMatch} className="ask-form"><input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask anything about the match..."/><button disabled={askBusy} aria-label="Ask question"><ArrowUpRight size={18}/></button></form><div className="suggestions"><button onClick={() => setQuestion('Who is the top scorer?')}>Top scorer</button><button onClick={() => setQuestion('What is the current run rate?')}>Run rate</button><button onClick={() => setQuestion('How many wickets have fallen?')}>Wickets</button></div>{answer && <div className="ai-answer"><Bot size={16}/><p>{answer}</p></div>}</div>
      </section>

      <div className="content-grid">
        <section className="panel feed-panel"><div className="section-header"><div><span className="section-kicker">THE ACTION</span><h2>Live match feed</h2></div><span className="live-counter"><i/> LIVE</span></div><div className="feed-tabs"><button className={tab === 'live' ? 'selected' : ''} onClick={() => setTab('live')}>Commentary</button><button onClick={() => setTab('predictions')}>Predictions</button><button onClick={() => setTab('chat')}>Fan zone</button></div>
          {tab === 'live' && <><div className="over-strip"><span>RECENT DELIVERIES</span><div className="ball-chips">{recentBalls.slice(0, 8).reverse().map((b, i) => <span key={`${b.seq}-${i}`} className={`ball-chip ${b.wicket ? 'wicket' : b.runs === 4 || b.runs === 6 ? 'boundary' : ''}`}>{b.wicket ? 'W' : b.runs}</span>)}</div></div><div className="commentary-list">{currentInningsBalls.slice(-18).reverse().map((b) => <article className="commentary-item" key={b.seq}><div className="delivery-marker"><span>{b.over + 1}.{b.ball}</span><i className={b.wicket ? 'marker-wicket' : b.runs === 4 || b.runs === 6 ? 'marker-boundary' : ''}>{b.wicket ? 'W' : b.runs}</i></div><div className="delivery-copy"><div className="delivery-meta"><b>{b.bowler || 'Bowler'}</b><span>to</span><b>{b.batsman || 'Batter'}</b><small>#{b.seq}</small></div><p>{b.commentary || (b.wicket ? 'Wicket! A breakthrough in the innings.' : b.runs === 6 ? 'That is launched over the boundary for six!' : b.runs === 4 ? 'Timed beautifully and races away for four.' : `${b.runs} run${b.runs === 1 ? '' : 's'} from the delivery.`)}</p></div><span className={`run-pill ${b.wicket ? 'pill-wicket' : b.runs >= 4 ? 'pill-boundary' : ''}`}>{b.wicket ? 'W' : b.runs}</span></article>)}{!currentInningsBalls.length && <div className="empty-state">{loading ? 'Loading live match...' : 'Waiting for the first delivery...'}</div>}</div></>}
          {tab === 'predictions' && <div className="embedded-panel"><div className="feature-icon"><Trophy/></div><h3>Predict the next over</h3><p>Pick the total runs you think will be scored in the upcoming over.</p><form onSubmit={submitPrediction}><div className="choice-grid">{['0-5','6-10','11+'].map(v => <button type="button" key={v} onClick={() => setPredictionBucket(v)} className={predictionBucket === v ? 'choice active-choice' : 'choice'}>{v}<small>runs</small></button>)}</div><button className="primary-btn" disabled={predictionBusy}>{predictionBusy ? 'Submitting...' : 'Submit prediction'} <ChevronRight size={16}/></button></form>{predictionInfo && <p className="form-feedback">{predictionInfo}</p>}<p className="muted-note">Sign in required. Predictions close when the target over starts.</p></div>}
          {tab === 'chat' && <div className="chat-area"><div className="chat-messages">{messages.map((m, i) => <div className="chat-message" key={m.id || m._id || i}><span className="avatar">{(m.userName || 'F').slice(0,1).toUpperCase()}</span><div><b>{m.userName || 'Fan'}</b><p>{m.text}</p></div></div>)}{!messages.length && <div className="empty-state">No messages yet. Start the conversation!</div>}<div ref={chatEndRef}/></div><form className="chat-form" onSubmit={sendChat}><input value={chatText} onChange={e => setChatText(e.target.value)} placeholder={token ? 'Share your match reaction...' : 'Sign in to chat'} maxLength={500}/><button disabled={chatBusy || !chatText.trim()}><Send size={17}/></button></form><small className="muted-note">Community messages are checked by AI moderation.</small></div>}
        </section>
        <aside className="side-column"><section className="panel mini-panel"><div className="section-header"><div><span className="section-kicker">YOUR CALL</span><h2>Over prediction</h2></div><Zap size={18} className="gold-icon"/></div><p className="side-description">Can you read the game? Predict the next over's run total.</p><div className="mini-options">{['0-5','6-10','11+'].map(v => <button key={v} className={predictionBucket === v ? 'mini-option chosen' : 'mini-option'} onClick={() => {setPredictionBucket(v);setTab('predictions');}}>{v}</button>)}</div><button className="text-action" onClick={() => setTab('predictions')}>Make a prediction <ChevronRight size={15}/></button></section>
          <section className="panel mini-panel leaderboard"><div className="section-header"><div><span className="section-kicker">FAN RANKINGS</span><h2>Leaderboard</h2></div><Crown size={18} className="gold-icon"/></div>{leaderboard.length ? leaderboard.slice(0,5).map((entry, i) => <div className="leader-row" key={entry.userId || entry._id || i}><span className={`rank rank-${i+1}`}>{i+1}</span><b>{entry.userName || entry.name || 'Fan'}</b><strong>{entry.points ?? entry.score ?? 0}<small> pts</small></strong></div>) : <div className="leader-empty"><Trophy size={21}/><span>Leaderboard appears as predictions are scored.</span></div>}<button className="text-action" onClick={loadLeaderboard}>Refresh leaderboard <ArrowDown size={14}/></button></section>
          <section className="security-note"><ShieldCheck size={17}/><p><b>Play fair. Keep it fun.</b><br/>AI moderation helps keep the fan zone welcoming.</p></section>
        </aside>
      </div>
      <footer className="footer"><span>© 2026 KRIKBUZZ LIVE</span><span><CircleHelp size={13}/> Built for cricket fans, powered by real-time data.</span><span>API · {API_URL}</span></footer>
    </main>

    {showAuth && <div className="modal-backdrop" onClick={() => setShowAuth(false)}><div className="auth-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setShowAuth(false)}>×</button><div className="ai-icon"><UserRound size={19}/></div><span className="section-kicker">WELCOME TO THE FAN ZONE</span><h2>{authMode === 'login' ? 'Sign in to Krikbuzz' : 'Create your account'}</h2><p>Join the live match conversation and make predictions.</p><div className="auth-switch"><button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Login</button><button className={authMode === 'signup' ? 'active' : ''} onClick={() => setAuthMode('signup')}>Sign up</button></div><form onSubmit={submitAuth} className="auth-form">{authMode === 'signup' && <label>Name<input value={name} onChange={e => setName(e.target.value)} required placeholder="Your name"/></label>}<label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters"/></label>{authError && <p className="form-error">{authError}</p>}<button className="primary-btn" disabled={authBusy}>{authBusy ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'} <ChevronRight size={16}/></button></form><small className="muted-note">Uses your existing Krikbuzz backend authentication.</small></div></div>}
    <div className="mobile-nav"><button className={tab === 'live' ? 'active' : ''} onClick={() => setTab('live')}><Activity/>Live</button><button className={tab === 'predictions' ? 'active' : ''} onClick={() => setTab('predictions')}><Trophy/>Predict</button><button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}><MessageCircle/>Fan zone</button></div>
  </div>;
}

export default App;
