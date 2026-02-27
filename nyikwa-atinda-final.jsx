import { useState, useEffect, useRef } from "react";

const ATINDA_CHILDREN = [
  { id:"merry",   name:"Ka Merry",   emoji:"👩", color:"#6b4f8e", bg:"#f5f0fc" },
  { id:"okoth",   name:"Ka Okoth",   emoji:"👨", color:"#2e6b5a", bg:"#f0faf5" },
  { id:"sylvans", name:"Ka Sylvans", emoji:"👨", color:"#5a4a2e", bg:"#faf5ee" },
  { id:"tonny",   name:"Ka Tonny",   emoji:"👨", color:"#2e4a6b", bg:"#f0f5fa" },
  { id:"salome",  name:"Ka Salome",  emoji:"👩", color:"#6b2e4a", bg:"#faf0f5" },
  { id:"philipo", name:"Ka Philipo", emoji:"👨", color:"#4a6b2e", bg:"#f5faf0" },
  { id:"john",    name:"Ka John",    emoji:"👨", color:"#6b5a2e", bg:"#faf8ee" },
  { id:"brigita", name:"Ka Brigita", emoji:"👩", color:"#2e5a6b", bg:"#f0f8fa" },
];

const GEN_LABELS = ["Child","Grandchild","Great-Grandchild","Great-Great-Grandchild","Great-Great-Great-Grandchild","Deep Ancestor"];
function genLabel(d){ return GEN_LABELS[Math.min(d,GEN_LABELS.length-1)]; }

function buildTree(branchId,members){
  const roots=members.filter(m=>m.branch===branchId&&!m.parentId);
  function attach(node){
    node.children=members.filter(m=>m.parentId===node.member.id).map(m=>attach({member:m,children:[]}));
    return node;
  }
  return roots.map(m=>attach({member:m,children:[]}));
}
function getDepth(member,all,d=0){
  if(!member.parentId) return d;
  const p=all.find(m=>m.id===member.parentId);
  return p?getDepth(p,all,d+1):d;
}

async function loadMembers(){
  try{ const r=await window.storage.get("atinda_v4",true); return r?JSON.parse(r.value):[]; }catch{ return []; }
}
async function saveMembers(m){
  try{ await window.storage.set("atinda_v4",JSON.stringify(m),true); }catch{}
}

function timeAgo(iso){
  if(!iso) return "";
  const s=Math.floor((Date.now()-new Date(iso))/1000);
  if(s<60) return "just now";
  if(s<3600) return `${Math.floor(s/60)}m ago`;
  if(s<86400) return `${Math.floor(s/3600)}h ago`;
  return `${Math.floor(s/86400)}d ago`;
}

// Compress image to base64, max ~80KB
function compressImage(file,maxW=200,quality=0.7){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=e=>{
      const img=new Image();
      img.onload=()=>{
        const canvas=document.createElement("canvas");
        let w=img.width,h=img.height;
        if(w>maxW){ h=Math.round(h*maxW/w); w=maxW; }
        canvas.width=w; canvas.height=h;
        const ctx=canvas.getContext("2d");
        ctx.drawImage(img,0,0,w,h);
        resolve(canvas.toDataURL("image/jpeg",quality));
      };
      img.onerror=reject;
      img.src=e.target.result;
    };
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
}

const C={
  ink:"#1a1208",earth:"#5c3d1e",bark:"#8b5e3c",sand:"#c8a97a",
  parchment:"#f5edd8",cream:"#fdf8f0",leaf:"#3d6b4a",
  gold:"#c9973a",goldL:"#e8c87a",shadow:"rgba(26,18,8,0.11)",
};
const GEN_COLORS=["#3d6b4a","#2e4a6b","#6b4f8e","#5a4a2e","#6b2e4a","#4a6b2e","#2e6b5a","#6b5a2e"];

