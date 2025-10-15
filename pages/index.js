
import { useEffect, useMemo, useState } from 'react';

const YEARS = [
  "Year 1","Year 2","Year 3","Year 4","Year 5","Year 6",
  "Year 7","Year 8","Year 9","Year 10","Year 11","Year 12",
];
const SUBJECTS = {
  English: [
    "Basics of Language",
    "Art of Reading and Writing",
    "Understanding Texts",
    "Communicating Texts",
  ],
  Maths: [
    "Number Basics",
    "Working with Shapes and Measurement",
    "Statistics and Probability",
    "Mathematical Problem Solving",
  ],
};

const STARTER_CURRICULUM = (() => {
  const base = {};
  for (const y of YEARS) {
    base[y] = {};
    for (const subject of Object.keys(SUBJECTS)) {
      base[y][subject] = {};
      for (const strand of SUBJECTS[subject]) {
        base[y][subject][strand] = {};
        for (let n = 1; n <= 10; n++) {
          base[y][subject][strand][n] = {
            topic: `Lesson ${n} – ${subject} • ${strand}`,
            templates: [
              "{name} engaged well during {topic} and demonstrated growing confidence.",
              "In {topic}, {name} made solid progress. Continued practice at home will help mastery.",
              "{name} showed great effort in {topic}. We'll keep building accuracy and speed next week.",
            ],
          };
        }
      }
    }
  }
  return base;
})();

// Note: old builds used 'st_contacts_v2'. We intentionally move to v3 to avoid stale demo data.
const CONTACTS_KEY = 'st_contacts_v3';
const CSV_LOCAL_KEY = 'st_contacts_csv_url';

function useLocalStorage(key, initial) {
  const isBrowser = typeof window !== 'undefined';
  const [val, setVal] = useState(() => {
    if (!isBrowser) return initial;
    try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) : initial; } catch { return initial; }
  });
  useEffect(() => { if (isBrowser) { try { window.localStorage.setItem(key, JSON.stringify(val)); } catch {} } }, [key, val, isBrowser]);
  return [val, setVal];
}

function getPublicEnv(name, fallback = "") {
  let val = "";
  if (typeof process !== "undefined" && process.env && process.env[name]) val = process.env[name];
  if (!val && typeof window !== "undefined" && window.__ENV__ && window.__ENV__[name]) val = window.__ENV__[name];
  return val || fallback;
}

