import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { analyse, type Prediction, type Source } from './api';
import { tools, advice, type Demo, type Mode } from './tools';
import examples from '../src/main/resources/examples.json';
import { classify } from './classify';
declare const STATIC_SPACE: boolean;
const standalone = typeof STATIC_SPACE !== 'undefined' && STATIC_SPACE;
import './style.css';

const paths = {
  check: 'M4 12l5 5L20 6',
  pulse: 'M2 12h5l3-9 4 18 3-9h5', code: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  book: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3', arrow: 'M4 12h16m-6-6 6 6-6 6',
  spark: 'M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4ZM19 2v6m-3-3h6',
  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
};
function Icon({name}: {name: keyof typeof paths}) {
  return <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]}/></svg>;
}

const modes = ['log','review','tests','docs'] as const;
function Portfolio({open}: {open: (mode: Mode) => void}) {
  return <article>
    <div className="hero">
      <div><small>MV / Senior Java engineer · Bengaluru</small>
        <h1>I build tools for<br/><em>Java teams.</em></h1>
        <p>As an acting technical lead, I work on manufacturing software and developer tools. I built DevMind AI to trace failures, review code and turn Java behaviour into test cases.</p>
        <button className="primary" onClick={() => open('log')}>Open workspace <Icon name="arrow"/></button>
      </div>
      <div className="console"><small>DevMind AI / {standalone ? 'Browser demos' : 'Live demos'}</small>
        {modes.map(key => <button key={key} onClick={() => open(key)}><Icon name={tools[key].icon}/>{tools[key].name}<Icon name="arrow"/></button>)}
      </div>
    </div>
    <div className="stats">{[['7 years','Software engineering'],['20+','MES implementations'],['5','Projects as acting tech lead']].map(([n,label]) => <div key={label}><strong>{n}</strong>{label}</div>)}</div>
    <h2>AI & automation projects</h2>
    <div className="projects">
      <section><small>01 / Applied ML</small><h3>DevMind AI</h3><p>I built a six-category log classifier in Java using 36 synthetic examples. It matched 18 of 18 synthetic holdout cases. That small test checks expected behaviour, not production accuracy.</p><button onClick={() => open('log')}>Try the classifier <Icon name="arrow"/></button></section>
      <section><small>02 / Developer tools</small><h3>Contextual AI assistance</h3><p>I integrated Qwen2.5 through Ollama into a version checker to explain release mismatches. DevMind demonstrates a related technique: retrieving relevant paragraphs and streaming an answer with sources.</p><button onClick={() => open('docs')}>Try document Q&A <Icon name="arrow"/></button></section>
      <section><small>03 / Backend engineering</small><h3>Java modernisation</h3><p>I helped move a Java 8 monolith to Java 21 and Spring Boot microservices using RabbitMQ, Docker and Kubernetes. I also automated version updates, builds and pull requests across repositories.</p><button onClick={() => open('review')}>Try Java review <Icon name="arrow"/></button></section>
    </div>
  </article>;
}

