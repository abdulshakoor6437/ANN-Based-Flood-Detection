import { useState, useEffect } from "react";

const KEY = "balance-records-v1";
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });

// ---- File storage (IndexedDB: handles large files, persists until deleted) ----
function openDB() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === "undefined") return rej(new Error("IndexedDB unavailable"));
    const r = indexedDB.open("balance-files", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idb(mode, fn) {
  const d = await openDB();
  return new Promise((res, rej) => {
    const t = d.transaction("files", mode);
    const out = fn(t.objectStore("files"));
    t.oncomplete = () => {
      d.close();
      res(out && out.result !== undefined ? out.result : undefined);
    };
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const fileSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

function load() {
  try {
    const s = localStorage.getItem(KEY);
    if (s) {
      const d = JSON.parse(s);
      if (d && d.people && d.tx) return d;
    }
  } catch (e) {}
  return { people: [], tx: [] };
}

export default function BalanceRecords() {
  const [db, setDb] = useState(load);
  const [person, setPerson] = useState({ name: "", acc: "", amount: "", date: today() });
  const [tx, setTx] = useState({ pid: "", type: "in", amount: "", date: today() });
  const [msg, setMsg] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  // Save to browser storage (silently ignored if unavailable)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
    } catch (e) {}
  }, [db]);

  const selectedPid = tx.pid || (db.people[0] && db.people[0].id) || "";

  const [files, setFiles] = useState([]);
  const [fileErr, setFileErr] = useState("");
  const [fPid, setFPid] = useState("");
  const filePid = fPid || selectedPid;

  useEffect(() => {
    idb("readonly", (s) => s.getAll())
      .then((r) => setFiles(r || []))
      .catch(() => setFileErr("File storage isn’t available in this browser."));
  }, []);

  const uploadFiles = async (e) => {
    const list = Array.from(e.target.files || []);
    e.target.value = "";
    if (!list.length) return;
    if (!filePid) return setFileErr("Add a person first.");
    try {
      const recs = list.map((f) => ({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        pid: filePid,
        name: f.name,
        type: f.type,
        size: f.size,
        date: today(),
        blob: f,
      }));
      await idb("readwrite", (s) => {
        recs.forEach((r) => s.put(r));
      });
      setFiles((fs) => [...fs, ...recs]);
      setFileErr("");
    } catch (err) {
      setFileErr("Couldn’t save the file. Storage may be full or unavailable.");
    }
  };

  const downloadFile = (f) => {
    const u = URL.createObjectURL(f.blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };

  const removeFile = async (id) => {
    if (confirmId !== id) {
      setConfirmId(id);
      setTimeout(() => setConfirmId((c) => (c === id ? null : c)), 3000);
      return;
    }
    try {
      await idb("readwrite", (s) => {
        s.delete(id);
      });
      setFiles((fs) => fs.filter((f) => f.id !== id));
      setFileErr("");
    } catch (err) {
      setFileErr("Couldn’t delete the file.");
    }
    setConfirmId(null);
  };

  const addPerson = () => {
    const name = person.name.trim();
    const acc = person.acc.trim();
    if (!name || !acc) return setMsg("Please enter a name and account number.");
    const amt = parseFloat(person.amount) || 0;
    setMsg("");
    setDb((d) => ({
      ...d,
      people: [
        ...d.people,
        { id: Date.now().toString(36), name, acc, total: amt, remaining: amt, date: person.date || today() },
      ],
    }));
    setPerson({ ...person, name: "", acc: "", amount: "" });
  };

  const addTx = () => {
    const amt = parseFloat(tx.amount);
    if (!selectedPid) return setMsg("Add a person first.");
    if (!(amt > 0)) return setMsg("Enter an amount greater than zero.");
    setMsg("");
    const date = tx.date || today();
    setDb((d) => ({
      people: d.people.map((p) =>
        p.id !== selectedPid
          ? p
          : tx.type === "in"
          ? { ...p, total: p.total + amt, remaining: p.remaining + amt, date }
          : { ...p, remaining: p.remaining - amt, date }
      ),
      tx: [...d.tx, { pid: selectedPid, type: tx.type, amount: amt, date }],
    }));
    setTx({ ...tx, amount: "" });
  };

  const del = (id) => {
    if (confirmId === id) {
      const ids = files.filter((f) => f.pid === id).map((f) => f.id);
      if (ids.length) {
        idb("readwrite", (s) => {
          ids.forEach((i) => s.delete(i));
        }).catch(() => {});
        setFiles((fs) => fs.filter((f) => f.pid !== id));
      }
      setDb((d) => ({ people: d.people.filter((p) => p.id !== id), tx: d.tx.filter((t) => t.pid !== id) }));
      setConfirmId(null);
    } else {
      setConfirmId(id);
      setTimeout(() => setConfirmId((c) => (c === id ? null : c)), 3000);
    }
  };

  const names = Object.fromEntries(db.people.map((p) => [p.id, p.name]));
  const sumTotal = db.people.reduce((a, p) => a + p.total, 0);
  const sumRem = db.people.reduce((a, p) => a + p.remaining, 0);

  return (
    <div className="br">
      <style>{css}</style>
      <main>
        <h1>Balance Records</h1>
        <p className="sub">Keep track of each person’s total and remaining balance.</p>

        <div className="totals">
          <div><span>Total of all totals</span><b>{fmt(sumTotal)}</b></div>
          <div><span>Total remaining</span><b>{fmt(sumRem)}</b></div>
        </div>

        <section className="card">
          <h2>Add a person</h2>
          <div className="grid">
            <div>
              <label>Person name</label>
              <input value={person.name} placeholder="e.g. Ali Khan" onChange={(e) => setPerson({ ...person, name: e.target.value })} />
            </div>
            <div>
              <label>Account number</label>
              <input value={person.acc} placeholder="e.g. 0012345" onChange={(e) => setPerson({ ...person, acc: e.target.value })} />
            </div>
            <div>
              <label>Starting balance</label>
              <input type="number" min="0" step="any" value={person.amount} placeholder="0" onChange={(e) => setPerson({ ...person, amount: e.target.value })} />
            </div>
            <div>
              <label>Date</label>
              <input type="date" value={person.date} onChange={(e) => setPerson({ ...person, date: e.target.value })} />
            </div>
          </div>
          <div className="row"><button onClick={addPerson}>Add person</button></div>
        </section>

        <section className="card">
          <h2>Record an amount</h2>
          <div className="grid">
            <div>
              <label>Person</label>
              <select value={selectedPid} onChange={(e) => setTx({ ...tx, pid: e.target.value })}>
                {db.people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.acc})</option>
                ))}
              </select>
            </div>
            <div>
              <label>Type</label>
              <select value={tx.type} onChange={(e) => setTx({ ...tx, type: e.target.value })}>
                <option value="in">Received (adds to total and remaining)</option>
                <option value="out">Paid out (subtracts from remaining)</option>
              </select>
            </div>
            <div>
              <label>Amount</label>
              <input type="number" min="0" step="any" value={tx.amount} placeholder="0" onChange={(e) => setTx({ ...tx, amount: e.target.value })} />
            </div>
            <div>
              <label>Date</label>
              <input type="date" value={tx.date} onChange={(e) => setTx({ ...tx, date: e.target.value })} />
            </div>
          </div>
          <div className="row"><button onClick={addTx}>Save amount</button></div>
          <div className="msg">{msg}</div>
        </section>

        <section className="card">
          <h2>Records</h2>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Name</th><th>Account no.</th><th>Total balance</th><th>Remaining</th><th>Last date</th><th></th></tr>
              </thead>
              <tbody>
                {db.people.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.acc}</td>
                    <td className="num">{fmt(p.total)}</td>
                    <td className={"num " + (p.remaining < 0 ? "bad" : "good")}>{fmt(p.remaining)}</td>
                    <td>{p.date}</td>
                    <td>
                      <button className="ghost" onClick={() => del(p.id)}>
                        {confirmId === p.id ? "Click again to delete" : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!db.people.length && <div className="empty">No records yet. Add a person above.</div>}
        </section>

        <section className="card">
          <h2>Files</h2>
          <div className="grid">
            <div>
              <label>Attach to person</label>
              <select value={filePid} onChange={(e) => setFPid(e.target.value)}>
                {db.people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.acc})</option>
                ))}
              </select>
            </div>
            <div>
              <label>Choose file(s)</label>
              <input type="file" multiple onChange={uploadFiles} />
            </div>
          </div>
          <div className="msg">{fileErr}</div>
          <div className="scroll">
            <table>
              <thead><tr><th>File</th><th>Person</th><th>Size</th><th>Added</th><th></th></tr></thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id}>
                    <td>{f.name}</td>
                    <td>{names[f.pid] || "(deleted)"}</td>
                    <td className="num">{fileSize(f.size)}</td>
                    <td>{f.date}</td>
                    <td>
                      <button className="ghost dl" onClick={() => downloadFile(f)}>Download</button>
                      <button className="ghost" onClick={() => removeFile(f.id)}>
                        {confirmId === f.id ? "Click again to delete" : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!files.length && <div className="empty">No files yet.</div>}
        </section>

        <section className="card">
          <h2>History</h2>
          <div className="scroll">
            <table>
              <thead><tr><th>Date</th><th>Person</th><th>Type</th><th>Amount</th></tr></thead>
              <tbody>
                {db.tx.slice().reverse().map((t, i) => (
                  <tr key={i}>
                    <td>{t.date}</td>
                    <td>{names[t.pid] || "(deleted)"}</td>
                    <td className={t.type === "in" ? "good" : "bad"}>{t.type === "in" ? "Received" : "Paid out"}</td>
                    <td className="num">{fmt(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!db.tx.length && <div className="empty">No transactions yet.</div>}
        </section>
      </main>
    </div>
  );
}

const css = `
.br{--bg:#f6f7f9;--card:#fff;--text:#1c2430;--muted:#6b7686;--line:#e2e6ec;--accent:#1f6feb;--good:#1a7f45;--bad:#c93434;
background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh}
@media (prefers-color-scheme:dark){.br{--bg:#12161c;--card:#1b212a;--text:#e8ecf2;--muted:#93a0b2;--line:#2b3440;--accent:#5a9bff;--good:#4cc27d;--bad:#ff7a7a;color-scheme:dark}}
.br *{box-sizing:border-box}
.br main{max-width:980px;margin:0 auto;padding:20px 14px 40px}
.br h1{font-size:22px;margin:0 0 4px}
.br .sub{color:var(--muted);margin:0 0 18px}
.br .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:16px}
.br h2{font-size:16px;margin:0 0 12px}
.br .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.br label{display:block;font-size:12px;color:var(--muted);margin-bottom:3px}
.br input,.br select{width:100%;padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit}
.br button{padding:9px 16px;border:0;border-radius:8px;background:var(--accent);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.br button.ghost{background:transparent;color:var(--bad);padding:4px 8px;font-weight:500}
.br button.ghost.dl{color:var(--accent)}
.br .row{margin-top:12px}
.br .scroll{overflow-x:auto}
.br table{width:100%;border-collapse:collapse;min-width:640px}
.br th,.br td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
.br th{font-size:12px;color:var(--muted);font-weight:600}
.br .num{font-variant-numeric:tabular-nums}
.br .good{color:var(--good)}.br .bad{color:var(--bad)}
.br .empty{color:var(--muted);padding:10px 0}
.br .totals{display:flex;gap:18px;flex-wrap:wrap;margin-bottom:16px}
.br .totals div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px;flex:1;min-width:150px}
.br .totals b{display:block;font-size:20px}
.br .totals span{font-size:12px;color:var(--muted)}
.br .msg{color:var(--bad);font-size:13px;min-height:18px;margin-top:8px}
`;