function withBust(url) {
  if (!url) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}cb=${Date.now()}`;
}

function parseCSV(text) {
  const lines = text.replace(/\r\n|\r|\n/g, "\n").split("\n").filter(Boolean);
  if (!lines.length) return [];
  const split = (line) => {
    const out = []; let cur = ""; let q = false;
    for (let i=0;i<line.length;i++) {
      const ch = line[i];
      if (ch === '"') { q = !q; continue; }
      if (ch === ',' && !q) { out.push(cur); cur = ""; continue; }
      cur += ch;
    }
    out.push(cur);
    return out.map(s => s.trim());
  };
  const headers = split(lines[0]);
  return lines.slice(1).map(line => {
    const cells = split(line);
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (cells[i] ?? "").trim(); });
    return obj;
  });
}

function buildContactsFromRows(rows) {
  return rows.map(r => ({
    id: r.id || `s_${Math.random().toString(36).slice(2,8)}`,
    firstName: r.firstName || '',
    lastName: r.lastName || '',
    parentName: r.parentName || '',
    parentEmail: r.parentEmail || '',
    years: (r.years || '').split(/[|,]/).map(s => s.trim()).filter(Boolean),
  })).filter(c => c.firstName && c.parentEmail);
}

function buildCurriculumFromRows(rows) {
  const out = {};
  for (const r of rows) {
    const year = r.year?.trim();
    const subject = r.subject?.trim();
    const strand = r.strand?.trim();
    const lesson = Number(r.lesson || r.lessonNumber || 1);
    if (!year || !subject || !strand || !lesson) continue;
    out[year] = out[year] || {};
    out[year][subject] = out[year][subject] || {};
    out[year][subject][strand] = out[year][subject][strand] || {};
    out[year][subject][strand][lesson] = {
      topic: (r.topic || `Lesson ${lesson} – ${subject} • ${strand}`).trim(),
      templates: [r.template1 || '', r.template2 || '', r.template3 || ''],
    };
  }
  return out;
}

function replaceTokens(t, { name, topic }) {
  return (t || '').replaceAll('{name}', name).replaceAll('{topic}', topic);
}

export default function Home() {
  // Prefer remote list if a CSV link exists (remembered or env)
  const envUrl = getPublicEnv('NEXT_PUBLIC_CONTACTS_CSV_URL', '');
  const savedOverride = (typeof window !== 'undefined' && window.localStorage.getItem(CSV_LOCAL_KEY)) || '';
  const preferRemote = Boolean(savedOverride || envUrl);

  // Force a new storage key so old demo data can't leak in
  const initialContacts = preferRemote ? [] : [];
  const [contacts, setContacts] = useLocalStorage(CONTACTS_KEY, initialContacts);
  const [curriculum, setCurriculum] = useLocalStorage('st_curriculum_v2', STARTER_CURRICULUM);
  const [remoteInfo, setRemoteInfo] = useState(preferRemote ? 'Loading contacts from Google Sheets…' : 'No sheet configured yet. Paste a CSV link on the Contacts tab.');

  const [sheetUrl, setSheetUrl] = useState(savedOverride || envUrl);
  const [remember, setRemember] = useState(Boolean(savedOverride));
  const refreshMs = Number(getPublicEnv('NEXT_PUBLIC_SHEET_REFRESH_MS', '0'));

  const [tab, setTab] = useState('feedback');
  const [sel, setSel] = useLocalStorage('st_selection_v2', { studentId:'', year:'', subject:'', strand:'', lesson:1 });
  const [topic, setTopic] = useState('');
  const [templates, setTemplates] = useState(['','','']);
  const [chosen, setChosen] = useState(null);
  const [custom, setCustom] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  // Load from sheet(s) on open
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const effective = (typeof window !== 'undefined' && window.localStorage.getItem(CSV_LOCAL_KEY)) || envUrl || '';
        let loadedAny = false;

        if (effective) {
          const t = await fetch(withBust(effective), { cache: 'no-store' }).then(r => r.text());
          const rows = parseCSV(t);
          const data = buildContactsFromRows(rows);
          if (!cancelled && data.length) {
            setContacts(data);
            setSheetUrl(effective);
            loadedAny = true;
          }
        }

        const kURL = getPublicEnv('NEXT_PUBLIC_CURRICULUM_CSV_URL', '');
        if (kURL) {
          const t2 = await fetch(withBust(kURL), { cache: 'no-store' }).then(r => r.text());
          const rows2 = parseCSV(t2);
          const data2 = buildCurriculumFromRows(rows2);
          if (!cancelled && Object.keys(data2).length) {
            setCurriculum(data2);
            loadedAny = true;
          }
        }

        if (!cancelled && loadedAny) {
          setRemoteInfo(`Using Google Sheets (read at ${new Date().toLocaleString()})`);
        } else if (!cancelled && preferRemote) {
          setRemoteInfo('No contacts found in Google Sheet.');
        }
      } catch (e) {
        if (!cancelled) setRemoteInfo('Failed to load Google Sheet (check the CSV link).');
      }
    }
    load();
    return () => { cancelled = true; };
  }, [envUrl, preferRemote, setContacts, setCurriculum]);

  // Optional auto-refresh
  useEffect(() => {
    if (!refreshMs) return;
    const id = setInterval(async () => {
      try {
        const effective = (typeof window !== 'undefined' && window.localStorage.getItem(CSV_LOCAL_KEY)) || envUrl || '';
        if (!effective) return;
        const t = await fetch(withBust(effective), { cache: 'no-store' }).then(r => r.text());
        const rows = parseCSV(t);
        const data = buildContactsFromRows(rows);
        if (data.length) {
          setContacts(data);
          setRemoteInfo(`Using Google Sheets (read at ${new Date().toLocaleString()})`);
        }
      } catch {}
    }, refreshMs);
    return () => clearInterval(id);
  }, [refreshMs, envUrl]);

  const student = useMemo(() => contacts.find(s => s.id === sel.studentId) || null, [contacts, sel.studentId]);

  const lessonRec = useMemo(() => {
    if (!sel.year || !sel.subject || !sel.strand || !sel.lesson) return null;
    return curriculum?.[sel.year]?.[sel.subject]?.[sel.strand]?.[sel.lesson] || null;
  }, [curriculum, sel.year, sel.subject, sel.strand, sel.lesson]);

  useEffect(() => {
    if (lessonRec) {
      setTopic(lessonRec.topic || '');
      setTemplates([0,1,2].map(i => lessonRec.templates?.[i] || ''));
    } else {
      setTopic(''); setTemplates(['','','']);
    }
    setChosen(null); setCustom(''); setSent(false); setError('');
  }, [lessonRec, sel.year, sel.subject, sel.strand, sel.lesson]);

  const options = useMemo(() => {
    if (!student || !topic) return ['','',''];
    return templates.map(t => replaceTokens(t, { name: student.firstName, topic }));
  }, [templates, student, topic]);

  const canSend = Boolean(student && sel.year && sel.subject && sel.strand && sel.lesson && (custom.trim() || (chosen !== null && options[chosen])));

  async function handleSend() {
    if (!canSend) return;
    setSending(true); setError('');
    try {
      const message = custom.trim() || options[chosen] || '';
      const body = {
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName || ''}`.trim(),
        parentName: student.parentName,
        parentEmail: student.parentEmail,
        yearLevel: sel.year,
        subject: sel.subject,
        topic: sel.strand,
        lesson: `Lesson ${sel.lesson}`,
        message,
      };
      const res = await fetch('/api/send-feedback', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`Send failed (${res.status}) ${t}`);
      }
      setSent(true);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setSending(false);
    }
  }

  // Contacts admin
  const [newC, setNewC] = useState({ firstName:'', lastName:'', parentName:'', parentEmail:'', years:'' });

  function mergeContacts(prev, incoming) {
    const byKey = {};
    for (const c of prev) byKey[(c.id || (c.firstName+'|'+c.parentEmail)).toLowerCase()] = c;
    for (const c of incoming) {
      const key = (c.id || (c.firstName+'|'+c.parentEmail)).toLowerCase();
      byKey[key] = { ...(byKey[key] || {}), ...c };
    }
    return Object.values(byKey);
  }

  async function importContacts(replace=false) {
    try {
      const url = sheetUrl.trim();
      if (!url) { alert('Please paste a Google Sheets CSV URL.'); return; }
      const text = await fetch(withBust(url), { cache:'no-store' }).then(r => r.text());
      const rows = parseCSV(text);
      const data = buildContactsFromRows(rows);
      if (!data.length) { alert('No contacts found in CSV.'); return; }
      setContacts(prev => replace ? data : mergeContacts(prev, data));
      if (remember && typeof window !== 'undefined') {
        window.localStorage.setItem(CSV_LOCAL_KEY, url);
      }
      alert(replace ? 'Contacts replaced from Google Sheet.' : 'Contacts merged from Google Sheet.');
    } catch (e) {
      alert('Failed to import: ' + (e.message || e));
    }
  }

  function addContact() {
    if (!newC.firstName || !newC.parentEmail) { alert('First name and parent email are required.'); return; }
    const id = 's' + Date.now();
    const years = (newC.years || '').split(',').map(s => s.trim()).filter(Boolean);
    setContacts(prev => [...prev, { id, firstName:newC.firstName, lastName:newC.lastName, parentName:newC.parentName, parentEmail:newC.parentEmail, years }]);
    setNewC({ firstName:'', lastName:'', parentName:'', parentEmail:'', years:'' });
  }

  function updateField(id, field, value) { setContacts(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c)); }
  function removeContact(id) { if (confirm('Remove this contact?')) setContacts(prev => prev.filter(c => c.id !== id)); }

  async function logout() { try { await fetch('/api/logout', { method:'POST' }); window.location.href = '/login'; } catch {} }

  return (
    <div className="container">
      <div className="header">
        <div className="brand">
          <img src="/logo.svg?v=10" alt="Success Tutoring" onError={(e)=>{e.currentTarget.src='/logo.png';}}/>
          <h2>Lesson Feedback</h2>
        </div>
        <div className="flex">
          <button className={tab==='feedback'?'primary':''} onClick={()=>setTab('feedback')}>Feedback</button>
          <button className={tab==='contacts'?'primary':''} onClick={()=>setTab('contacts')}>Contacts</button>
          <button onClick={logout} className="secondary">Logout</button>
        </div>
      </div>

      {remoteInfo && <div className={preferRemote ? 'info' : 'warn'}>{remoteInfo}</div>}

      {tab === 'contacts' ? (
        <>
          <div className="card">
            <h3>Google Sheets Import</h3>
            <div className="row">
              <div className="col-12">
                <label>Published CSV URL</label>
                <input value={sheetUrl} onChange={e=>setSheetUrl(e.target.value)} placeholder="https://docs.google.com/.../export?format=csv&gid=0" />
              </div>
            </div>
            <div className="flex" style={{ gap: 12, alignItems: 'center', marginTop: 8 }}>
              <label className="small">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => {
                    setRemember(e.target.checked);
                    if (!e.target.checked && typeof window !== 'undefined') {
                      window.localStorage.removeItem(CSV_LOCAL_KEY);
                      setSheetUrl(envUrl || '');
                    }
                  }}
                /> Remember this link on this device
              </label>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (typeof window !== 'undefined') window.localStorage.removeItem(CSV_LOCAL_KEY);
                  setRemember(false);
                  setSheetUrl(envUrl || '');
                  alert('Reset to the environment link.');
                }}
              >
                Reset to env link
              </button>
            </div>
            <div className="flex right" style={{marginTop:8}}>
              <button onClick={()=>importContacts(false)} className="secondary">Merge from Sheet</button>
              <button onClick={()=>importContacts(true)} className="primary">Replace from Sheet</button>
            </div>
            <div className="small">Tip: Use the <code>export?format=csv&gid=...</code> link for the freshest data. Optional auto-refresh via <code>NEXT_PUBLIC_SHEET_REFRESH_MS</code>.</div>
          </div>

          <div className="card">
            <h3>Add a Contact</h3>
            <div className="row">
              <div className="col-3"><label>First name *</label><input value={newC.firstName} onChange={e=>setNewC({...newC, firstName:e.target.value})} /></div>
              <div className="col-3"><label>Last name</label><input value={newC.lastName} onChange={e=>setNewC({...newC, lastName:e.target.value})} /></div>
              <div className="col-3"><label>Parent name</label><input value={newC.parentName} onChange={e=>setNewC({...newC, parentName:e.target.value})} /></div>
              <div className="col-3"><label>Parent email *</label><input value={newC.parentEmail} onChange={e=>setNewC({...newC, parentEmail:e.target.value})} /></div>
              <div className="col-12"><label>Years (comma separated)</label><input value={newC.years} onChange={e=>setNewC({...newC, years:e.target.value})} placeholder="e.g. Year 5, Year 6" /></div>
            </div>
            <div className="flex right" style={{marginTop:8}}>
              <button className="primary" onClick={addContact}>Add contact</button>
            </div>
          </div>

          <div className="card">
            <h3>All Contacts</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>First</th><th>Last</th><th>Parent</th><th>Email</th><th>Years</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map(c => (
                  <tr key={c.id}>
                    <td><input value={c.firstName} onChange={e=>updateField(c.id,'firstName',e.target.value)} /></td>
                    <td><input value={c.lastName || ''} onChange={e=>updateField(c.id,'lastName',e.target.value)} /></td>
                    <td><input value={c.parentName || ''} onChange={e=>updateField(c.id,'parentName',e.target.value)} /></td>
                    <td><input value={c.parentEmail || ''} onChange={e=>updateField(c.id,'parentEmail',e.target.value)} /></td>
                    <td><input value={(Array.isArray(c.years)?c.years.join(', '):c.years)||''} onChange={e=>updateField(c.id,'years', e.target.value.split(',').map(s=>s.trim()).filter(Boolean))} /></td>
                    <td><button onClick={()=>removeContact(c.id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="grid-6">
            <div className="badge">1) Student</div>
            <div className="badge">2) Year</div>
            <div className="badge">3) Subject</div>
            <div className="badge">4) Strand</div>
            <div className="badge">5) Lesson</div>
            <div className="badge">6) Feedback</div>
          </div>

          <div className="card" style={{marginTop:12}}>
            <div className="row">
              <div className="col-8">
                <label>Student</label>
                <select value={sel.studentId} onChange={e=>setSel({...sel, studentId:e.target.value})}>
                  <option value="">Choose a student</option>
                  {contacts.map(s => <option key={s.id} value={s.id}>{s.firstName} {s.lastName || ''}</option>)}
                </select>
              </div>
              <div className="col-4">
                <label>Parent Email</label>
                <input value={contacts.find(s=>s.id===sel.studentId)?.parentEmail || ''} readOnly />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row">
              <div className="col-4">
                <label>Year level</label>
                <select value={sel.year} onChange={e=>setSel({...sel, year:e.target.value})}>
                  <option value="">Choose a year</option>
                  {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
                <div className="small">Lesson 1–10 can be different per year.</div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row">
              <div className="col-4">
                <label>Subject</label>
                <select value={sel.subject} onChange={e=>setSel({...sel, subject:e.target.value, strand:''})}>
                  <option value="">Choose subject</option>
                  {Object.keys(SUBJECTS).map(sub => <option key={sub} value={sub}>{sub}</option>)}
                </select>
              </div>
              <div className="col-8 small" style={{display:'flex',alignItems:'end'}}>We’re focusing on English and Maths for now.</div>
            </div>
          </div>

          <div className="card">
            <div className="row">
              <div className="col-4">
                <label>Strand</label>
                <select value={sel.strand} onChange={e=>setSel({...sel, strand:e.target.value})} disabled={!sel.subject}>
                  <option value="">{sel.subject ? 'Choose a strand' : 'Select subject first'}</option>
                  {sel.subject && SUBJECTS[sel.subject].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="col-8 small" style={{display:'flex',alignItems:'end'}}>Each strand has Lessons 1–10.</div>
            </div>
          </div>

          <div className="card">
            <div className="row">
              <div className="col-4">
                <label>Lesson</label>
                <select value={String(sel.lesson)} onChange={e=>setSel({...sel, lesson:Number(e.target.value)})} disabled={!sel.strand}>
                  <option value="">{sel.strand ? 'Choose a lesson (1–10)' : 'Select strand first'}</option>
                  {Array.from({length:10},(_,i)=>i+1).map(n => <option key={n} value={String(n)}>{`Lesson ${n}`}</option>)}
                </select>
              </div>
              <div className="col-8">
                <label>Lesson Topic / Title</label>
                <input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="e.g. Measuring angles with a protractor" />
                <div className="small">Editable per year + strand + lesson.</div>
              </div>
            </div>
          </div>

          <div className="card">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <h3>Feedback (3 options)</h3>
            </div>
            <div className="row">
              {[0,1,2].map(i => (
                <div key={i} className="col-4">
                  <textarea rows={8} value={templates[i]} onChange={e=>{ const cp=[...templates]; cp[i]=e.target.value; setTemplates(cp); }} />
                  <div style={{marginTop:8}}>
                    <button className={chosen===i?'primary':''} onClick={()=>setChosen(i)} disabled={!options[i]?.trim()}>Use this</button>
                  </div>
                </div>
              ))}
            </div>
            <div>
              <label>Custom feedback</label>
              <textarea rows={5} value={custom} onChange={e=>setCustom(e.target.value)} placeholder="Type your own feedback (this overrides template if filled)"/>
            </div>
            <div style={{display:'flex',gap:12,alignItems:'center',marginTop:10}}>
              <button className="primary" onClick={handleSend} disabled={!canSend || sending}>{sending ? 'Sending…' : 'Send to Parent'}</button>
              {sent && <span style={{color:'var(--ok)'}}>Email sent!</span>}
              {error && <span style={{color:'var(--bad)'}}>{error}</span>}
            </div>
          </div>

          <div className="card">
            <div className="small">Email Preview</div>
            <div className="small">To: {contacts.find(s=>s.id===sel.studentId)?.parentName || 'Parent'} &lt;{contacts.find(s=>s.id===sel.studentId)?.parentEmail || ''}&gt;</div>
            <div className="small">Subject: {contacts.find(s=>s.id===sel.studentId) ? `${contacts.find(s=>s.id===sel.studentId).firstName} – ${sel.subject || 'Subject'} • ${sel.strand || 'Strand'} • Lesson ${sel.lesson || '#'}` : 'Lesson Feedback'}</div>
            <hr/>
            <p>Hi {contacts.find(s=>s.id===sel.studentId)?.parentName || 'Parent'},</p>
            <p>{(custom.trim() || (chosen!==null ? options[chosen] : '') ) || '(Feedback will appear here once selected/typed)'}</p>
            <p>Kind regards,<br/>Success Tutoring Parramatta</p>
          </div>
        </>
      )}

      <div className="small" style={{textAlign:'center',marginTop:16}}>© {new Date().getFullYear()} Success Tutoring Parramatta • Prototype</div>
    </div>
  );
}
