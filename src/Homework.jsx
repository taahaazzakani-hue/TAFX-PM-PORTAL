import React, { useEffect, useState, useRef } from 'react';
import { call, callGates, callHwSubmit, uploadImage, pickImages } from './api';

// Keep in step with LV_LABEL in Admin.jsx. 'advanced' is the TAFX Advanced
// Course; 'advanced2' is the final PM tier, renamed Scalping Model Mentorship.
const LEVEL_LABEL = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'TAFX Advanced Course',
  advanced2: 'Scalping Model Mentorship',
  tas: 'TA Scalping Model',
  original: 'TAFX Original',
  '1v1': '1v1',
};
const lvLabel = (l) => LEVEL_LABEL[l] || l;

export default function Homework({ user }) {
  const [data, setData] = useState(null);
  const [active, setActive] = useState(null);

  const load = () => call('homework_list', { user_id: user.id }).then(setData);
  useEffect(() => { load(); }, []);

  if (!data) return <div className="spinner" />;
  if (!data.levels?.length) {
    return <div className="empty"><div className="big serif">No level access yet</div><div>Homework appears here once your mentor assigns you a stage.</div></div>;
  }
  if (!data.homework.length) {
    return <div className="empty"><div className="big serif">No homework yet</div><div>Nothing assigned for your stage{data.levels.length > 1 ? 's' : ''} right now.</div></div>;
  }

  const subFor = (hwId) => data.submissions.find((s) => s.homework_id === hwId);

  return (
    <div>
      <p style={{ color: 'var(--ink-soft)', fontSize: 13, marginBottom: 18 }}>
        You see homework only for the stage(s) you have access to: <b>{data.levels.map((l) => lvLabel(l)).join(', ')}</b>.
      </p>
      {data.homework.map((hw) => {
        const sub = subFor(hw.id);
        return (
          <div className="card" key={hw.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="status-tag s-approved" style={{ textTransform: 'capitalize' }}>{lvLabel(hw.level)}</span>
              {hw.due_date ? (() => {
                const over = Date.now() > Number(hw.due_date);
                return (
                  <span style={{ fontSize: 12, color: over ? 'var(--red)' : 'var(--ink-faint)' }}>
                    {over ? 'Closed ' : 'Due '}
                    {new Date(Number(hw.due_date)).toLocaleString([], {
                      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                );
              })() : null}
              {sub && (
                <span className={`status-tag ${sub.status === 'approved' ? 's-approved' : 's-pending'}`} style={{ marginLeft: 'auto' }}>
                  {sub.status === 'approved' ? 'Marked' : sub.status === 'returned' ? 'Sent back' : 'Submitted'}
                </span>
              )}
            </div>
            <h3 style={{ marginTop: 10 }}>{hw.title}</h3>
            {hw.body && <p style={{ color: 'var(--ink-soft)', fontSize: 14, whiteSpace: 'pre-wrap', marginTop: 6 }}>{hw.body}</p>}
            {hw.pdf_url && <a className="resource-card" href={hw.pdf_url} target="_blank" rel="noreferrer"><div className="ico">PDF</div><div><div className="rn">{hw.pdf_name || 'Attached PDF'}</div><div className="rs">Tap to open</div></div></a>}
            {(hw.images || []).length > 0 && (
              <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                {hw.images.map((img, i) => (
                  <a key={i} href={img.url} target="_blank" rel="noreferrer"
                    title={img.name || 'Open full size'}
                    style={{ display: 'block', border: '1px solid var(--line)', borderRadius: 10, overflow: 'hidden', lineHeight: 0 }}>
                    <img src={img.url} alt={img.name || 'Homework image'}
                      style={{ width: 200, height: 132, objectFit: 'cover', display: 'block' }} />
                  </a>
                ))}
              </div>
            )}
            {sub && sub.late && (
              <div className="notice" style={{ marginTop: 14, borderLeft: '3px solid var(--red)' }}>
                <b>Submitted late — scored 0.</b>
                <div style={{ marginTop: 4 }}>It still counts as done, and your mentor can change the mark.</div>
              </div>
            )}
            {!sub && hw.due_date && Date.now() > Number(hw.due_date) && (
              <div className="notice" style={{ marginTop: 14, borderLeft: '3px solid var(--red)' }}>
                <b>The deadline has passed.</b>
                <div style={{ marginTop: 4 }}>You can still submit, but it will be scored 0.</div>
              </div>
            )}
            {sub && sub.status === 'returned' && (
              <div className="notice" style={{ marginTop: 14, borderLeft: '3px solid var(--gold)' }}>
                <b>Sent back \u2014 please redo this.</b>
                {sub.admin_comment && <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{sub.admin_comment}</div>}
              </div>
            )}
            {sub && sub.status === 'approved' && (
              <div className="notice info" style={{ marginTop: 14 }}>
                <b>\u2713 Marked{sub.grade ? ` \u00b7 ${sub.grade}` : ''}</b>
                {sub.admin_comment && <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{sub.admin_comment}</div>}
              </div>
            )}
            {!sub || sub.status === 'returned' ? (
              <button className="btn" style={{ width: 'auto', padding: '10px 18px', marginTop: 14 }} onClick={() => setActive(hw)}>
                {sub && sub.status === 'returned' ? 'Submit again' : 'Submit homework'}
              </button>
            ) : (
              <div style={{ marginTop: 14, fontSize: 13, color: 'var(--ink-soft)' }}>✓ Submitted {new Date(Number(sub.submitted_at)).toLocaleDateString()}</div>
            )}
          </div>
        );
      })}
      {active && <SubmitModal hw={active} user={user} onClose={() => setActive(null)} onDone={() => { setActive(null); load(); }} />}
    </div>
  );
}

function SubmitModal({ hw, user, onClose, onDone }) {
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [images, setImages] = useState([]);
  const [upBusy, setUpBusy] = useState(false);
  const [err, setErr] = useState('');
  const picker = useRef(null);
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState(undefined);   // journal-backed homework, if any

  // Journal-backed levels prove the work from the journal itself, so there is
  // nothing to paste a link to — the count is read live from their entries.
  useEffect(() => {
    callGates('gate_state', { user_id: user.id, level: hw.level })
      .then((d) => setGate(d?.gated ? d : null))
      .catch(() => setGate(null));
  }, [hw.level]);

  const journalBacked = !!gate;
  const logged = gate?.backtests_logged || 0;
  const required = gate?.required || 0;
  const short = journalBacked && logged < required;

  // Most of these tasks ask for a drawn or marked-up chart, so the picture
  // is the homework — not a nice-to-have beside it.
  async function addImages(files) {
    const { ok, skipped } = pickImages(files);
    if (!ok.length) {
      setErr(skipped.length ? 'That file is not an image we can use. Try a JPEG or PNG.' : 'No file was chosen.');
      return;
    }
    setUpBusy(true); setErr('');
    try {
      const added = [];
      for (const file of ok) added.push({ url: await uploadImage(file, 'homework-submissions'), name: file.name });
      setImages((s) => [...s, ...added]);

    } catch (e) {
      setErr('That picture could not be uploaded. ' + String(e?.message || e));
    } finally {
      setUpBusy(false);
      if (picker.current) picker.current.value = '';
    }
  }

  async function submit() {
    setBusy(true); setErr('');
    try {
      await callHwSubmit('submit', {
        homework_id: hw.id, user_id: user.id, text, images,
        link: journalBacked ? `journal:${logged}/${required}` : link,
      });
      onDone();
    } catch (e) {
      setErr(String(e?.message || e));
    } finally { setBusy(false); }
  }

  if (gate === undefined) return <div className="modal-back"><div className="modal"><div className="spinner" /></div></div>;

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="serif">Submit: {hw.title}</h3>

        {journalBacked ? (
          <>
            <div className={short ? 'notice' : 'notice info'} style={{ marginBottom: 14 }}>
              <b>{logged} of {required}</b> TA Model backtests logged in your journal.
              {short
                ? ' You can still submit, but Taaha reviews the journal itself — finish the rest first if you can.'
                : ' Your journal entries are what gets reviewed — nothing to attach.'}
            </div>
            {(gate.weekends || []).length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                {gate.weekends.map((w) => (
                  <span key={w.n} className="status-tag" title={w.label} style={{
                    border: '1px solid var(--line)',
                    color: w.state === 'complete' ? 'var(--green)'
                      : w.state === 'missed' ? 'var(--red)'
                      : w.state === 'open' ? 'var(--gold)' : 'var(--ink-faint)',
                  }}>
                    {w.state === 'complete' ? '\u2713 ' : w.state === 'missed' ? '\u2717 ' : ''}W{w.n} {w.done}/{w.target}
                  </span>
                ))}
              </div>
            )}
          </>
        ) : null}

        <div className="field"><label>{journalBacked ? 'What did you learn? Where did the model give you trouble?' : 'Your answer / notes'}</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)}
            placeholder={journalBacked ? 'Tell your mentor what the backtests taught you\u2026' : 'Type your response\u2026'} />
        </div>

        <div className="field">
          <label>Pictures{journalBacked ? ' (optional)' : ''}</label>
          {images.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              {images.map((img, i) => (
                <div key={i} style={{ position: 'relative', border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', lineHeight: 0 }}>
                  <img src={img.url} alt={img.name || ''} style={{ width: 110, height: 74, objectFit: 'cover', display: 'block' }} />
                  <button type="button" className="mini-btn bad"
                    style={{ position: 'absolute', top: 4, right: 4, padding: '2px 7px', fontSize: 11 }}
                    onClick={() => setImages((s) => s.filter((_, n) => n !== i))}>✕</button>
                </div>
              ))}
            </div>
          )}
          <input ref={picker} type="file" accept="image/*" multiple style={{ display: 'none' }}
            onChange={(e) => addImages(e.target.files)} />
          <button type="button" className="mini-btn" disabled={upBusy} onClick={() => picker.current?.click()}>
            {upBusy ? 'Uploading…' : images.length ? '+ Add another picture' : '+ Attach a picture'}
          </button>
          <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 6 }}>
            Photograph or screenshot your work — your journal page, your marked-up chart.
          </div>
        </div>

        {err && <div className="notice err" style={{ marginBottom: 12 }}>{err}</div>}

        {!journalBacked && (
          <div className="field"><label>Link (optional — TradingView, Drive, etc.)</label>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://\u2026" />
          </div>
        )}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={submit}
            disabled={busy || (journalBacked ? !text.trim() : (!text && !link))}>
            {busy ? 'Submitting\u2026' : journalBacked ? 'Submit my journal' : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
}
