import { useState, useRef, useEffect, useCallback, useMemo } from "react";

const GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap');
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #07090f; }
input, select, button, textarea { font-family: 'JetBrains Mono', monospace; }
input[type=date]::-webkit-calendar-picker-indicator { filter: invert(0.4) sepia(1) hue-rotate(180deg); }
::-webkit-scrollbar { width: 5px; height: 5px; }
::-webkit-scrollbar-track { background: #07090f; }
::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 3px; }
input:focus, select:focus, textarea:focus { outline: none; }
.modal-overlay { position:fixed; inset:0; background:#00000090; display:flex; align-items:center; justify-content:center; z-index:1000; backdrop-filter:blur(3px); }
.modal-box { background:#0d1117; border:1px solid #1e293b; border-radius:14px; width:560px; max-width:95vw; max-height:85vh; overflow-y:auto; padding:28px; position:relative; }
`;

/* ─── Status / Priority ─────────────────────────────────────── */
const STATUS = {
  planning: { label:"Planning",  color:"#94a3b8", bg:"#0f1117", border:"#334155" },
  staging:  { label:"Staging",   color:"#fbbf24", bg:"#1a1100", border:"#92400e" },
  merged:   { label:"Merged",    color:"#c4b5fd", bg:"#110e20", border:"#6d28d9" },
  deployed: { label:"Deployed",  color:"#4ade80", bg:"#031a0e", border:"#166534" },
  rollback: { label:"Rollback",  color:"#f87171", bg:"#130404", border:"#991b1b" },
};
const BAR_COLOR = { planning:"#60a5fa", staging:"#fbbf24", merged:"#c4b5fd", deployed:"#4ade80", rollback:"#f87171" };
const PCOLOR    = { Highest:"#f87171", High:"#fb923c", Medium:"#60a5fa", Low:"#94a3b8", Lowest:"#64748b" };

/* ─── Demo data ─────────────────────────────────────────────── */
const now2 = new Date();
const dd = (n) => { const x = new Date(now2); x.setDate(x.getDate() + n); return x.toISOString().split("T")[0]; };
const DEMO_TICKETS = [
  { id:"PROJ-101", key:"PROJ-101", summary:"Fix SSO authentication flow",         repos:["auth-service","api-gateway"],    relatedTo:["PROJ-102"], priority:"High",    assignee:"Ana García",  type:"Bug" },
  { id:"PROJ-102", key:"PROJ-102", summary:"Update JWT token expiry policy",       repos:["auth-service"],                  relatedTo:["PROJ-101"], priority:"Medium",  assignee:"Bruno L.",    type:"Task" },
  { id:"PROJ-103", key:"PROJ-103", summary:"Migrate database schema to v2",        repos:["db-migrations","backend-api"],   relatedTo:[],           priority:"Highest", assignee:"Carmen M.",   type:"Task" },
  { id:"PROJ-104", key:"PROJ-104", summary:"Rebuild frontend CI/CD pipeline",      repos:["frontend-web"],                  relatedTo:[],           priority:"Low",     assignee:"David P.",    type:"Story" },
  { id:"PROJ-105", key:"PROJ-105", summary:"Integrate Stripe payment gateway v3",  repos:["payment-service","backend-api"], relatedTo:[],           priority:"High",    assignee:"Elena S.",    type:"Story" },
  { id:"PROJ-106", key:"PROJ-106", summary:"Fix memory leak in workers",           repos:["worker-service"],                relatedTo:["PROJ-107"], priority:"Highest", assignee:"Felipe T.",   type:"Bug" },
  { id:"PROJ-107", key:"PROJ-107", summary:"Optimize Redis cache config",          repos:["worker-service","cache-layer"],  relatedTo:["PROJ-106"], priority:"Medium",  assignee:"Gabriela R.", type:"Task" },
  { id:"PROJ-108", key:"PROJ-108", summary:"Add Datadog APM to REST endpoints",    repos:["monitoring","backend-api"],      relatedTo:[],           priority:"Low",     assignee:"Hugo D.",     type:"Story" },
];
const DEMO_RELEASES = [
  { id:"r1", releaseNumber:"v2.4.1", description:"Auth + JWT hotfix",          status:"deployed", startDate:dd(-20), endDate:dd(-14), ticketIds:["PROJ-101","PROJ-102"] },
  { id:"r2", releaseNumber:"v2.5.0", description:"DB migration + Stripe v3",   status:"rollback", startDate:dd(-12), endDate:dd(-8),  ticketIds:["PROJ-103","PROJ-105"] },
  { id:"r3", releaseNumber:"v2.5.1", description:"Worker fixes + cache tuning",status:"deployed", startDate:dd(-6),  endDate:dd(-2),  ticketIds:["PROJ-106","PROJ-107"] },
  { id:"r4", releaseNumber:"v2.6.0", description:"CI/CD + APM observability",  status:"staging",  startDate:dd(2),   endDate:dd(7),   ticketIds:["PROJ-104","PROJ-108"] },
];

/* ─── Utils ─────────────────────────────────────────────────── */
class UF {
  constructor(ids) { this.p = Object.fromEntries(ids.map(id=>[id,id])); }
  find(x) { return this.p[x]===x ? x : (this.p[x]=this.find(this.p[x])); }
  union(x,y) { const a=this.find(x),b=this.find(y); if(a!==b) this.p[a]=b; }
  has(x) { return x in this.p; }
}
function autoGroup(tickets) {
  if(!tickets.length) return [];
  const uf = new UF(tickets.map(t=>t.id));
  for(let i=0;i<tickets.length;i++)
    for(let j=i+1;j<tickets.length;j++)
      if(tickets[i].repos.some(r=>tickets[j].repos.includes(r))) uf.union(tickets[i].id,tickets[j].id);
  tickets.forEach(t=>t.relatedTo.forEach(rid=>{ if(uf.has(rid)) uf.union(t.id,rid); }));
  const g={};
  tickets.forEach(t=>{ const r=uf.find(t.id); (g[r]=g[r]||[]).push(t); });
  return Object.values(g);
}
const fmt = d => new Date(d).toISOString().split("T")[0];
const addDays = (d,n) => { const x=new Date(d); x.setDate(x.getDate()+n); return x; };
const diffDays = (a,b) => Math.round((new Date(b)-new Date(a))/86400000);
const TODAY = new Date();
let _uid=0; const uid=()=>`r${Date.now()}${++_uid}`;

/* ─── Shared UI ─────────────────────────────────────────────── */
const SLabel = ({children,style={}}) => (
  <div style={{fontSize:9,color:"#475569",textTransform:"uppercase",letterSpacing:"0.12em",marginBottom:5,...style}}>{children}</div>
);
const Badge = ({status}) => {
  const s=STATUS[status]||STATUS.planning;
  return <span style={{fontSize:9,padding:"2px 8px",background:s.bg,border:`1px solid ${s.border}`,borderRadius:20,color:s.color,fontWeight:700}}>{s.label}</span>;
};

/* ─── Release Modal ─────────────────────────────────────────── */
function ReleaseModal({rel,tickets,unassigned,onClose,onUpd,onAddTicket,onRemoveTicket}) {
  const [showAdd,setShowAdd]=useState(false);
  const st=STATUS[rel.status]||STATUS.planning;
  const tix=rel.ticketIds.map(id=>tickets[id]).filter(Boolean);
  const dur=rel.startDate&&rel.endDate?diffDays(rel.startDate,rel.endDate):null;
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e=>e.stopPropagation()}>
        <button onClick={onClose} style={{position:"absolute",top:16,right:18,background:"none",border:"none",color:"#475569",fontSize:20,cursor:"pointer"}}>×</button>
        <input value={rel.releaseNumber} placeholder="v0.0.0" onChange={e=>onUpd({releaseNumber:e.target.value})}
          style={{background:"transparent",border:"none",borderBottom:"1px solid #1e293b",color:"#60a5fa",fontSize:22,fontFamily:"inherit",fontWeight:700,width:"100%",paddingBottom:4,marginBottom:8}}/>
        <input value={rel.description} placeholder="Descripción…" onChange={e=>onUpd({description:e.target.value})}
          style={{background:"transparent",border:"none",borderBottom:"1px solid #1e293b",color:"#64748b",fontSize:12,fontFamily:"inherit",width:"100%",paddingBottom:4,marginBottom:20}}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:20}}>
          <div><SLabel>Estado</SLabel>
            <select value={rel.status} onChange={e=>onUpd({status:e.target.value})}
              style={{background:st.bg,border:`1px solid ${st.border}`,borderRadius:6,color:st.color,fontSize:11,fontFamily:"inherit",padding:"6px 10px",cursor:"pointer",fontWeight:700,width:"100%"}}>
              {Object.entries(STATUS).map(([k,v])=><option key={k} value={k} style={{background:"#0b0f18"}}>{v.label}</option>)}
            </select>
          </div>
          <div><SLabel>Inicio</SLabel>
            <input type="date" value={rel.startDate} onChange={e=>onUpd({startDate:e.target.value})}
              style={{width:"100%",background:"#07090f",border:"1px solid #1e293b",borderRadius:6,color:"#94a3b8",fontSize:11,fontFamily:"inherit",padding:"6px 8px"}}/>
          </div>
          <div><SLabel>Fin</SLabel>
            <input type="date" value={rel.endDate} onChange={e=>onUpd({endDate:e.target.value})}
              style={{width:"100%",background:"#07090f",border:"1px solid #1e293b",borderRadius:6,color:"#94a3b8",fontSize:11,fontFamily:"inherit",padding:"6px 8px"}}/>
          </div>
        </div>
        {dur!=null&&(
          <div style={{background:"#0a0f1a",border:"1px solid #1e293b",borderRadius:8,padding:"10px 16px",marginBottom:20,display:"flex",gap:28}}>
            {[["Duración",`${dur}d`],["Tickets",tix.length],["Repos",[...new Set(tix.flatMap(t=>t.repos))].length]].map(([l,v])=>(
              <div key={l}><div style={{fontSize:9,color:"#475569",marginBottom:2}}>{l}</div><div style={{fontSize:20,fontWeight:700,color:"#e6edf3"}}>{v}</div></div>
            ))}
          </div>
        )}
        <SLabel>Tickets ({tix.length})</SLabel>
        <div style={{display:"flex",flexDirection:"column",gap:5,marginBottom:10}}>
          {tix.length===0&&<div style={{color:"#334155",fontSize:11,padding:"8px 0"}}>Sin tickets asignados</div>}
          {tix.map(t=>(
            <div key={t.id} style={{display:"flex",alignItems:"center",gap:8,background:"#10141e",border:"1px solid #1e293b",borderLeft:`3px solid ${PCOLOR[t.priority]||"#64748b"}`,borderRadius:5,padding:"7px 12px"}}>
              <span style={{color:"#38bdf8",fontWeight:700,fontSize:10,whiteSpace:"nowrap"}}>{t.key}</span>
              <span style={{color:"#94a3b8",fontSize:11,flex:1}}>{t.summary}</span>
              <span style={{color:"#475569",fontSize:9}}>{t.assignee}</span>
              <button onClick={()=>onRemoveTicket(t.id)} style={{background:"none",border:"none",color:"#334155",cursor:"pointer",fontSize:14,lineHeight:1}}
                onMouseEnter={e=>e.currentTarget.style.color="#f87171"} onMouseLeave={e=>e.currentTarget.style.color="#334155"}>×</button>
            </div>
          ))}
        </div>
        {unassigned.length>0&&(
          <div style={{position:"relative"}}>
            <button onClick={()=>setShowAdd(s=>!s)} style={{width:"100%",padding:"7px",background:"transparent",border:"1px dashed #1e293b",borderRadius:6,color:"#475569",fontSize:10,cursor:"pointer",fontFamily:"inherit"}}>
              {showAdd?"▲ Cerrar":"+ Añadir ticket"}
            </button>
            {showAdd&&(
              <div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,zIndex:10,background:"#0f1520",border:"1px solid #1e293b",borderRadius:8,overflow:"hidden",boxShadow:"0 8px 24px #00000080",maxHeight:200,overflowY:"auto"}}>
                {unassigned.map(t=>(
                  <div key={t.id} onClick={()=>{onAddTicket(t.id);setShowAdd(false);}}
                    style={{padding:"8px 12px",cursor:"pointer",display:"flex",gap:8,alignItems:"center",borderLeft:`3px solid ${PCOLOR[t.priority]||"#64748b"}`,borderBottom:"1px solid #0a0f18"}}
                    onMouseEnter={e=>e.currentTarget.style.background="#141d2b"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    <span style={{color:"#38bdf8",fontSize:10,fontWeight:700}}>{t.key}</span>
                    <span style={{color:"#94a3b8",fontSize:10,flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.summary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   AUTH HOOK — lee token del hash de la URL y lo persiste
══════════════════════════════════════════════════════════════ */
function useAuth() {
  const [auth, setAuth] = useState(null); // { token, sites, selectedSite }
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    // 1. Comprobar si Atlassian acaba de redirigir con #auth=...
    const hash = window.location.hash;
    if (hash.startsWith('#auth=')) {
      try {
        const payload = JSON.parse(decodeURIComponent(hash.slice(6)));
        const authData = {
          token: payload.access_token,
          refreshToken: payload.refresh_token,
          sites: payload.sites,
          selectedSite: payload.sites[0] || null,
        };
        setAuth(authData);
        localStorage.setItem('dp_auth', JSON.stringify(authData));
        // Limpiar el hash para no exponer el token en la URL
        window.history.replaceState(null, '', window.location.pathname);
        return;
      } catch (e) {
        console.error('Failed to parse auth hash', e);
      }
    }

    // 2. Comprobar errores de OAuth
    const params = new URLSearchParams(window.location.search);
    const err = params.get('auth_error');
    if (err) {
      setAuthError(err);
      window.history.replaceState(null, '', window.location.pathname);
      return;
    }

    // 3. Recuperar sesión guardada
    try {
      const saved = localStorage.getItem('dp_auth');
      if (saved) setAuth(JSON.parse(saved));
    } catch (e) {
      localStorage.removeItem('dp_auth');
    }
  }, []);

  const selectSite = (site) => {
    const updated = { ...auth, selectedSite: site };
    setAuth(updated);
    localStorage.setItem('dp_auth', JSON.stringify(updated));
  };

  const logout = () => {
    setAuth(null);
    localStorage.removeItem('dp_auth');
  };

  return { auth, authError, selectSite, logout };
}

/* ══════════════════════════════════════════════════════════════
   APP
══════════════════════════════════════════════════════════════ */
export default function App() {
  const { auth, authError, selectSite, logout } = useAuth();
  const [tab,      setTab]     = useState("setup");
  const [tickets,  setTickets] = useState([]);
  const [releases, setReleases]= useState([]);
  const [loading,  setLoading] = useState(false);
  const [err,      setErr]     = useState(null);
  const [projects, setProjects]= useState("");
  const [drag,     setDrag]    = useState(null);
  const [dragOver, setDragOver]= useState(null);
  const [modal,    setModal]   = useState(null);

  const tMap        = useMemo(()=>Object.fromEntries(tickets.map(t=>[t.id,t])),[tickets]);
  const assignedIds = useMemo(()=>new Set(releases.flatMap(r=>r.ticketIds)),[releases]);
  const unassigned  = useMemo(()=>tickets.filter(t=>!assignedIds.has(t.id)),[tickets,assignedIds]);

  const xConflicts = useCallback((rid)=>{
    const rel=releases.find(r=>r.id===rid); if(!rel) return [];
    const myR=new Set(rel.ticketIds.flatMap(id=>tMap[id]?.repos||[]));
    const out=new Set();
    releases.forEach(o=>{ if(o.id===rid) return; o.ticketIds.forEach(id=>(tMap[id]?.repos||[]).forEach(r=>{ if(myR.has(r)) out.add(r); })); });
    return [...out];
  },[releases,tMap]);

  const dropConflicts = useCallback((ticketId,targetId)=>{
    const t=tMap[ticketId]; if(!t) return [];
    const out=new Set();
    releases.forEach(rel=>{ if(rel.id===targetId||rel.id===drag?.fromId) return; rel.ticketIds.forEach(id=>(tMap[id]?.repos||[]).forEach(r=>{ if(t.repos.includes(r)) out.add(r); })); });
    return [...out];
  },[releases,tMap,drag]);

  const boot=(tix,rels=null)=>{
    setTickets(tix);
    if(rels) { setReleases(rels); }
    else {
      const groups=autoGroup(tix);
      setReleases(groups.map((grp,i)=>({id:uid(),releaseNumber:"",description:"",status:"planning",startDate:fmt(addDays(TODAY,i*7)),endDate:fmt(addDays(TODAY,i*7+5)),ticketIds:grp.map(t=>t.id)})));
    }
    setTab("planning");
  };

  /* ── Jira fetch usando el proxy /api/jira ── */
  const fetchJira = async () => {
    if (!auth?.token || !auth?.selectedSite) return;
    setLoading(true); setErr(null);
    try {
      const { token, selectedSite } = auth;
      const base = `token=${encodeURIComponent(token)}&cloudId=${encodeURIComponent(selectedSite.id)}`;

      // 1. Obtener campos
      const fRes = await fetch(`/api/jira?${base}&path=field`);
      if (!fRes.ok) throw new Error(`HTTP ${fRes.status} al obtener campos`);
      const fields = await fRes.json();
      const rf = fields.find(f=>f.name==="Repository & Components");
      if (!rf) throw new Error('Campo "Repository & Components" no encontrado en este proyecto.');

      // 2. Buscar tickets
      const projs = projects.split(",").map(p=>p.trim()).join(", ");
      const jql = `project in (${projs}) AND status = "Ready to Production" AND "${rf.name}" is not EMPTY ORDER BY priority DESC`;
      const sRes = await fetch(`/api/jira?${base}&path=${encodeURIComponent(`search?jql=${encodeURIComponent(jql)}&fields=summary,priority,assignee,issuetype,${rf.id},issuelinks&maxResults=100`)}`);
      if (!sRes.ok) throw new Error(`HTTP ${sRes.status} en la búsqueda`);
      const data = await sRes.json();

      const parsed = data.issues.map(issue => {
        const rv = issue.fields[rf.id];
        const repos = Array.isArray(rv) ? rv.map(v=>v.value||v.name||String(v)) : typeof rv==="string" ? rv.split(",").map(s=>s.trim()) : [];
        const relatedTo = (issue.fields.issuelinks||[]).filter(l=>l.type?.name==="Relates"||(l.type?.inward||"").includes("related")).map(l=>(l.inwardIssue||l.outwardIssue)?.key).filter(Boolean);
        return {
          id:issue.key, key:issue.key, summary:issue.fields.summary, repos, relatedTo,
          priority:issue.fields.priority?.name||"Medium",
          assignee:issue.fields.assignee?.displayName||"—",
          type:issue.fields.issuetype?.name||"Task",
          url:`${selectedSite.url}/browse/${issue.key}`,
        };
      });
      boot(parsed);
    } catch(e) { setErr(e.message); }
    finally { setLoading(false); }
  };

  const upd=(id,p)=>setReleases(rs=>rs.map(r=>r.id===id?{...r,...p}:r));
  const addRelease=()=>{ const last=releases[releases.length-1]; setReleases(rs=>[...rs,{id:uid(),releaseNumber:"",description:"",status:"planning",startDate:last?fmt(addDays(last.endDate,2)):fmt(TODAY),endDate:last?fmt(addDays(last.endDate,7)):fmt(addDays(TODAY,5)),ticketIds:[]}]); };
  const delRelease=(id)=>setReleases(rs=>rs.filter(r=>r.id!==id));
  const onDrop=(targetId)=>{
    if(!drag||drag.fromId===targetId){ setDrag(null); setDragOver(null); return; }
    setReleases(rs=>rs.map(r=>{ if(r.id===drag.fromId) return {...r,ticketIds:r.ticketIds.filter(x=>x!==drag.ticketId)}; if(r.id===targetId) return {...r,ticketIds:[...r.ticketIds,drag.ticketId]}; return r; }));
    setDrag(null); setDragOver(null);
  };

  const modalRel = releases.find(r=>r.id===modal);
  const TABS = [
    {id:"setup",    label:"Setup"},
    {id:"planning", label:"Planning", badge:releases.filter(r=>r.status!=="deployed"&&r.status!=="rollback").length||undefined},
    {id:"timeline", label:"Timeline"},
    {id:"history",  label:"History",  badge:releases.filter(r=>r.status==="deployed"||r.status==="rollback").length||undefined},
    {id:"metrics",  label:"Metrics"},
  ];

  return (
    <div style={{fontFamily:"'JetBrains Mono', monospace",background:"#07090f",minHeight:"100vh",color:"#c9d1d9"}}>
      <style>{GLOBAL_CSS}</style>

      {/* NAV */}
      <nav style={{borderBottom:"1px solid #0e1520",padding:"0 28px",display:"flex",alignItems:"center",height:52,background:"#07090f",gap:2}}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginRight:24}}>
          <div style={{width:26,height:26,background:"linear-gradient(135deg,#1d4ed8 0%,#0ea5e9 100%)",borderRadius:7,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13}}>🚀</div>
          <span style={{fontWeight:700,fontSize:13,color:"#e6edf3",letterSpacing:"0.04em"}}>Deploy Planner</span>
        </div>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{height:52,padding:"0 16px",border:"none",background:"transparent",cursor:"pointer",fontFamily:"inherit",fontSize:11,fontWeight:500,letterSpacing:"0.08em",textTransform:"uppercase",color:tab===t.id?"#38bdf8":"#64748b",borderBottom:tab===t.id?"2px solid #38bdf8":"2px solid transparent",transition:"color 0.15s",display:"flex",alignItems:"center",gap:6}}>
            {t.label}
            {t.badge>0&&<span style={{background:tab===t.id?"#0a1f38":"#111827",color:tab===t.id?"#38bdf8":"#475569",fontSize:9,padding:"1px 6px",borderRadius:10}}>{t.badge}</span>}
          </button>
        ))}
        {/* Auth status */}
        <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:10}}>
          {auth ? (
            <>
              {auth.selectedSite && <span style={{fontSize:10,color:"#475569"}}>📍 {auth.selectedSite.name}</span>}
              <button onClick={logout} style={{background:"transparent",border:"1px solid #1e293b",borderRadius:5,color:"#475569",fontSize:10,padding:"4px 10px",cursor:"pointer",fontFamily:"inherit"}}>Cerrar sesión</button>
            </>
          ) : (
            <a href="/api/login" style={{background:"#0a1f38",border:"1px solid #1d4a8c",borderRadius:5,color:"#38bdf8",fontSize:10,padding:"6px 14px",cursor:"pointer",fontFamily:"inherit",fontWeight:700,textDecoration:"none"}}>
              Conectar Jira →
            </a>
          )}
        </div>
      </nav>

      <div style={{padding:28}}>
        {tab==="setup"    && <Setup auth={auth} authError={authError} projects={projects} setProjects={setProjects} onFetch={fetchJira} onDemo={()=>boot(DEMO_TICKETS,DEMO_RELEASES)} loading={loading} err={err} onSelectSite={selectSite}/>}
        {tab==="planning" && <Planning releases={releases} tMap={tMap} unassigned={unassigned} upd={upd} addRelease={addRelease} delRelease={delRelease} drag={drag} dragOver={dragOver} onDragStart={(tid,fid)=>setDrag({ticketId:tid,fromId:fid})} onDragEnd={()=>{setDrag(null);setDragOver(null);}} onDragOver={setDragOver} onDrop={onDrop} xConflicts={xConflicts} dropConflicts={dropConflicts} onOpenModal={setModal}/>}
        {tab==="timeline" && <Timeline releases={releases} upd={upd} onOpenModal={setModal}/>}
        {tab==="history"  && <History releases={releases} tMap={tMap} onOpenModal={setModal}/>}
        {tab==="metrics"  && <Metrics releases={releases} tMap={tMap}/>}
      </div>

      {modal&&modalRel&&(
        <ReleaseModal rel={modalRel} tickets={tMap} unassigned={unassigned} onClose={()=>setModal(null)}
          onUpd={p=>upd(modal,p)} onAddTicket={tid=>upd(modal,{ticketIds:[...modalRel.ticketIds,tid]})}
          onRemoveTicket={tid=>upd(modal,{ticketIds:modalRel.ticketIds.filter(x=>x!==tid)})}/>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SETUP — ahora con OAuth en lugar de API key
══════════════════════════════════════════════════════════════ */
function Setup({auth, authError, projects, setProjects, onFetch, onDemo, loading, err, onSelectSite}) {
  return (
    <div style={{maxWidth:540,margin:"40px auto"}}>
      <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:14,padding:"36px 40px"}}>
        <h2 style={{fontSize:20,color:"#e6edf3",fontWeight:700,marginBottom:6}}>Deploy Planner</h2>
        <p style={{fontSize:11,color:"#64748b",lineHeight:1.7,marginBottom:28}}>Conecta con Jira para importar tickets en estado <span style={{color:"#38bdf8"}}>Ready to Production</span>.</p>

        {/* Auth error */}
        {authError && (
          <div style={{background:"#0f0505",border:"1px solid #991b1b",borderRadius:8,padding:"12px 16px",marginBottom:20,fontSize:11,color:"#f87171"}}>
            ⚠ Error de autenticación: {authError}. <a href="/api/login" style={{color:"#60a5fa"}}>Intentar de nuevo →</a>
          </div>
        )}

        {/* Not connected */}
        {!auth && !authError && (
          <div style={{textAlign:"center",padding:"32px 0"}}>
            <div style={{fontSize:40,marginBottom:16}}>🔐</div>
            <p style={{fontSize:12,color:"#64748b",marginBottom:24,lineHeight:1.7}}>Para conectar con Jira necesitas autenticarte con tu cuenta de Atlassian.</p>
            <a href="/api/login" style={{display:"inline-block",background:"#0a1f38",border:"1px solid #1d4a8c",borderRadius:8,color:"#38bdf8",fontSize:13,padding:"12px 28px",fontFamily:"inherit",fontWeight:700,textDecoration:"none"}}>
              → Conectar con Atlassian
            </a>
            <div style={{marginTop:24,borderTop:"1px solid #1e293b",paddingTop:20}}>
              <button onClick={onDemo} style={{background:"transparent",border:"1px solid #1e293b",borderRadius:8,color:"#64748b",fontSize:11,padding:"10px 20px",cursor:"pointer",fontFamily:"inherit"}}>
                Usar datos de demo
              </button>
            </div>
          </div>
        )}

        {/* Connected */}
        {auth && (
          <>
            <div style={{background:"#031a0e",border:"1px solid #166534",borderRadius:8,padding:"12px 16px",marginBottom:24,display:"flex",alignItems:"center",gap:10}}>
              <span style={{fontSize:16}}>✓</span>
              <div>
                <div style={{fontSize:12,color:"#4ade80",fontWeight:700}}>Conectado con Atlassian</div>
                <div style={{fontSize:10,color:"#166534",marginTop:2}}>{auth.sites?.length} sitio(s) disponible(s)</div>
              </div>
            </div>

            {/* Site selector — solo si hay más de uno */}
            {auth.sites?.length > 1 && (
              <div style={{marginBottom:20}}>
                <SLabel>Sitio Jira</SLabel>
                <select value={auth.selectedSite?.id||""} onChange={e=>onSelectSite(auth.sites.find(s=>s.id===e.target.value))}
                  style={{width:"100%",background:"#07090f",border:"1px solid #1e293b",borderRadius:6,color:"#94a3b8",fontSize:12,fontFamily:"inherit",padding:"10px 14px"}}>
                  {auth.sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            {auth.sites?.length === 1 && (
              <div style={{marginBottom:20,fontSize:11,color:"#475569"}}>
                Sitio: <span style={{color:"#94a3b8",fontWeight:700}}>{auth.selectedSite?.name}</span>
              </div>
            )}

            <div style={{marginBottom:16}}>
              <SLabel>Proyectos Jira</SLabel>
              <input value={projects} placeholder="PROJ, BACKEND, INFRA" onChange={e=>setProjects(e.target.value)}
                style={{width:"100%",background:"#07090f",border:"1px solid #1e293b",borderRadius:6,padding:"10px 14px",color:"#c9d1d9",fontSize:12,fontFamily:"inherit"}}/>
              <p style={{fontSize:9,color:"#334155",marginTop:6}}>Separados por coma. Solo se traen tickets en "Ready to Production" con el campo Repository &amp; Components relleno.</p>
            </div>

            {err&&<div style={{background:"#0f0505",border:"1px solid #991b1b",borderRadius:6,padding:"10px 14px",marginBottom:16,fontSize:11,color:"#f87171"}}>⚠ {err}</div>}

            <div style={{display:"flex",gap:10}}>
              <button onClick={onFetch} disabled={loading||!projects.trim()||!auth.selectedSite}
                style={{flex:1,padding:"12px 0",background:projects.trim()?"#0a1f38":"#07090f",border:`1px solid ${projects.trim()?"#1d4a8c":"#1e293b"}`,borderRadius:8,color:projects.trim()?"#38bdf8":"#334155",fontSize:12,cursor:projects.trim()?"pointer":"not-allowed",fontWeight:700}}>
                {loading?"⟳  Cargando tickets…":"→  Cargar tickets de Jira"}
              </button>
              <button onClick={onDemo} style={{padding:"12px 20px",background:"transparent",border:"1px solid #1e293b",borderRadius:8,color:"#64748b",fontSize:11,cursor:"pointer"}}>Demo</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   PLANNING
══════════════════════════════════════════════════════════════ */
function Planning({releases,tMap,unassigned,upd,addRelease,delRelease,drag,dragOver,onDragStart,onDragEnd,onDragOver,onDrop,xConflicts,dropConflicts,onOpenModal}){
  const [filters,setFilters]=useState(["planning","staging","merged","rollback"]);
  const toggleFilter=s=>setFilters(f=>f.includes(s)?f.filter(x=>x!==s):[...f,s]);
  const visible=releases.filter(r=>filters.includes(r.status));
  const hidden=releases.filter(r=>!filters.includes(r.status));

  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:20,flexWrap:"wrap"}}>
        <span style={{fontSize:14,color:"#e6edf3",fontWeight:700}}>Planificación</span>
        <span style={{fontSize:10,color:"#475569"}}>{releases.length} releases · {Object.keys(tMap).length} tickets</span>
        <div style={{display:"flex",gap:5,marginLeft:8,flexWrap:"wrap"}}>
          {Object.entries(STATUS).map(([k,v])=>{
            const on=filters.includes(k);
            return <button key={k} onClick={()=>toggleFilter(k)} style={{padding:"3px 10px",border:`1px solid ${on?v.border:"#1e293b"}`,borderRadius:20,background:on?v.bg:"transparent",color:on?v.color:"#334155",fontSize:9,cursor:"pointer",fontWeight:700,transition:"all 0.15s"}}>{v.label}</button>;
          })}
        </div>
        <button onClick={addRelease} style={{marginLeft:"auto",padding:"7px 16px",background:"#040f08",border:"1px solid #144a2a",borderRadius:6,color:"#4ade80",fontSize:11,cursor:"pointer",fontWeight:700}}>+ Release</button>
      </div>

      {hidden.length>0&&<div style={{marginBottom:14,fontSize:10,color:"#334155"}}>↓ {hidden.length} releases ocultas por filtros — actívalas arriba o ve a History.</div>}

      {unassigned.length>0&&(
        <div style={{background:"#0d0906",border:"1px dashed #92400e",borderRadius:8,padding:"12px 16px",marginBottom:18}} onDragOver={e=>{e.preventDefault();onDragOver("__unassigned");}} onDragLeave={()=>onDragOver(null)} onDrop={e=>{e.preventDefault();onDrop("__unassigned");}}>
          <div style={{fontSize:9,color:"#d97706",textTransform:"uppercase",letterSpacing:"0.12em",marginBottom:8}}>⚠ Sin asignar · {unassigned.length}</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>{unassigned.map(t=><TChip key={t.id} ticket={t} fromId="__unassigned" onDragStart={onDragStart} onDragEnd={onDragEnd} mini/>)}</div>
        </div>
      )}

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:14,alignItems:"start"}}>
        {visible.map(rel=>{
          const rtix=rel.ticketIds.map(id=>tMap[id]).filter(Boolean);
          const xConf=xConflicts(rel.id);
          const dConf=drag?dropConflicts(drag.ticketId,rel.id):[];
          const isOver=dragOver===rel.id;
          return <RCard key={rel.id} rel={rel} tickets={rtix} unassigned={unassigned} onUpd={p=>upd(rel.id,p)} onDel={()=>delRelease(rel.id)} drag={drag} isOver={isOver} dConf={dConf} xConf={xConf} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragOver={()=>onDragOver(rel.id)} onDragLeave={()=>onDragOver(null)} onDrop={()=>onDrop(rel.id)} onAddTicket={tid=>upd(rel.id,{ticketIds:[...rel.ticketIds,tid]})} onRemoveTicket={tid=>upd(rel.id,{ticketIds:rel.ticketIds.filter(x=>x!==tid)})} onOpenModal={()=>onOpenModal(rel.id)}/>;
        })}
        <div onDragOver={e=>{e.preventDefault();onDragOver("__new");}} onDragLeave={()=>onDragOver(null)} onDrop={e=>{e.preventDefault();addRelease();onDragOver(null);}} onClick={addRelease}
          style={{border:`2px dashed ${dragOver==="__new"?"#38bdf8":"#1e293b"}`,borderRadius:12,minHeight:160,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,cursor:"pointer",background:dragOver==="__new"?"#040e1a":"transparent",transition:"all 0.15s"}}>
          <span style={{fontSize:28,color:"#334155"}}>+</span>
          <span style={{fontSize:10,color:"#475569"}}>Nueva release</span>
        </div>
      </div>
    </div>
  );
}

function RCard({rel,tickets,unassigned,onUpd,onDel,drag,isOver,dConf,xConf,onDragStart,onDragEnd,onDragOver,onDragLeave,onDrop,onAddTicket,onRemoveTicket,onOpenModal}){
  const [showAdd,setShowAdd]=useState(false);
  const st=STATUS[rel.status]||STATUS.planning;
  const allRepos=[...new Set(tickets.flatMap(t=>t.repos))];
  const borderColor=isOver?(dConf.length?"#991b1b":"#1d4ed8"):xConf.length?"#7c2d12":"#1e293b";
  return (
    <div onDragOver={e=>{e.preventDefault();onDragOver();}} onDragLeave={onDragLeave} onDrop={e=>{e.preventDefault();onDrop();}}
      style={{background:"#0b0f18",border:`1px solid ${borderColor}`,borderRadius:12,padding:18,transition:"border-color 0.15s",boxShadow:isOver?`0 0 0 3px ${dConf.length?"#7c2d1230":"#1d4ed830"}`:"none"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
        <input value={rel.releaseNumber} placeholder="v0.0.0" onChange={e=>onUpd({releaseNumber:e.target.value})}
          style={{flex:1,background:"transparent",border:"none",borderBottom:"1px solid #1e293b",color:"#60a5fa",fontSize:14,fontFamily:"inherit",fontWeight:700,padding:"2px 0"}}/>
        <button onClick={onOpenModal} title="Detalle" style={{background:"none",border:"1px solid #1e293b",borderRadius:5,color:"#475569",cursor:"pointer",fontSize:11,padding:"2px 8px"}}
          onMouseEnter={e=>e.currentTarget.style.color="#94a3b8"} onMouseLeave={e=>e.currentTarget.style.color="#475569"}>↗</button>
        <button onClick={onDel} style={{background:"none",border:"none",color:"#334155",cursor:"pointer",fontSize:16,lineHeight:1}}>×</button>
      </div>
      <input value={rel.description} placeholder="Descripción…" onChange={e=>onUpd({description:e.target.value})}
        style={{width:"100%",background:"transparent",border:"none",borderBottom:"1px solid #0f1929",color:"#64748b",fontSize:11,fontFamily:"inherit",padding:"2px 0",marginBottom:12}}/>
      <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:12,flexWrap:"wrap"}}>
        <select value={rel.status} onChange={e=>onUpd({status:e.target.value})}
          style={{background:st.bg,border:`1px solid ${st.border}`,borderRadius:5,color:st.color,fontSize:10,fontFamily:"inherit",padding:"4px 8px",cursor:"pointer",fontWeight:700}}>
          {Object.entries(STATUS).map(([k,v])=><option key={k} value={k} style={{background:"#0b0f18"}}>{v.label}</option>)}
        </select>
        <input type="date" value={rel.startDate} onChange={e=>onUpd({startDate:e.target.value})}
          style={{flex:1,background:"#07090f",border:"1px solid #1e293b",borderRadius:4,color:"#64748b",fontSize:10,fontFamily:"inherit",padding:"4px 6px"}}/>
        <span style={{color:"#334155",fontSize:11}}>→</span>
        <input type="date" value={rel.endDate} onChange={e=>onUpd({endDate:e.target.value})}
          style={{flex:1,background:"#07090f",border:"1px solid #1e293b",borderRadius:4,color:"#64748b",fontSize:10,fontFamily:"inherit",padding:"4px 6px"}}/>
      </div>
      {xConf.length>0&&!isOver&&<div style={{background:"#100804",border:"1px solid #7c2d12",borderRadius:5,padding:"5px 10px",marginBottom:10,fontSize:10,color:"#fb923c"}}>⚠ Repos en conflicto: {xConf.join(", ")}</div>}
      {isOver&&dConf.length>0&&<div style={{background:"#0f0404",border:"1px solid #991b1b",borderRadius:5,padding:"5px 10px",marginBottom:10,fontSize:10,color:"#f87171"}}>⛔ Conflicto: {dConf.join(", ")}</div>}
      {isOver&&dConf.length===0&&drag&&<div style={{background:"#030e1c",border:"1px solid #1d4a8c",borderRadius:5,padding:"5px 10px",marginBottom:10,fontSize:10,color:"#38bdf8",textAlign:"center"}}>Soltar aquí ↓</div>}
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        {tickets.length===0
          ?<div style={{textAlign:"center",color:"#334155",fontSize:10,padding:"12px 0",border:"1px dashed #1e293b",borderRadius:6}}>Sin tickets · arrastra aquí</div>
          :tickets.map(t=><TChip key={t.id} ticket={t} fromId={rel.id} onDragStart={onDragStart} onDragEnd={onDragEnd} onRemove={()=>onRemoveTicket(t.id)}/>)}
      </div>
      <div style={{position:"relative",marginTop:8}}>
        <button onClick={()=>setShowAdd(s=>!s)} style={{width:"100%",padding:"5px 0",background:"transparent",border:"1px dashed #1e293b",borderRadius:5,color:"#475569",fontSize:10,cursor:"pointer",fontFamily:"inherit"}}>+ ticket</button>
        {showAdd&&(
          <div style={{position:"absolute",bottom:"calc(100% + 4px)",left:0,right:0,zIndex:99,background:"#0f1520",border:"1px solid #1e293b",borderRadius:8,overflow:"hidden",boxShadow:"0 -8px 24px #00000060"}}>
            <div style={{padding:"6px 10px",fontSize:9,color:"#475569",borderBottom:"1px solid #1e293b",textTransform:"uppercase"}}>Sin asignar · {unassigned.length}</div>
            {unassigned.length===0
              ?<div style={{padding:"10px",fontSize:10,color:"#334155",textAlign:"center"}}>No hay tickets disponibles</div>
              :<div style={{maxHeight:180,overflowY:"auto"}}>{unassigned.map(t=>(
                <div key={t.id} onClick={()=>{onAddTicket(t.id);setShowAdd(false);}}
                  style={{padding:"7px 10px",cursor:"pointer",display:"flex",gap:8,alignItems:"center",borderLeft:`3px solid ${PCOLOR[t.priority]||"#64748b"}`,borderBottom:"1px solid #0a0f18"}}
                  onMouseEnter={e=>e.currentTarget.style.background="#141d2b"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                  <span style={{color:"#38bdf8",fontSize:10,fontWeight:700,whiteSpace:"nowrap"}}>{t.key}</span>
                  <span style={{color:"#94a3b8",fontSize:10,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.summary}</span>
                </div>
              ))}</div>}
          </div>
        )}
      </div>
      {allRepos.length>0&&<div style={{marginTop:10,paddingTop:10,borderTop:"1px solid #0f1929",display:"flex",flexWrap:"wrap",gap:4}}>{allRepos.map(r=><span key={r} style={{fontSize:9,padding:"2px 7px",background:"#0f1929",border:"1px solid #1e3a5f",borderRadius:4,color:"#3b82f6"}}>{r}</span>)}</div>}
    </div>
  );
}

function TChip({ticket,fromId,onDragStart,onDragEnd,mini,onRemove}){
  const pc=PCOLOR[ticket.priority]||"#94a3b8";
  return (
    <div draggable onDragStart={()=>onDragStart(ticket.id,fromId)} onDragEnd={onDragEnd}
      style={{background:"#10141e",border:"1px solid #1e293b",borderLeft:`3px solid ${pc}`,borderRadius:5,padding:mini?"4px 10px":"6px 10px",cursor:"grab",userSelect:"none",display:"flex",alignItems:"center",gap:7}}>
      <a href={ticket.url||"#"} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()} style={{color:"#38bdf8",fontWeight:700,fontSize:10,whiteSpace:"nowrap"}}>{ticket.key}</a>
      <span style={{color:"#94a3b8",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontSize:10}}>{ticket.summary}</span>
      {!mini&&<span style={{color:"#475569",fontSize:9,whiteSpace:"nowrap"}}>{ticket.assignee}</span>}
      {!mini&&onRemove&&<button onClick={e=>{e.stopPropagation();onRemove();}} draggable={false} style={{background:"none",border:"none",color:"#334155",cursor:"pointer",fontSize:13,lineHeight:1,padding:"0 2px"}} onMouseEnter={e=>e.currentTarget.style.color="#f87171"} onMouseLeave={e=>e.currentTarget.style.color="#334155"}>×</button>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   TIMELINE
══════════════════════════════════════════════════════════════ */
function Timeline({releases,upd,onOpenModal}){
  const valid=releases.filter(r=>r.startDate&&r.endDate&&r.startDate<=r.endDate);
  const dragRef=useRef(null);
  const releasesRef=useRef(releases);
  const updRef=useRef(upd);
  useEffect(()=>{releasesRef.current=releases;},[releases]);
  useEffect(()=>{updRef.current=upd;},[upd]);

  useEffect(()=>{
    const DW=38;
    const onMove=e=>{
      const ds=dragRef.current; if(!ds) return;
      const dD=Math.round((e.clientX-ds.startX)/DW);
      if(dD===ds.lastDD) return; ds.lastDD=dD;
      const oS=new Date(ds.origStart),oE=new Date(ds.origEnd);
      if(ds.type==="move")                       updRef.current(ds.id,{startDate:fmt(addDays(oS,dD)),endDate:fmt(addDays(oE,dD))});
      else if(ds.type==="L"&&addDays(oS,dD)<oE) updRef.current(ds.id,{startDate:fmt(addDays(oS,dD))});
      else if(ds.type==="R"&&addDays(oE,dD)>oS) updRef.current(ds.id,{endDate:fmt(addDays(oE,dD))});
    };
    const onUp=()=>{ dragRef.current=null; };
    window.addEventListener("mousemove",onMove); window.addEventListener("mouseup",onUp);
    return()=>{ window.removeEventListener("mousemove",onMove); window.removeEventListener("mouseup",onUp); };
  },[]);

  if(!valid.length) return <div style={{textAlign:"center",color:"#475569",padding:80,fontSize:12}}>Asigna fechas a las releases para ver el timeline.</div>;

  const allD=valid.flatMap(r=>[new Date(r.startDate),new Date(r.endDate)]);
  const tMin=new Date(Math.min(...allD.map(d=>d.getTime()))); tMin.setDate(tMin.getDate()-3);
  const tMax=new Date(Math.max(...allD.map(d=>d.getTime()))); tMax.setDate(tMax.getDate()+5);
  const DW=38,RH=64,LP=210,HH=50,HANDLE=8;
  const nDays=Math.ceil((tMax-tMin)/86400000);
  const W=LP+nDays*DW, H=HH+valid.length*RH+20;
  const d2x=d=>LP+Math.round((new Date(d)-tMin)/86400000)*DW;
  const onMD=(e,id,type)=>{
    e.preventDefault(); e.stopPropagation();
    const rel=releasesRef.current.find(r=>r.id===id);
    dragRef.current={id,type,startX:e.clientX,origStart:rel.startDate,origEnd:rel.endDate,lastDD:0};
  };
  const ticks=[];
  const cur=new Date(tMin);
  while(cur<=tMax){ const iF=cur.getDate()===1,iM=cur.getDay()===1; if(iF||iM) ticks.push({x:d2x(cur),label:iF?cur.toLocaleDateString("es",{month:"short",day:"numeric"}):cur.getDate().toString(),strong:iF}); cur.setDate(cur.getDate()+1); }
  const todayX=d2x(TODAY);

  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:20}}>
        <span style={{fontSize:14,color:"#e6edf3",fontWeight:700}}>Timeline</span>
        <div style={{marginLeft:"auto",display:"flex",gap:12}}>
          {Object.entries(STATUS).map(([k,v])=><div key={k} style={{display:"flex",alignItems:"center",gap:4,fontSize:9,color:v.color}}><div style={{width:8,height:8,background:v.color,borderRadius:2,opacity:0.8}}/>{v.label}</div>)}
        </div>
      </div>
      <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:12,overflow:"auto"}}>
        <svg width={W} height={H} style={{display:"block",userSelect:"none"}}>
          {Array.from({length:nDays},(_,i)=>{const d=new Date(tMin.getTime()+i*86400000);return(d.getDay()===0||d.getDay()===6)?<rect key={i} x={LP+i*DW} y={HH} width={DW} height={H-HH} fill="#ffffff02"/>:null;})}
          {Array.from({length:nDays},(_,i)=>{const d=new Date(tMin.getTime()+i*86400000);return d.getDay()===1?<line key={i} x1={LP+i*DW} y1={HH} x2={LP+i*DW} y2={H} stroke="#0e1520" strokeWidth={1}/>:null;})}
          <rect x={0} y={0} width={W} height={HH} fill="#070a0f"/>
          <rect x={0} y={0} width={LP} height={H} fill="#06080c"/>
          <line x1={LP} y1={0} x2={LP} y2={H} stroke="#1e293b" strokeWidth={1}/>
          <line x1={0} y1={HH} x2={W} y2={HH} stroke="#1e293b" strokeWidth={1}/>
          {ticks.map((t,i)=><g key={i}><line x1={t.x} y1={HH-5} x2={t.x} y2={HH} stroke={t.strong?"#1d4a8c":"#1e293b"} strokeWidth={1}/><text x={t.x+3} y={t.strong?18:34} fill={t.strong?"#3b5a8c":"#334155"} fontSize={t.strong?10:9} fontFamily="inherit">{t.label}</text></g>)}
          {todayX>=LP&&todayX<=W&&<g><line x1={todayX} y1={HH} x2={todayX} y2={H} stroke="#ef4444" strokeWidth={1} strokeDasharray="3,3" opacity={0.5}/><text x={todayX+3} y={14} fill="#ef4444" fontSize={9} fontFamily="inherit" opacity={0.7}>hoy</text></g>}
          {valid.map((rel,i)=>{
            const y=HH+i*RH, color=BAR_COLOR[rel.status]||BAR_COLOR.planning;
            const x1=d2x(rel.startDate), x2=d2x(rel.endDate)+DW, bw=Math.max(x2-x1,24);
            const dur=diffDays(rel.startDate,rel.endDate);
            return (
              <g key={rel.id}>
                <rect x={0} y={y} width={W} height={RH} fill={i%2===0?"#0b0f18":"#09090f"}/>
                <rect x={0} y={y} width={LP-1} height={RH} fill={i%2===0?"#06080c":"#050609"}/>
                <text x={14} y={y+RH/2-6} fill="#60a5fa" fontSize={11} fontFamily="inherit" fontWeight="700">{rel.releaseNumber||"sin versión"}</text>
                <text x={14} y={y+RH/2+9} fill="#334155" fontSize={9} fontFamily="inherit">{STATUS[rel.status]?.label} · {dur}d · {rel.ticketIds?.length||0} tickets</text>
                <rect x={x1} y={y+12} width={bw} height={RH-24} rx={6} fill={`${color}15`} stroke={color} strokeWidth={1.5} style={{cursor:"pointer"}} onClick={()=>onOpenModal(rel.id)} onMouseDown={e=>{ if(e.button!==0) return; onMD(e,rel.id,"move"); }}/>
                {bw>90&&<text x={x1+14} y={y+RH/2+5} fill={color} fontSize={9} fontFamily="inherit" style={{pointerEvents:"none"}}>{rel.startDate} → {rel.endDate}</text>}
                <rect x={x1} y={y+14} width={HANDLE} height={RH-28} rx={3} fill={color} opacity={0.7} style={{cursor:"col-resize"}} onMouseDown={e=>onMD(e,rel.id,"L")}/>
                <rect x={x1+bw-HANDLE} y={y+14} width={HANDLE} height={RH-28} rx={3} fill={color} opacity={0.7} style={{cursor:"col-resize"}} onMouseDown={e=>onMD(e,rel.id,"R")}/>
                <line x1={0} y1={y+RH} x2={W} y2={y+RH} stroke="#0a0e14" strokeWidth={1}/>
              </g>
            );
          })}
        </svg>
      </div>
      <p style={{marginTop:8,fontSize:9,color:"#334155"}}>← Arrastra el bloque para mover · Extremos para redimensionar · Clic para abrir detalle →</p>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   HISTORY
══════════════════════════════════════════════════════════════ */
function History({releases,tMap,onOpenModal}){
  const [sort,setSort]=useState("endDate");
  const rows=[...releases].sort((a,b)=>(b[sort]||"").localeCompare(a[sort]||""));
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:20}}>
        <span style={{fontSize:14,color:"#e6edf3",fontWeight:700}}>Historial</span>
        <span style={{fontSize:10,color:"#475569"}}>{releases.length} releases</span>
        <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:8}}>
          <span style={{fontSize:10,color:"#475569"}}>Ordenar</span>
          <select value={sort} onChange={e=>setSort(e.target.value)} style={{background:"#07090f",border:"1px solid #1e293b",borderRadius:5,color:"#94a3b8",fontSize:10,fontFamily:"inherit",padding:"4px 8px"}}>
            <option value="endDate">Fecha fin</option><option value="startDate">Fecha inicio</option><option value="releaseNumber">Versión</option><option value="status">Estado</option>
          </select>
        </div>
      </div>
      <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:12,overflow:"hidden"}}>
        <table style={{width:"100%",borderCollapse:"collapse"}}>
          <thead>
            <tr style={{background:"#070a0f",borderBottom:"1px solid #1e293b"}}>
              {[["releaseNumber","Release"],["status","Estado"],["startDate","Inicio"],["endDate","Fin"],["dur","Duración"],["tickets","Tickets"],["repos","Repos"]].map(([k,l])=>(
                <th key={k} onClick={()=>setSort(k)} style={{padding:"10px 16px",fontSize:9,color:sort===k?"#94a3b8":"#475569",textAlign:"left",letterSpacing:"0.1em",textTransform:"uppercase",fontWeight:600,cursor:"pointer",whiteSpace:"nowrap"}}>{l}{sort===k?" ↓":""}</th>
              ))}
              <th style={{width:40}}/>
            </tr>
          </thead>
          <tbody>
            {rows.map((rel,i)=>{
              const tix=rel.ticketIds.map(id=>tMap[id]).filter(Boolean);
              const repos=[...new Set(tix.flatMap(t=>t.repos))];
              const dur=rel.startDate&&rel.endDate?diffDays(rel.startDate,rel.endDate):null;
              return (
                <tr key={rel.id} onClick={()=>onOpenModal(rel.id)} style={{borderBottom:"1px solid #0a0e14",cursor:"pointer",transition:"background 0.1s"}}
                  onMouseEnter={e=>e.currentTarget.style.background="#0f1520"} onMouseLeave={e=>e.currentTarget.style.background=i%2===0?"transparent":"#09090f"}>
                  <td style={{padding:"10px 16px"}}><div style={{color:"#60a5fa",fontWeight:700,fontSize:12}}>{rel.releaseNumber||"—"}</div>{rel.description&&<div style={{fontSize:9,color:"#475569",marginTop:2,maxWidth:220,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{rel.description}</div>}</td>
                  <td style={{padding:"10px 16px"}}><Badge status={rel.status}/></td>
                  <td style={{padding:"10px 16px",fontSize:11,color:"#64748b"}}>{rel.startDate||"—"}</td>
                  <td style={{padding:"10px 16px",fontSize:11,color:"#64748b"}}>{rel.endDate||"—"}</td>
                  <td style={{padding:"10px 16px",fontSize:12,color:"#94a3b8",fontWeight:700}}>{dur!=null?`${dur}d`:"—"}</td>
                  <td style={{padding:"10px 16px",fontSize:12,color:"#94a3b8"}}>{tix.length}</td>
                  <td style={{padding:"10px 16px"}}><div style={{display:"flex",flexWrap:"wrap",gap:3}}>{repos.slice(0,3).map(r=><span key={r} style={{fontSize:8,padding:"1px 5px",background:"#0f1929",border:"1px solid #1e3a5f",borderRadius:3,color:"#3b82f6"}}>{r}</span>)}{repos.length>3&&<span style={{fontSize:8,color:"#475569"}}>+{repos.length-3}</span>}</div></td>
                  <td style={{padding:"10px 16px",textAlign:"center",color:"#334155",fontSize:12}}>↗</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length===0&&<div style={{textAlign:"center",color:"#334155",padding:"48px 0",fontSize:12}}>No hay releases. Usa Demo o carga desde Jira.</div>}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   METRICS
══════════════════════════════════════════════════════════════ */
function Metrics({releases,tMap}){
  const done=releases.filter(r=>r.status==="deployed"||r.status==="rollback");
  const deps=releases.filter(r=>r.status==="deployed");
  const rolls=releases.filter(r=>r.status==="rollback");
  const avgDur=useMemo(()=>{ const v=done.filter(r=>r.startDate&&r.endDate); return v.length?Math.round(v.reduce((a,r)=>a+diffDays(r.startDate,r.endDate),0)/v.length):null; },[done]);
  const rollbackRate=done.length>0?Math.round((rolls.length/done.length)*100):0;
  const successRate =done.length>0?Math.round((deps.length/done.length)*100):0;
  const avgTickets  =releases.length>0?(releases.reduce((a,r)=>a+r.ticketIds.length,0)/releases.length).toFixed(1):"—";
  const byMonth=useMemo(()=>{ const m={}; done.forEach(r=>{ if(!r.endDate) return; const k=r.endDate.slice(0,7); m[k]=(m[k]||0)+1; }); return Object.entries(m).sort().slice(-6); },[done]);
  const byType =useMemo(()=>{ const m={}; releases.forEach(r=>r.ticketIds.forEach(id=>{ const t=tMap[id]; if(!t) return; const k=t.type||"Task"; m[k]=(m[k]||0)+1; })); return Object.entries(m).sort((a,b)=>b[1]-a[1]); },[releases,tMap]);
  const byRepo =useMemo(()=>{ const m={}; releases.forEach(r=>r.ticketIds.forEach(id=>{ const t=tMap[id]; if(!t) return; t.repos.forEach(rep=>{ m[rep]=(m[rep]||0)+1; }); })); return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,8); },[releases,tMap]);
  const maxMonth=byMonth.length>0?Math.max(...byMonth.map(x=>x[1])):1;
  const maxRepo =byRepo.length>0?Math.max(...byRepo.map(x=>x[1])):1;
  const typeTotal=byType.reduce((a,x)=>a+x[1],0)||1;
  const colors=["#60a5fa","#4ade80","#fbbf24","#c4b5fd","#f87171","#fb923c"];
  const KPI=({label,value,sub,color="#e6edf3"})=>(
    <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:10,padding:"18px 20px"}}>
      <div style={{fontSize:9,color:"#475569",textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:8}}>{label}</div>
      <div style={{fontSize:26,fontWeight:700,color,lineHeight:1}}>{value??<span style={{color:"#334155"}}>—</span>}</div>
      {sub&&<div style={{fontSize:10,color:"#475569",marginTop:6}}>{sub}</div>}
    </div>
  );
  return (
    <div>
      <div style={{fontSize:14,color:"#e6edf3",fontWeight:700,marginBottom:20}}>Métricas</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",gap:12,marginBottom:24}}>
        <KPI label="Total releases"    value={releases.length} sub={`${deps.length} deployed · ${rolls.length} rollbacks`}/>
        <KPI label="Duración media"    value={avgDur!=null?`${avgDur}d`:null} sub="inicio → fin" color="#60a5fa"/>
        <KPI label="Tasa de éxito"     value={done.length>0?`${successRate}%`:null} sub={`${deps.length}/${done.length} finalizadas`} color="#4ade80"/>
        <KPI label="Tasa rollback"     value={done.length>0?`${rollbackRate}%`:null} sub={`${rolls.length} rollbacks`} color={rollbackRate>20?"#f87171":"#fb923c"}/>
        <KPI label="Tickets/release"   value={avgTickets} sub="media" color="#c4b5fd"/>
        <KPI label="Repos únicos"      value={byRepo.length} sub="repositorios" color="#fbbf24"/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
        <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:10,padding:"18px 20px"}}>
          <SLabel style={{marginBottom:16}}>Releases por mes</SLabel>
          {byMonth.length===0?<div style={{color:"#334155",fontSize:11}}>Sin datos</div>
          :<div style={{display:"flex",gap:8,alignItems:"flex-end",height:110}}>
            {byMonth.map(([month,count])=>(
              <div key={month} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                <span style={{fontSize:9,color:"#60a5fa",fontWeight:700}}>{count}</span>
                <div style={{width:"100%",background:"#60a5fa",borderRadius:"3px 3px 0 0",height:`${(count/maxMonth)*84}px`,minHeight:4,opacity:0.75}}/>
                <span style={{fontSize:8,color:"#475569",writingMode:"vertical-lr",transform:"rotate(180deg)",whiteSpace:"nowrap"}}>{month}</span>
              </div>
            ))}
          </div>}
        </div>
        <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:10,padding:"18px 20px"}}>
          <SLabel style={{marginBottom:14}}>Tickets por tipo</SLabel>
          {byType.length===0?<div style={{color:"#334155",fontSize:11}}>Sin datos</div>
          :<div style={{display:"flex",flexDirection:"column",gap:10}}>
            {byType.map(([type,count],i)=>{
              const c=colors[i%colors.length];
              return (<div key={type}><div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}><span style={{fontSize:10,color:"#94a3b8"}}>{type}</span><span style={{fontSize:10,color:c,fontWeight:700}}>{count} <span style={{color:"#475569",fontWeight:400}}>({Math.round(count/typeTotal*100)}%)</span></span></div><div style={{background:"#0f1929",borderRadius:3,height:5}}><div style={{width:`${(count/typeTotal)*100}%`,height:"100%",background:c,borderRadius:3,opacity:0.8}}/></div></div>);
            })}
          </div>}
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:10,padding:"18px 20px"}}>
          <SLabel style={{marginBottom:14}}>Repos más desplegados</SLabel>
          {byRepo.length===0?<div style={{color:"#334155",fontSize:11}}>Sin datos</div>
          :<div style={{display:"flex",flexDirection:"column",gap:8}}>
            {byRepo.map(([repo,count])=>(
              <div key={repo}><div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}><span style={{fontSize:10,color:"#94a3b8"}}>{repo}</span><span style={{fontSize:10,color:"#3b82f6",fontWeight:700}}>{count}</span></div><div style={{background:"#0f1929",borderRadius:3,height:4}}><div style={{width:`${(count/maxRepo)*100}%`,height:"100%",background:"#1d4ed8",borderRadius:3,opacity:0.7}}/></div></div>
            ))}
          </div>}
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:10,padding:"18px 20px"}}>
            <SLabel style={{marginBottom:10}}>Rollbacks</SLabel>
            {rolls.length===0?<div style={{color:"#334155",fontSize:11}}>Sin rollbacks 🎉</div>
            :<div style={{display:"flex",flexDirection:"column",gap:6}}>{rolls.map(rel=>{const dur=rel.startDate&&rel.endDate?diffDays(rel.startDate,rel.endDate):null;return(<div key={rel.id} style={{background:"#130404",border:"1px solid #7c1a1a",borderRadius:6,padding:"8px 12px",display:"flex",alignItems:"center",gap:10}}><span style={{color:"#f87171",fontSize:13}}>↩</span><div style={{flex:1}}><div style={{fontSize:11,color:"#fca5a5",fontWeight:700}}>{rel.releaseNumber||"—"}</div><div style={{fontSize:9,color:"#7f1d1d"}}>{rel.endDate||"—"}{dur!=null?` · ${dur}d`:""}</div></div><span style={{fontSize:10,color:"#7f1d1d"}}>{rel.ticketIds.length} tickets</span></div>);})}</div>}
          </div>
          <div style={{background:"#0b0f18",border:"1px solid #1e293b",borderRadius:10,padding:"18px 20px"}}>
            <SLabel style={{marginBottom:10}}>💡 Métricas sugeridas</SLabel>
            {["MTTR — recuperación tras rollback","Lead time: apertura → deployed","Change failure rate por repo","Deploy frequency (releases/semana)","% Hotfix vs planificadas","Tiempo medio en staging","Tickets bloqueados +7 días","Correlación tickets/release con rollback"].map((s,i)=>(
              <div key={i} style={{fontSize:10,color:"#334155",padding:"4px 0",borderBottom:"1px solid #0a0e14",lineHeight:1.5}}>· {s}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