export default function App(){
  const [view,setView]=useState("home");
  const [members,setMembers]=useState([]);
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [lastSync,setLastSync]=useState(null);
  const [highlightId,setHighlightId]=useState(null);
  const [focusBranch,setFocusBranch]=useState(null);
  const [justReg,setJustReg]=useState(null);
  const [toast,setToast]=useState("");
  const [profileView,setProfileView]=useState(null); // member to show in full profile modal

  // Register state
  const [step,setStep]=useState(1);
  const [rBranch,setRBranch]=useState(null);
  const [rParentId,setRParentId]=useState(null);
  const [rFirst,setRFirst]=useState("");
  const [rLast,setRLast]=useState("");
  const [rDob,setRDob]=useState("");
  const [rGender,setRGender]=useState("male");
  const [rPob,setRPob]=useState("");
  const [rPhone,setRPhone]=useState("");
  const [rPhoto,setRPhoto]=useState(null); // base64 string
  const [rPhotoLoading,setRPhotoLoading]=useState(false);
  const fileRef=useRef(null);

  async function refresh(quiet=false){
    if(!quiet) setRefreshing(true);
    const m=await loadMembers();
    setMembers(m); setLastSync(new Date().toISOString()); setLoading(false);
    if(!quiet){ setTimeout(()=>setRefreshing(false),500); showToast("Tree refreshed!"); }
  }

  useEffect(()=>{ refresh(true); const iv=setInterval(()=>refresh(true),20000); return()=>clearInterval(iv); },[]);

  function showToast(msg){ setToast(msg); setTimeout(()=>setToast(""),2500); }

  function goView(v,branch){
    setView(v);
    if(branch!==undefined) setFocusBranch(branch);
    if(v!=="tree"){ setJustReg(null); setHighlightId(null); }
    if(v==="register"){
      setStep(1); setRBranch(null); setRParentId(null);
      setRFirst(""); setRLast(""); setRDob(""); setRGender("male"); setRPob(""); setRPhone(""); setRPhoto(null);
    }
  }

  async function handlePhotoSelect(e){
    const file=e.target.files?.[0];
    if(!file) return;
    if(file.size>10*1024*1024){ showToast("Photo too large — please use a photo under 10MB"); return; }
    setRPhotoLoading(true);
    try{
      const b64=await compressImage(file,220,0.72);
      setRPhoto(b64);
    }catch{ showToast("Could not load photo — try another image"); }
    setRPhotoLoading(false);
  }

  async function save(){
    if(!rFirst.trim()){ showToast("Please enter your first name"); return; }
    const m={
      id:Date.now().toString(),
      first:rFirst.trim(), last:rLast.trim(),
      dob:rDob, gender:rGender, pob:rPob.trim(), phone:rPhone.trim(),
      branch:rBranch, parentId:rParentId||null,
      photo:rPhoto||null,
      registeredAt:new Date().toISOString(),
    };
    const updated=[...members,m];
    await saveMembers(updated);
    setMembers(updated); setLastSync(new Date().toISOString());
    setHighlightId(m.id); setFocusBranch(m.branch);
    setJustReg(m); setView("tree");
  }

  const card={background:"white",borderRadius:16,padding:28,boxShadow:`0 2px 20px ${C.shadow}`,marginBottom:16};
  const inp={border:"1.5px solid #e0d4c0",borderRadius:8,padding:"10px 13px",fontSize:"0.91rem",fontFamily:"inherit",color:C.ink,background:C.cream,outline:"none",width:"100%"};
  const lbl={fontSize:"0.68rem",fontWeight:700,textTransform:"uppercase",letterSpacing:"1.2px",color:C.bark,marginBottom:5,display:"block"};
  const btnP={padding:"11px 26px",borderRadius:8,background:C.earth,color:C.parchment,fontWeight:700,fontSize:"0.9rem",border:"none",cursor:"pointer",fontFamily:"inherit"};
  const btnB={padding:"11px 22px",borderRadius:8,background:"transparent",color:C.bark,border:"1.5px solid #d0c0a8",cursor:"pointer",fontFamily:"inherit",fontWeight:700,fontSize:"0.9rem"};
  const btnG={padding:"11px 26px",borderRadius:8,background:C.leaf,color:"white",fontWeight:700,fontSize:"0.9rem",border:"none",cursor:"pointer",fontFamily:"inherit"};

  return(
    <div style={{fontFamily:"'Segoe UI',sans-serif",background:C.cream,minHeight:"100vh",color:C.ink}}>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes glow{0%,100%{box-shadow:0 0 0 3px #c9973a44}50%{box-shadow:0 0 0 7px #c9973a18}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
        @keyframes modalIn{from{opacity:0;transform:scale(.93)}to{opacity:1;transform:scale(1)}}
        .hov-lift:hover{transform:translateY(-4px)!important;box-shadow:0 8px 28px rgba(26,18,8,.15)!important;border-color:#c9973a!important;}
        .br-opt:hover{border-color:#c9973a!important;background:white!important;}
        .nav-o:hover{background:#8b5e3c!important;color:#fdf8f0!important;}
        .member-pill:hover{transform:translateY(-2px);box-shadow:0 4px 14px rgba(26,18,8,.13)!important;}
      `}</style>

      {/* HEADER */}
      <div style={{background:C.ink,padding:"14px 22px",display:"flex",alignItems:"center",justifyContent:"space-between",position:"sticky",top:0,zIndex:200,boxShadow:"0 4px 22px rgba(0,0,0,.45)"}}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <span style={{fontSize:"1.7rem"}}>🌳</span>
          <div>
            <div style={{fontFamily:"Georgia,serif",color:C.goldL,fontSize:"1.4rem",letterSpacing:1}}>Nyikwa Atinda</div>
            <div style={{color:C.sand,fontSize:"0.6rem",letterSpacing:2,textTransform:"uppercase",fontWeight:300}}>
              Family Heritage Tree · {loading?"…":members.length} member{members.length!==1?"s":""}
            </div>
          </div>
        </div>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <div style={{display:"flex",alignItems:"center",gap:5,fontSize:"0.6rem",color:"#6fa882"}}>
            <div style={{width:7,height:7,borderRadius:"50%",background:"#6fa882",animation:"pulse 2s infinite"}}/>
            Live · {lastSync?timeAgo(lastSync):"…"}
          </div>
          {[["Home","home"],["View Tree","tree"]].map(([l,v])=>(
            <button key={v} className="nav-o" onClick={()=>goView(v,v==="tree"?null:undefined)}
              style={{padding:"7px 15px",borderRadius:6,fontSize:"0.74rem",fontWeight:700,cursor:"pointer",border:"1.5px solid #8b5e3c",background:"transparent",color:C.sand,fontFamily:"inherit",transition:"all .2s"}}>{l}</button>
          ))}
          <button onClick={()=>goView("register")} style={{padding:"7px 15px",borderRadius:6,fontSize:"0.74rem",fontWeight:700,cursor:"pointer",border:"none",background:C.gold,color:C.ink,fontFamily:"inherit"}}>+ Join Tree</button>
        </div>
      </div>

      {/* HOME */}
      {view==="home"&&(
        <div style={{padding:"44px 22px"}}>
          {/* Shared notice */}
          <div style={{maxWidth:700,margin:"0 auto 26px",background:"#edf7f1",border:"1.5px solid #a3d4b5",borderRadius:14,padding:"14px 20px",display:"flex",alignItems:"flex-start",gap:14}}>
            <span style={{fontSize:"1.4rem",marginTop:2}}>🌐</span>
            <div>
              <div style={{fontSize:"0.82rem",fontWeight:700,color:"#1e4d32",marginBottom:3}}>Shared Family Database — Visible to Everyone</div>
              <div style={{fontSize:"0.73rem",color:"#2e6b4a",fontWeight:300,lineHeight:1.65}}>
                Every registration including profile photos is saved to a <strong>shared database</strong>. All family members on any device see the same tree and photos — updating automatically every 20 seconds.
              </div>
            </div>
          </div>

          {/* Hero */}
          <div style={{textAlign:"center",maxWidth:600,margin:"0 auto 46px"}}>
            <div style={{fontSize:"0.65rem",textTransform:"uppercase",letterSpacing:4,color:C.leaf,marginBottom:10,fontWeight:600}}>Family Heritage</div>
            <h2 style={{fontFamily:"Georgia,serif",fontSize:"2.6rem",color:C.ink,lineHeight:1.15,marginBottom:14}}>The Nyikwa Atinda<br/>Family Tree</h2>
            <p style={{color:C.bark,fontSize:"0.9rem",fontWeight:300,lineHeight:1.8,marginBottom:28}}>
              A living family record with photos — connecting all generations. Register yourself, upload your photo, pick your parent, and let the whole family see your face on the tree.
            </p>
            <div style={{display:"flex",gap:12,justifyContent:"center",flexWrap:"wrap"}}>
              <button onClick={()=>goView("register")} style={btnP}>🌿 Register & Join the Tree</button>
              <button onClick={()=>goView("tree",null)} style={{...btnB,border:`2px solid ${C.sand}`}}>🌳 View Full Family Tree</button>
            </div>
          </div>

          {/* Branch cards */}
          <div style={{maxWidth:860,margin:"0 auto"}}>
            <div style={{fontFamily:"Georgia,serif",fontSize:"1.3rem",color:C.earth,marginBottom:4}}>Children of Atinda</div>
            <div style={{fontSize:"0.72rem",color:C.bark,marginBottom:20,fontWeight:300}}>Click any branch to explore that family</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:16}}>
              {ATINDA_CHILDREN.map(c=>{
                const branchMs=members.filter(m=>m.branch===c.id);
                const cnt=branchMs.length;
                const withPhoto=branchMs.filter(m=>m.photo).length;
                const latest=branchMs.sort((a,b)=>new Date(b.registeredAt)-new Date(a.registeredAt))[0];
                return(
                  <div key={c.id} className="hov-lift" onClick={()=>goView("tree",c.id)}
                    style={{background:c.bg,borderRadius:14,padding:"18px 12px",textAlign:"center",cursor:"pointer",border:"2px solid transparent",boxShadow:`0 2px 16px ${C.shadow}`,position:"relative",overflow:"hidden",transition:"all .25s"}}>
                    <div style={{position:"absolute",bottom:0,left:0,right:0,height:3,background:`linear-gradient(90deg,${c.color},${C.gold})`}}/>
                    {/* show last photo if available */}
                    {latest?.photo
                      ? <img src={latest.photo} alt="" style={{width:48,height:48,borderRadius:"50%",margin:"0 auto 8px",display:"block",objectFit:"cover",border:`2px solid ${c.color}50`}}/>
                      : <div style={{width:48,height:48,borderRadius:"50%",margin:"0 auto 8px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.35rem",background:C.parchment,border:`2px solid ${c.color}30`}}>{c.emoji}</div>
                    }
                    <div style={{fontFamily:"Georgia,serif",fontSize:"0.96rem",fontWeight:600,color:c.color,marginBottom:2}}>{c.name}</div>
                    <div style={{fontSize:"0.68rem",fontWeight:700,color:c.color}}>{loading?"…":cnt} member{cnt!==1?"s":""}</div>
                    {withPhoto>0&&<div style={{fontSize:"0.58rem",color:C.bark,fontWeight:300}}>{withPhoto} with photo</div>}
                    {latest&&<div style={{fontSize:"0.58rem",color:C.bark,fontWeight:300,marginTop:1}}>Last joined {timeAgo(latest.registeredAt)}</div>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent joins with photos */}
          {members.length>0&&(
            <div style={{maxWidth:860,margin:"30px auto 0"}}>
              <div style={{fontFamily:"Georgia,serif",fontSize:"1.1rem",color:C.earth,marginBottom:14}}>Recently Joined</div>
              <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
                {[...members].sort((a,b)=>new Date(b.registeredAt)-new Date(a.registeredAt)).slice(0,10).map(m=>{
                  const bc=ATINDA_CHILDREN.find(c=>c.id===m.branch);
                  return(
                    <div key={m.id} onClick={()=>setProfileView(m)} style={{background:"white",borderRadius:12,padding:"10px 14px",display:"flex",alignItems:"center",gap:10,boxShadow:`0 1px 10px ${C.shadow}`,border:`1.5px solid ${bc?.color}28`,cursor:"pointer",transition:"all .2s"}}
                      className="hov-lift">
                      <Avatar member={m} size={38} color={bc?.color}/>
                      <div>
                        <div style={{fontSize:"0.78rem",fontWeight:700,color:C.ink}}>{m.first} {m.last}</div>
                        <div style={{fontSize:"0.62rem",color:bc?.color,fontWeight:600}}>{bc?.name} · {timeAgo(m.registeredAt)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* REGISTER */}
      {view==="register"&&(
        <div style={{maxWidth:660,margin:"0 auto",padding:"36px 22px 80px"}}>
          <div style={{marginBottom:24}}>
            <div style={{fontSize:"0.65rem",textTransform:"uppercase",letterSpacing:3,color:C.leaf,marginBottom:6}}>Join the Family Tree</div>
            <h2 style={{fontFamily:"Georgia,serif",fontSize:"1.85rem",color:C.ink}}>Find Your Place in the Tree</h2>
            <p style={{color:C.bark,fontSize:"0.82rem",fontWeight:300,marginTop:4}}>3 steps — pick your branch, select your parent, enter your details & photo.</p>
          </div>

          {/* Step dots */}
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:26}}>
            {["Branch","Parent","Details & Photo"].map((l,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:6,flex:i<2?1:undefined}}>
                <div style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"0.7rem",fontWeight:700,transition:"all .3s",background:i+1<step?C.leaf:i+1===step?C.gold:"#e0d4c0",color:i+1<step?"white":i+1===step?C.ink:"#aaa",transform:i+1===step?"scale(1.18)":"scale(1)"}}>
                  {i+1<step?"✓":i+1}
                </div>
                <span style={{fontSize:"0.64rem",color:i+1===step?C.earth:"#bbb",fontWeight:i+1===step?700:300}}>{l}</span>
                {i<2&&<div style={{flex:1,height:2,background:i+1<step?C.leaf:"#e0d4c0",borderRadius:2}}/>}
              </div>
            ))}
          </div>

          {/* STEP 1 */}
          {step===1&&(
            <div style={card}>
              <div style={{fontFamily:"Georgia,serif",fontSize:"1.15rem",color:C.earth,marginBottom:4}}>Step 1 — Select Your Branch</div>
              <p style={{fontSize:"0.76rem",color:C.bark,marginBottom:18,fontWeight:300}}>Which of Atinda's 8 children does your family descend from?</p>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                {ATINDA_CHILDREN.map(c=>{
                  const cnt=members.filter(m=>m.branch===c.id).length;
                  return(
                    <button key={c.id} className="br-opt" onClick={()=>{setRBranch(c.id);setRParentId(null);setTimeout(()=>setStep(2),160);}}
                      style={{padding:"12px 13px",borderRadius:10,border:`2px solid ${rBranch===c.id?c.color:"#e0d4c0"}`,background:rBranch===c.id?c.bg:C.cream,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:10,textAlign:"left",transition:"all .15s"}}>
                      <span style={{fontSize:"1.25rem"}}>{c.emoji}</span>
                      <div>
                        <div style={{fontWeight:700,fontSize:"0.84rem",color:c.color}}>{c.name}</div>
                        <div style={{fontSize:"0.62rem",color:C.bark,fontWeight:300}}>{cnt} member{cnt!==1?"s":""} registered</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step===2&&rBranch&&(()=>{
            const bc=ATINDA_CHILDREN.find(c=>c.id===rBranch);
            const tree=buildTree(rBranch,members);
            return(
              <div style={card}>
                <div style={{fontFamily:"Georgia,serif",fontSize:"1.15rem",color:C.earth,marginBottom:4}}>Step 2 — Who Is Your Parent?</div>
                <p style={{fontSize:"0.76rem",color:C.bark,marginBottom:16,fontWeight:300}}>
                  Select your parent from the <strong style={{color:bc.color}}>{bc.name}</strong> branch. If your parent hasn't joined yet, choose the first option.
                </p>
                <ParentBtn selected={rParentId===null} onClick={()=>setRParentId(null)}
                  member={null} emoji={bc.emoji} name={`Direct child of ${bc.name}`}
                  sub="My parent hasn't registered yet" color={bc.color} bg={bc.bg}/>
                {tree.length>0&&(
                  <>
                    <div style={{display:"flex",alignItems:"center",gap:8,margin:"14px 0 10px"}}>
                      <div style={{flex:1,height:1,background:"#e8ddd0"}}/>
                      <span style={{fontSize:"0.62rem",color:C.bark,fontWeight:700,textTransform:"uppercase",letterSpacing:1}}>Or select your parent</span>
                      <div style={{flex:1,height:1,background:"#e8ddd0"}}/>
                    </div>
                    <ParentTreeSelect nodes={tree} selectedId={rParentId} onSelect={setRParentId} color={bc.color} depth={0}/>
                  </>
                )}
                <div style={{display:"flex",gap:10,justifyContent:"flex-end",marginTop:20}}>
                  <button style={btnB} onClick={()=>setStep(1)}>← Back</button>
                  <button style={btnP} onClick={()=>setStep(3)}>Next →</button>
                </div>
              </div>
            );
          })()}

          {/* STEP 3 */}
          {step===3&&rBranch&&(()=>{
            const bc=ATINDA_CHILDREN.find(c=>c.id===rBranch);
            const par=rParentId?members.find(m=>m.id===rParentId):null;
            const myDepth=par?getDepth(par,members)+1:0;
            return(
              <div style={card}>
                <div style={{fontFamily:"Georgia,serif",fontSize:"1.15rem",color:C.earth,marginBottom:4}}>Step 3 — Your Details & Photo</div>
                <p style={{fontSize:"0.76rem",color:C.bark,marginBottom:14,fontWeight:300}}>Add your photo so family members can recognise you on the tree.</p>

                {/* Summary */}
                <div style={{background:C.cream,borderRadius:10,padding:"10px 14px",marginBottom:20,borderLeft:`3px solid ${C.gold}`,fontSize:"0.76rem",color:C.earth}}>
                  <strong>Branch:</strong> {bc.name} &nbsp;·&nbsp;
                  <strong>Parent:</strong> {par?`${par.first} ${par.last||""}`:`Direct child of ${bc.name}`} &nbsp;·&nbsp;
                  <strong>Generation:</strong> {genLabel(myDepth)}
                </div>

                {/* ── PHOTO UPLOAD ── */}
                <div style={{marginBottom:22}}>
                  <label style={lbl}>Profile Photo <span style={{fontSize:"0.6rem",color:"#aaa",textTransform:"none",letterSpacing:0,fontWeight:400}}>(recommended — stored & shared with family)</span></label>
                  <div style={{display:"flex",alignItems:"center",gap:16}}>
                    {/* Preview */}
                    <div style={{width:80,height:80,borderRadius:"50%",background:C.parchment,border:`2px dashed ${rPhoto?C.gold:"#d0c0a8"}`,flexShrink:0,overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",position:"relative"}}
                      onClick={()=>fileRef.current?.click()}>
                      {rPhoto
                        ? <img src={rPhoto} alt="preview" style={{width:"100%",height:"100%",objectFit:"cover"}}/>
                        : <span style={{fontSize:"1.8rem"}}>📷</span>
                      }
                      {rPhotoLoading&&(
                        <div style={{position:"absolute",inset:0,background:"rgba(255,255,255,.75)",display:"flex",alignItems:"center",justifyContent:"center"}}>
                          <span style={{fontSize:"1.2rem",animation:"spin 1s linear infinite",display:"inline-block"}}>⏳</span>
                        </div>
                      )}
                    </div>
                    <div style={{flex:1}}>
                      <button onClick={()=>fileRef.current?.click()}
                        style={{padding:"9px 18px",borderRadius:8,background:rPhoto?"#edf7f1":C.parchment,border:`1.5px solid ${rPhoto?C.leaf:"#d0c0a8"}`,color:rPhoto?C.leaf:C.bark,fontSize:"0.82rem",fontWeight:700,cursor:"pointer",fontFamily:"inherit",marginBottom:6,display:"block",width:"100%"}}>
                        {rPhotoLoading?"Processing…":rPhoto?"✅ Change Photo":"📷 Upload Your Photo"}
                      </button>
                      {rPhoto&&(
                        <button onClick={()=>setRPhoto(null)}
                          style={{padding:"5px 12px",borderRadius:6,background:"transparent",border:"1px solid #e0c0c0",color:"#a05050",fontSize:"0.72rem",cursor:"pointer",fontFamily:"inherit"}}>
                          Remove photo
                        </button>
                      )}
                      <div style={{fontSize:"0.62rem",color:"#aaa",marginTop:4}}>JPG, PNG · auto-compressed · stored in shared database</div>
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}} onChange={handlePhotoSelect}/>
                  </div>
                </div>

                {/* Fields */}
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:13,marginBottom:12}}>
                  <div><label style={lbl}>First Name *</label><input style={inp} value={rFirst} onChange={e=>setRFirst(e.target.value)} placeholder="e.g. Kabaka"/></div>
                  <div><label style={lbl}>Last Name</label><input style={inp} value={rLast} onChange={e=>setRLast(e.target.value)} placeholder="e.g. Okoth"/></div>
                  <div><label style={lbl}>Date of Birth</label><input type="date" style={inp} value={rDob} onChange={e=>setRDob(e.target.value)}/></div>
                  <div><label style={lbl}>Gender</label>
                    <select style={inp} value={rGender} onChange={e=>setRGender(e.target.value)}>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Prefer not to say</option>
                    </select>
                  </div>
                </div>
                <div style={{marginBottom:12}}><label style={lbl}>Place of Birth / Home Area</label><input style={inp} value={rPob} onChange={e=>setRPob(e.target.value)} placeholder="e.g. Siaya, Kenya"/></div>
                <div><label style={lbl}>Phone / WhatsApp <span style={{fontSize:"0.6rem",color:"#aaa",textTransform:"none",letterSpacing:0,fontWeight:400}}>(optional — not shown publicly)</span></label>
                  <input style={inp} value={rPhone} onChange={e=>setRPhone(e.target.value)} placeholder="+254…"/></div>

                <div style={{marginTop:14,background:"#fffbf0",border:"1px solid #f0dda0",borderRadius:8,padding:"8px 12px",fontSize:"0.68rem",color:"#8b6a1e"}}>
                  ℹ️ Your name, photo, branch and generation will be visible to all Nyikwa Atinda family members.
                </div>
                <div style={{display:"flex",gap:10,justifyContent:"flex-end",marginTop:20}}>
                  <button style={btnB} onClick={()=>setStep(2)}>← Back</button>
                  <button style={btnG} onClick={save}>🌿 Save & View My Tree</button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TREE VIEW */}
      {view==="tree"&&(
        <TreeView
          members={members} highlightId={highlightId}
          focusBranch={focusBranch} setFocusBranch={setFocusBranch}
          justReg={justReg} goView={goView}
          btnP={btnP} refresh={refresh} refreshing={refreshing} lastSync={lastSync}
          onMemberClick={setProfileView}
        />
      )}

      {/* PROFILE MODAL */}
      {profileView&&(
        <ProfileModal member={profileView} members={members} onClose={()=>setProfileView(null)}/>
      )}

      {toast&&(
        <div style={{position:"fixed",bottom:22,left:"50%",transform:"translateX(-50%)",background:C.ink,color:C.goldL,padding:"11px 26px",borderRadius:30,fontSize:"0.84rem",fontWeight:700,zIndex:999,boxShadow:"0 4px 18px rgba(0,0,0,.3)",animation:"fadeUp .3s ease"}}>
          {toast}
        </div>
      )}
    </div>
  );
}

// ── Avatar component ─────────────────────────────────────────────────
function Avatar({member,size=40,color}){
  if(!member) return null;
  const emoji=member.gender==="female"?"👩":"👨";
  if(member.photo){
    return <img src={member.photo} alt={member.first} style={{width:size,height:size,borderRadius:"50%",objectFit:"cover",border:`2px solid ${color||"#c8a97a"}`,flexShrink:0}}/>;
  }
  return(
    <div style={{width:size,height:size,borderRadius:"50%",background:`${color||"#c8a97a"}18`,border:`2px solid ${color||"#c8a97a"}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:size*0.45,flexShrink:0}}>
      {emoji}
    </div>
  );
}

// ── Profile modal ────────────────────────────────────────────────────
function ProfileModal({member,members,onClose}){
  const bc=ATINDA_CHILDREN.find(c=>c.id===member.branch);
  const parent=member.parentId?members.find(m=>m.id===member.parentId):null;
  const children=members.filter(m=>m.parentId===member.id);
  const depth=getDepth(member,members);
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(26,18,8,.65)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center",padding:20}} onClick={onClose}>
      <div style={{background:"white",borderRadius:20,padding:32,maxWidth:380,width:"100%",boxShadow:"0 20px 60px rgba(0,0,0,.4)",animation:"modalIn .3s ease"}} onClick={e=>e.stopPropagation()}>
        <div style={{textAlign:"center",marginBottom:22}}>
          {member.photo
            ? <img src={member.photo} alt={member.first} style={{width:100,height:100,borderRadius:"50%",objectFit:"cover",border:`4px solid ${bc?.color||C.gold}`,margin:"0 auto 14px",display:"block"}}/>
            : <div style={{width:100,height:100,borderRadius:"50%",background:C.parchment,border:`4px solid ${bc?.color||C.gold}`,margin:"0 auto 14px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"2.8rem"}}>{member.gender==="female"?"👩":"👨"}</div>
          }
          <div style={{fontFamily:"Georgia,serif",fontSize:"1.6rem",color:C.ink,marginBottom:4}}>{member.first} {member.last}</div>
          <div style={{fontSize:"0.7rem",color:bc?.color,fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:4}}>{bc?.name}</div>
          <div style={{display:"inline-block",background:`${bc?.color}18`,color:bc?.color,fontSize:"0.68rem",fontWeight:700,padding:"3px 12px",borderRadius:20}}>{genLabel(depth)}</div>
        </div>
        <div style={{borderTop:"1px solid #f0e8d8",paddingTop:16,display:"flex",flexDirection:"column",gap:8}}>
          {member.dob&&<Row icon="🎂" label="Born" val={member.dob}/>}
          {member.pob&&<Row icon="📍" label="From" val={member.pob}/>}
          {parent&&<Row icon="👤" label="Parent" val={`${parent.first} ${parent.last||""}`}/>}
          {children.length>0&&<Row icon="👶" label="Children in tree" val={children.map(c=>`${c.first} ${c.last||""}`).join(", ")}/>}
          <Row icon="📅" label="Joined" val={timeAgo(member.registeredAt)}/>
        </div>
        <button onClick={onClose} style={{marginTop:20,width:"100%",padding:"10px",borderRadius:8,background:C.ink,color:C.goldL,fontWeight:700,fontSize:"0.88rem",border:"none",cursor:"pointer",fontFamily:"inherit"}}>Close</button>
      </div>
    </div>
  );
}
function Row({icon,label,val}){
  return(
    <div style={{display:"flex",gap:10,alignItems:"flex-start"}}>
      <span style={{fontSize:"0.9rem",flexShrink:0}}>{icon}</span>
      <div>
        <span style={{fontSize:"0.66rem",fontWeight:700,textTransform:"uppercase",letterSpacing:1,color:C.bark}}>{label}: </span>
        <span style={{fontSize:"0.8rem",color:C.ink}}>{val}</span>
      </div>
    </div>
  );
}

// ── Parent select button ─────────────────────────────────────────────
function ParentBtn({selected,onClick,member,emoji,name,sub,color,bg,indent=0}){
  return(
    <div onClick={onClick} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 13px",borderRadius:10,border:`2px solid ${selected?color:"#e0d4c0"}`,background:selected?bg:"#fdf8f0",cursor:"pointer",marginBottom:6,marginLeft:indent*18,transition:"all .15s"}}>
      {member
        ? <Avatar member={member} size={36} color={color}/>
        : <div style={{width:36,height:36,borderRadius:"50%",background:selected?`${color}22`:"#f0e8d8",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.05rem",flexShrink:0}}>{emoji}</div>
      }
      <div style={{flex:1}}>
        <div style={{fontWeight:700,fontSize:"0.83rem",color:selected?color:C.ink}}>{name}</div>
        {sub&&<div style={{fontSize:"0.64rem",color:C.bark,fontWeight:300}}>{sub}</div>}
      </div>
      <div style={{width:18,height:18,borderRadius:"50%",border:`2px solid ${selected?color:"#ccc"}`,background:selected?color:"white",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
        {selected&&<div style={{width:7,height:7,borderRadius:"50%",background:"white"}}/>}
      </div>
    </div>
  );
}

// ── Recursive parent selector ────────────────────────────────────────
function ParentTreeSelect({nodes,selectedId,onSelect,color,depth}){
  return(
    <>
      {nodes.map(node=>{
        const m=node.member;
        const yr=m.dob?` · ${m.dob.substring(0,4)}`:"";
        return(
          <div key={m.id}>
            <ParentBtn selected={selectedId===m.id} onClick={()=>onSelect(m.id)}
              member={m} name={`${m.first} ${m.last||""}`.trim()}
              sub={`${genLabel(depth)}${yr}${m.pob?` · ${m.pob}`:""}`}
              color={color} bg="#f0f9f4" indent={depth}/>
            {node.children.length>0&&(
              <div style={{marginLeft:depth*18+14,borderLeft:"2px dashed #cce8d8",paddingLeft:6,marginBottom:4}}>
                <div style={{fontSize:"0.57rem",color:"#aacaba",padding:"2px 4px",fontStyle:"italic"}}>Children of {m.first}:</div>
                <ParentTreeSelect nodes={node.children} selectedId={selectedId} onSelect={onSelect} color={color} depth={depth+1}/>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

// ── Tree view ─────────────────────────────────────────────────────────
function TreeView({members,highlightId,focusBranch,setFocusBranch,justReg,goView,btnP,refresh,refreshing,lastSync,onMemberClick}){
  const justChild=justReg?ATINDA_CHILDREN.find(c=>c.id===justReg.branch):null;
  const maxGen=members.length?Math.max(...members.map(m=>getDepth(m,members)))+2:2;
  return(
    <div style={{padding:"26px 16px 80px"}}>
      <div style={{textAlign:"center",maxWidth:540,margin:"0 auto 26px"}}>
        <h2 style={{fontFamily:"Georgia,serif",fontSize:"1.95rem",color:C.ink,marginBottom:6}}>The Nyikwa Atinda Family Tree</h2>
        <p style={{color:C.bark,fontSize:"0.8rem",fontWeight:300,marginBottom:12}}>Shared family database with photos — click any member to see their profile</p>
        <button onClick={()=>refresh(false)} style={{padding:"7px 18px",borderRadius:20,border:`1.5px solid ${C.leaf}`,background:refreshing?C.leaf:"white",color:refreshing?"white":C.leaf,fontSize:"0.72rem",fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:6}}>
          <span style={{display:"inline-block",animation:refreshing?"spin 1s linear infinite":"none"}}>🔄</span>
          {refreshing?"Refreshing…":`Refresh · Last synced ${lastSync?timeAgo(lastSync):"…"}`}
        </button>
      </div>

      {/* Stats */}
      <div style={{display:"flex",gap:14,justifyContent:"center",flexWrap:"wrap",marginBottom:24}}>
        {[{n:members.length,l:"Members"},{n:members.filter(m=>m.photo).length,l:"With Photos"},{n:8,l:"Branches"},{n:maxGen,l:"Generations"}].map((s,i)=>(
          <div key={i} style={{background:"white",borderRadius:12,padding:"11px 20px",textAlign:"center",boxShadow:`0 2px 12px ${C.shadow}`,minWidth:88}}>
            <div style={{fontFamily:"Georgia,serif",fontSize:"1.65rem",color:C.earth,lineHeight:1}}>{s.n}</div>
            <div style={{fontSize:"0.6rem",textTransform:"uppercase",letterSpacing:1,color:C.bark,marginTop:2}}>{s.l}</div>
          </div>
        ))}
      </div>

      {/* Just-registered */}
      {justReg&&justChild&&(
        <div style={{background:"white",borderRadius:16,padding:22,maxWidth:420,margin:"0 auto 26px",boxShadow:`0 4px 22px ${C.shadow}`,textAlign:"center",animation:"fadeUp .4s ease"}}>
          <div style={{margin:"0 auto 12px",width:72,height:72}}>
            <Avatar member={justReg} size={72} color={justChild.color}/>
          </div>
          <div style={{fontFamily:"Georgia,serif",fontSize:"1.4rem",color:C.ink,marginBottom:3}}>{justReg.first} {justReg.last}</div>
          <div style={{fontSize:"0.68rem",color:C.leaf,fontWeight:700,textTransform:"uppercase",letterSpacing:1.5,marginBottom:7}}>{justChild.name} · {genLabel(getDepth(justReg,members))}</div>
          <div style={{fontSize:"0.75rem",color:C.bark,lineHeight:1.7}}>
            {justReg.parentId?`Child of ${members.find(m=>m.id===justReg.parentId)?.first||"unknown"} · ${justChild.name}`:`Direct child of ${justChild.name}`}
            {justReg.dob?` · Born ${justReg.dob.substring(0,4)}`:""}
          </div>
          <div style={{marginTop:10,display:"flex",gap:6,justifyContent:"center",flexWrap:"wrap"}}>
            <span style={{background:C.gold,color:C.ink,fontSize:"0.62rem",fontWeight:700,padding:"3px 10px",borderRadius:20}}>✅ Saved to shared tree</span>
            {justReg.photo&&<span style={{background:C.leaf,color:"white",fontSize:"0.62rem",fontWeight:700,padding:"3px 10px",borderRadius:20}}>📷 Photo saved</span>}
          </div>
        </div>
      )}

      {/* Branch filter */}
      <div style={{display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap",marginBottom:22}}>
        <button onClick={()=>setFocusBranch(null)} style={{padding:"6px 16px",borderRadius:20,border:`1.5px solid ${!focusBranch?C.ink:"#ddd"}`,background:!focusBranch?C.ink:"white",color:!focusBranch?C.gold:C.bark,fontSize:"0.68rem",fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>All Branches</button>
        {ATINDA_CHILDREN.map(c=>(
          <button key={c.id} onClick={()=>setFocusBranch(focusBranch===c.id?null:c.id)}
            style={{padding:"6px 13px",borderRadius:20,border:`1.5px solid ${focusBranch===c.id?c.color:"#ddd"}`,background:focusBranch===c.id?c.bg:"white",color:focusBranch===c.id?c.color:C.bark,fontSize:"0.68rem",fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
            {c.emoji} {c.name.replace("Ka ","")}
          </button>
        ))}
      </div>

      {/* Tree diagram */}
      <div style={{overflowX:"auto",paddingBottom:20}}>
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",minWidth:Math.max(980,ATINDA_CHILDREN.length*134)}}>
          {/* Root */}
          <div style={{background:C.ink,color:C.goldL,borderRadius:16,padding:"16px 32px",textAlign:"center",boxShadow:"0 4px 22px rgba(0,0,0,.35)"}}>
            <div style={{fontSize:"1.75rem",marginBottom:4}}>👴</div>
            <div style={{fontFamily:"Georgia,serif",fontSize:"1.25rem",fontWeight:600,letterSpacing:1}}>Atinda</div>
            <div style={{fontSize:"0.57rem",textTransform:"uppercase",letterSpacing:2,color:C.sand}}>Nyikwa Atinda — The Root</div>
          </div>
          <div style={{width:3,height:34,background:`linear-gradient(180deg,${C.ink},${C.earth})`}}/>

          {/* Columns */}
          <div style={{display:"flex",gap:12,justifyContent:"center",width:"100%"}}>
            {ATINDA_CHILDREN.map(child=>{
              const show=!focusBranch||focusBranch===child.id;
              const tree=buildTree(child.id,members);
              const cnt=members.filter(m=>m.branch===child.id).length;
              return(
                <div key={child.id} style={{display:"flex",flexDirection:"column",alignItems:"center",minWidth:122,opacity:show?1:0.18,transition:"opacity .3s"}}>
                  <div style={{width:3,height:20,background:child.color}}/>
                  <div onClick={()=>setFocusBranch(focusBranch===child.id?null:child.id)}
                    style={{borderRadius:12,padding:"11px 12px",textAlign:"center",background:child.bg,border:`2px solid ${focusBranch===child.id?C.gold:child.color+"44"}`,boxShadow:focusBranch===child.id?`0 0 0 3px ${C.gold}`:`0 2px 10px ${C.shadow}`,cursor:"pointer",width:122,position:"relative",transition:"all .2s"}}>
                    <div style={{fontSize:"1.2rem",marginBottom:4}}>{child.emoji}</div>
                    <div style={{fontFamily:"Georgia,serif",fontSize:"0.82rem",fontWeight:600,color:child.color,whiteSpace:"nowrap"}}>{child.name}</div>
                    <div style={{fontSize:"0.58rem",color:C.bark,fontWeight:300}}>{cnt} member{cnt!==1?"s":""}</div>
                  </div>
                  {tree.length>0&&<div style={{width:3,height:12,background:child.color,opacity:.7}}/>}
                  <BranchNodes nodes={tree} highlightId={highlightId} color={child.color} members={members} onMemberClick={onMemberClick}/>
                  {tree.length===0&&<div style={{fontSize:"0.58rem",color:"#ccc",fontStyle:"italic",marginTop:8}}>No members yet</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{textAlign:"center",marginTop:34}}>
        <button onClick={()=>goView("register")} style={btnP}>+ Add Yourself to the Tree</button>
      </div>
    </div>
  );
}

// ── Recursive tree nodes with photo ──────────────────────────────────
function BranchNodes({nodes,highlightId,color,members,onMemberClick}){
  if(!nodes||nodes.length===0) return null;
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",width:"100%"}}>
      {nodes.map((node,idx)=>{
        const m=node.member;
        const isYou=m.id===highlightId;
        const hasKids=node.children&&node.children.length>0;
        const depth=getDepth(m,members);
        const gc=GEN_COLORS[depth%GEN_COLORS.length];
        const bc=ATINDA_CHILDREN.find(c=>c.id===m.branch);
        return(
          <div key={m.id} style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
            {/* Member pill — clickable */}
            <div className="member-pill" onClick={()=>onMemberClick(m)}
              style={{background:isYou?"#fff9ee":"white",borderRadius:12,padding:"9px 10px",textAlign:"center",width:122,boxShadow:isYou?`0 0 0 2.5px ${C.gold},0 3px 12px rgba(26,18,8,.1)`:`0 1px 9px ${C.shadow}`,borderLeft:`3px solid ${isYou?C.gold:color}`,position:"relative",animation:"fadeUp .3s ease",cursor:"pointer",transition:"all .2s"}}>
              {isYou&&<div style={{position:"absolute",top:-8,right:-4,background:C.gold,color:C.ink,fontSize:"0.48rem",fontWeight:700,padding:"2px 6px",borderRadius:8,animation:"glow 2s infinite"}}>YOU ✨</div>}
              {/* Photo or emoji avatar */}
              <div style={{margin:"0 auto 6px"}}>
                <Avatar member={m} size={44} color={bc?.color||color}/>
              </div>
              <div style={{fontSize:"0.7rem",fontWeight:700,color:C.ink,marginBottom:1}}>{m.first}{m.last?` ${m.last}`:""}</div>
              {m.dob&&<div style={{fontSize:"0.55rem",color:C.bark}}>b.{m.dob.substring(0,4)}</div>}
              <div style={{display:"inline-block",background:`${gc}16`,color:gc,fontSize:"0.5rem",fontWeight:700,padding:"1px 6px",borderRadius:8,marginTop:2}}>{genLabel(depth)}</div>
            </div>
            {hasKids&&(
              <>
                <div style={{width:2,height:9,background:color,opacity:.55}}/>
                <div style={{fontSize:"0.52rem",color:"#ccc",marginBottom:2}}>↓</div>
                <div style={{borderLeft:`2px dashed ${color}44`,paddingLeft:5,display:"flex",flexDirection:"column",alignItems:"center"}}>
                  <BranchNodes nodes={node.children} highlightId={highlightId} color={color} members={members} onMemberClick={onMemberClick}/>
                </div>
              </>
            )}
            {idx<nodes.length-1&&<div style={{height:5}}/>}
          </div>
        );
      })}
    </div>
  );
}