function Workspace({mode, cloud}: {mode: Mode; cloud: boolean}) {
  const sample = examples[mode];
  const browserLog = standalone && mode === 'log';
  const tool = browserLog ? {...tools.log, summary:'Classify a redacted stack trace entirely in your browser.'} : cloud ? {...tools[mode], demos: [sample], engine: mode === 'log' ? 'Naive Bayes' : 'Guided demo',
    summary: sample.hint, run: standalone ? 'Show example' : mode === 'docs' ? 'Ask about policy' : tools[mode].run} : tools[mode];
  const first: Demo = tool.demos[0];
  const [text, setText] = useState(first.text);
  const [question, setQuestion] = useState(first.question ?? '');
  const [prediction, setPrediction] = useState<Prediction>();
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pdf, setPdf] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const [request, setRequest] = useState<AbortController>();
  const output = useRef<HTMLDivElement>(null);
  const demo = tool.demos.find(d => d.text === text);
  function reset() {
    setPrediction(undefined); setAnswer(''); setSources([]); setError(''); setFallback(false);
  }
  function load(d: Demo) {
    reset(); setPdf(false); setText(d.text); setQuestion(d.question ?? '');
  }
  async function readPdf(file: File) {
    reset(); setUploading(true);
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('Use a PDF up to 2 MB.');
      const body = new FormData();
      body.append('file', file, 'document.pdf');
      const result = await fetch('/api/pdf', {method: 'POST', body});
      if (result.status === 413) throw Error('Use a PDF up to 2 MB, 20 pages and 30,000 characters.');
      if (result.status === 429) throw Error('Another PDF is being read. Please retry.');
      if (!result.ok) throw Error('Choose an unencrypted PDF with selectable text. Scans need OCR.');
      setText(await result.text()); setPdf(true); setQuestion('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF import failed.');
    } finally {setUploading(false);}
  }
  async function start(action: Mode | 'explain') {
    if (request || uploading) return;
    const controller = new AbortController();
    setRequest(controller); setError(''); setSources([]); setAnswer(''); setFallback(false);
    if (action !== 'explain') setPrediction(undefined);
    if (matchMedia('(max-width: 820px)').matches) output.current?.scrollIntoView({block: 'start'});
    try {
      if (standalone) {
        if (browserLog) setPrediction(await classify(text));
        else {setAnswer(sample.example); setFallback(true);}
        return;
      }
      if (cloud) {
        const res = await fetch('/api/demo/' + (action === 'log' ? 'classify' : mode), {
          method: 'POST', headers: {'X-DevMind-Demo': '1'}, signal: controller.signal
        });
        if (res.status === 429) throw Error('Request limit reached. Retry in one minute.');
        if (!res.ok) throw Error('Demo unavailable.');
        const data = await res.json();
        if (action === 'log' && typeof data?.category === 'string' && Array.isArray(data.evidence)
          && data.evidence.every((w: unknown) => typeof w === 'string')) setPrediction(data);
        else if (typeof data?.text === 'string' && typeof data.fallback === 'boolean') {
          setAnswer(data.text); setFallback(data.fallback);
        } else throw Error('Unexpected response.');
        return;
      }
      const result = await analyse(action, text, question, controller.signal, delta => setAnswer(a => a + delta));
      if (Array.isArray(result)) setSources(result);
      else setPrediction(result);
    } catch (e) {
      if (cloud && !controller.signal.aborted && action !== 'log') {
        setAnswer(sample.example); setFallback(true); return;
      }
      setError(controller.signal.aborted ? 'Stopped. The response may be incomplete.' :
        e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError) ? e.message : 'Connection interrupted. Check the local server.');
    } finally { setRequest(undefined); }
  }
  return <>
    <div className="intro"><div><h1>{tool.name}</h1><p>{tool.summary}</p></div><code>{tool.engine}</code></div>
    {cloud && !browserLog ? <div className="examples"><small>{sample.name}</small>{standalone ? 'Guided walkthrough · Prewritten answer, no live model.' : 'Fixed sample only · No personal inputs or uploads. AI requests may use Groq.'}</div> :
      <div className="examples"><small>Try a demo</small>{tool.demos.map(d => <button key={d.name} disabled={!!request || uploading} aria-pressed={d === demo} onClick={() => load(d)}>{d.name}</button>)}</div>}
    <div className="panes">
      <form onSubmit={e => {e.preventDefault(); void start(mode);}}>
        <div className="bar"><label htmlFor={mode}>{pdf ? 'PDF text' : tool.label}</label>
          {!cloud && mode === 'docs' && <><input type="file" hidden ref={upload} accept="application/pdf,.pdf" onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ''; if (file) void readPdf(file);
          }}/><button type="button" disabled={uploading || !!request} onClick={() => upload.current?.click()}>{uploading ? 'Reading…' : 'Upload PDF'}</button></>}
          {(!cloud || browserLog) && <button type="button" disabled={!!request || uploading} onClick={() => {reset(); setPdf(false); setText(''); setQuestion('');}}>Clear</button>}</div>
        <textarea id={mode} spellCheck={false} placeholder="Paste redacted input here…" value={text} maxLength={tool.limit} readOnly={(cloud && !browserLog) || !!request || uploading} onChange={e => {reset(); setText(e.target.value);}}/>
        {mode === 'docs' && <input aria-label="Question" placeholder="Ask a question…" value={question} readOnly={cloud || !!request || uploading} maxLength={400} onChange={e => {reset(); setQuestion(e.target.value);}}/>}
        <div className="bar"><span>{text.length.toLocaleString()} / {tool.limit.toLocaleString()}</span>
          <button className="primary" disabled={!!request || uploading || !text.trim() || (mode === 'docs' && !question.trim())}>{tool.run}<Icon name="arrow"/></button></div>
      </form>
      <div className="output" ref={output}>
        <div className="bar"><strong><Icon name="spark"/>Analysis</strong>
          {request && <button onClick={() => request.abort()}>Stop</button>}
          <span role="status">{request ? (answer ? 'Streaming' : 'Working…') : error ? 'Paused' : fallback ? 'Sample answer' : prediction || answer ? 'Complete' : 'Ready'}</span></div>
        {!prediction && !request && !error && !answer && <div className="empty">
          <svg viewBox="0 0 240 80" aria-hidden="true">{Array.from({length:41}, (_,i) => {
            const h = 2 + (32 - 1.55 * Math.abs(i-20)) * (.55 + .45 * Math.cos(i*1.9));
            return <path key={i} d={`M${i*5.8+4} ${40-h}v${2*h}`} stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>;
          })}</svg>
          <h2>{demo ? 'What to look for' : 'Ready for input'}</h2><p>{demo?.hint ?? 'Run the tool to inspect the result here.'}</p>
        </div>}
        {prediction && <div className="prediction"><small>Naive Bayes · predicted category</small><h2>{prediction.category}</h2><p>{advice[prediction.category]}</p>
          <div className="tags">{prediction.evidence.map(w => <code key={w}>{w}</code>)}</div>
          {!standalone && (text.length <= 8000 ? <button disabled={!!request} onClick={() => start('explain')}>{cloud ? 'Explain sample' : 'Explain with Qwen'} <Icon name="arrow"/></button> : <p>Shorten the log to 8,000 characters for AI explanation.</p>)}</div>}
        {request && !answer && <p className="loading">{mode === 'log' && !prediction ? 'Classifying…' : cloud ? 'Running demo…' : 'Waiting for local Qwen…'}</p>}
        {fallback && !standalone && <blockquote>Live AI is unavailable or at its limit. This is a prewritten example.</blockquote>}
        {cloud && !fallback && answer && <small>Generated by Groq</small>}
        {answer && <div className={mode === 'tests' ? 'answer java' : 'answer'}>{answer}</div>}
        {sources.map((s,i) => <blockquote key={i}><small>Paragraph {s.paragraph}</small>{s.passage}</blockquote>)}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  </>;
}

function App({cloud}: {cloud: boolean}) {
  const [mode, setMode] = useState<Mode>('log');
  const [portfolio, setPortfolio] = useState(true);
  function open(next: Mode) {setPortfolio(false); setMode(next); window.scrollTo(0, 0);}
  return <>
    <header><div className="wrap"><strong><i><Icon name="pulse"/></i>DevMind <b>AI</b></strong>
      <nav aria-label="Main"><button aria-pressed={!portfolio} onClick={() => setPortfolio(false)}><Icon name="grid"/>Workspace</button><button aria-pressed={portfolio} onClick={() => setPortfolio(true)}><Icon name="person"/>Portfolio</button></nav>
      <small>{cloud ? 'Public demo' : 'Local inference'}</small></div></header>
    <main className="wrap">
      {portfolio && <Portfolio open={open}/>}
      <div hidden={portfolio}>
        <nav aria-label="Tools">{modes.map(key => <button key={key} aria-pressed={key === mode} onClick={() => open(key)}><Icon name={tools[key].icon}/>{tools[key].name}</button>)}</nav>
        {modes.map(key => <div key={key} hidden={key !== mode}><Workspace mode={key} cloud={cloud}/></div>)}
      </div>
      <footer>{standalone ? <a href="https://github.com/Murali771995/devmind-ai">Source code & full Java workspace</a> : `Java 21 · React · ${cloud ? 'Guided demos' : 'Spring AI · Ollama'}`} <span>Verify AI suggestions before applying them.</span></footer>
    </main>
  </>;
}
const root = createRoot(document.getElementById('root')!);
if (standalone) root.render(<App cloud={true}/>);
else fetch('/api/mode', {cache: 'no-store'}).then(r => r.json()).then(data => {
  if (typeof data?.cloud !== 'boolean') throw Error();
  root.render(<App cloud={data.cloud}/>);
}).catch(() => root.render(<p role="alert">Could not load the workspace. Refresh to retry.</p>));
